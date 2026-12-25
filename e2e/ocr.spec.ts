import { expect, type Page, test } from "@playwright/test";
import { canvasLabel, findSecrets, loadViaPicker, ocrPng } from "./support";

test.describe.configure({ timeout: 150_000 });

// Everything the OCR needs lives under /assets/ocr/: the client chunk, the worker, and a
// content-hashed directory with the models, the dictionary, the wasm and the notices.
const OCR_PATH = /\/assets\/ocr\//;
const HASHED = /\/assets\/ocr\/[0-9a-f]{10}\//;
const LOADED = [
  "PP-OCRv6_small_det.ort",
  "PP-OCRv6_small_rec.ort",
  "ppocrv6_dict.txt",
  "ort-wasm-simd-threaded.wasm",
];
const NOTICES = [
  "LICENSE-APACHE-2.0.txt",
  "NOTICE.models.txt",
  "NOTICE.runtime.txt",
  "LICENSE.ppu-paddle-ocr.txt",
  "LICENSE.ppu-ocv.txt",
];

const find = (page: Page) =>
  page.getByRole("button", { name: "Find sensitive text" });

function watch(page: Page) {
  const requests: { url: string; method: string; hasBody: boolean }[] = [];
  const responses: { url: string; headers: Record<string, string> }[] = [];
  const workers: string[] = [];
  const problems: string[] = [];
  page.context().on("request", (request) => {
    requests.push({
      url: request.url(),
      method: request.method(),
      hasBody: request.postDataBuffer() !== null,
    });
  });
  page.context().on("response", (response) => {
    responses.push({ url: response.url(), headers: response.headers() });
  });
  page.on("worker", (worker) => workers.push(worker.url()));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  const count = (name: string) =>
    requests.filter((r) => new URL(r.url).pathname.endsWith(name)).length;
  return { requests, responses, workers, problems, count };
}

// What the page asks the browser to fetch ahead of time.
function hints(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLLinkElement>(
        'link[rel="modulepreload"], link[rel="preload"], link[rel="prefetch"]',
      ),
    ].map((link) => link.href),
  );
}

test("nothing of the OCR is requested before an image is given, or before the run starts", async ({
  page,
}) => {
  const seen = watch(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(seen.requests.filter((r) => OCR_PATH.test(r.url))).toEqual([]);
  expect((await hints(page)).filter((href) => OCR_PATH.test(href))).toEqual([]);

  await loadViaPicker(page, "ocr-sample.png", ocrPng);
  await expect(page.getByLabel(canvasLabel.en)).toBeVisible();
  await expect(find(page)).toBeEnabled();
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1000);
  expect(seen.requests.filter((r) => OCR_PATH.test(r.url))).toEqual([]);
  expect((await hints(page)).filter((href) => OCR_PATH.test(href))).toEqual([]);
  expect(seen.workers).toEqual([]);

  await findSecrets(page);
  expect(
    seen.requests.filter((r) => OCR_PATH.test(r.url)).length,
  ).toBeGreaterThan(0);
  expect(seen.problems).toEqual([]);
});

test("a full detection run reads the image in a worker and stays on the app's own origin", async ({
  page,
}) => {
  const seen = watch(page);
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  await loadViaPicker(page, "ocr-sample.png", ocrPng);
  await expect(page.getByLabel(canvasLabel.en)).toBeVisible();
  await findSecrets(page);
  await expect(page.locator(".proposals li")).toHaveCount(2);

  // No request leaves the origin, and none carries a body.
  for (const request of seen.requests) {
    expect(request.url.startsWith(`${origin}/`), request.url).toBe(true);
    expect(request.method, request.url).toBe("GET");
    expect(request.hasBody, request.url).toBe(false);
  }

  // The OCR runs in one dedicated worker served from /assets/ocr/.
  expect(seen.workers).toHaveLength(1);
  expect(new URL(seen.workers[0] ?? "").pathname).toMatch(
    /^\/assets\/ocr\/ocr-worker-[\w-]+\.js$/,
  );

  // Every file once, from one content-hashed directory (the cache headers of
  // /assets/ are tested against vercel.json and nginx.conf).
  const base = new Set<string>();
  for (const name of LOADED) {
    expect(seen.count(`/${name}`), name).toBe(1);
    const response = seen.responses.find((r) =>
      new URL(r.url).pathname.endsWith(`/${name}`),
    );
    expect(response?.url, name).toMatch(HASHED);
    base.add(new URL(response?.url ?? "").pathname.replace(/\/[^/]+$/, ""));
  }
  expect(base.size).toBe(1);

  // The worker runs under the page's CSP: wasm may compile, nothing may eval.
  const csp = seen.responses.find((r) => /\/ocr-worker-/.test(r.url))?.headers[
    "content-security-policy"
  ];
  expect(csp).toContain("'wasm-unsafe-eval'");
  expect(csp).not.toMatch(/'unsafe-eval'/);
  expect(csp).not.toMatch(/script-src[^;]*blob:/);

  // The licences and notices ship next to the files.
  const [directory] = base;
  for (const name of NOTICES) {
    const response = await page.request.get(`${origin}${directory}/${name}`);
    expect(response.ok(), name).toBe(true);
    expect(await response.text(), name).not.toContain("<!doctype");
  }
  expect(seen.problems).toEqual([]);
});

test("shows the bytes downloaded, not a spinner", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/PP-OCRv6_small_rec.ort", async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  await page.goto("/");
  await loadViaPicker(page, "ocr-sample.png", ocrPng);
  await find(page).click();

  // The other files are in, the largest model is not: a bit over half of the bytes.
  const bar = page.getByRole("progressbar");
  await expect
    .poll(() => bar.evaluate((el) => (el as HTMLProgressElement).value))
    .toBeGreaterThan(40);
  expect(
    await bar.evaluate((el) => (el as HTMLProgressElement).value),
  ).toBeLessThan(70);
  await expect(page.getByTestId("detect-status")).toContainText(
    "Downloading the text recognition models",
  );

  release();
  await expect(page.getByTestId("proposal-count")).toBeVisible({
    timeout: 90_000,
  });
});

test("cancelling the download keeps one worker and one fetch of each file for the next run", async ({
  page,
}) => {
  const seen = watch(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/PP-OCRv6_small_rec.ort", async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  await page.goto("/");
  await loadViaPicker(page, "ocr-sample.png", ocrPng);
  await find(page).click();
  await expect(page.getByRole("progressbar")).toBeVisible();

  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("detect-status")).toContainText(
    "Detection cancelled",
  );
  await expect(find(page)).toBeEnabled();
  release();

  await findSecrets(page);
  expect(seen.workers).toHaveLength(1);
  for (const name of LOADED) expect(seen.count(`/${name}`), name).toBe(1);
  expect(seen.problems).toEqual([]);
});

test("a download that failed is tried again on the next run", async ({
  page,
}) => {
  let failures = 1;
  await page.route("**/PP-OCRv6_small_det.ort", (route) =>
    failures-- > 0 ? route.abort() : route.continue(),
  );
  await page.goto("/");
  await loadViaPicker(page, "ocr-sample.png", ocrPng);
  await find(page).click();
  await expect(page.getByRole("alert")).toContainText(
    "Detection did not work",
    {
      timeout: 60_000,
    },
  );
  await expect(find(page)).toBeEnabled();

  await findSecrets(page);
  await expect(page.locator(".proposals li")).toHaveCount(2);
  await expect(page.getByRole("alert")).toHaveCount(0);
});
