import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, type Page, test } from "@playwright/test";
import { detectSecrets } from "../src/core/detect/secrets";
import { boxesForRange } from "../src/core/ocr/boxes";
import type { OcrResult } from "../src/core/ocr/types";

// The harness page exists only in `vite build --mode e2e` (see playwright.config.ts).
const HARNESS = "/src/testing/ocr-harness.html";

const png = readFileSync(
  fileURLToPath(new URL("./fixtures/ocr-sample.png", import.meta.url)),
);
const base64 = png.toString("base64");

// Drawn at x=30, y=30/90/150 with a 36px font on an 820x240 canvas (make-ocr-fixture.ts).
const PASSWORD_LINE = { top: 80, bottom: 140 };

interface Seen {
  url: string;
  method: string;
  hasBody: boolean;
}

function watch(page: Page) {
  const requests: Seen[] = [];
  const problems: string[] = [];
  const pageErrors: string[] = [];
  const csp: string[] = [];
  page.context().on("request", (request) => {
    requests.push({
      url: request.url(),
      method: request.method(),
      hasBody: request.postDataBuffer() !== null,
    });
  });
  page.on("response", (response) => {
    if (response.url().endsWith("/worker.min.js")) {
      csp.push(response.headers()["content-security-policy"] ?? "");
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
  page.on("pageerror", (error) => {
    problems.push(error.message);
    pageErrors.push(error.message);
  });
  return { requests, problems, pageErrors, csp };
}

function runOcr(page: Page): Promise<OcrResult> {
  return page.evaluate(
    (b64) =>
      (
        window as unknown as { runOcr: (b: string) => Promise<OcrResult> }
      ).runOcr(b64),
    base64,
  );
}

test.describe("OCR worker", () => {
  test.setTimeout(120_000);

  test("reads the text and maps matches to boxes, all from the app's own origin", async ({
    page,
  }) => {
    const seen = watch(page);
    await page.goto(HARNESS);
    const origin = new URL(page.url()).origin;
    expect(seen.requests.filter((r) => r.url.includes("/ocr/"))).toEqual([]);

    const result = await runOcr(page);

    expect(result.text).toContain("password=hunter2");
    expect(result.text).toContain("jane.doe@example.com");

    const password = result.words.find((w) => w.text === "password=hunter2");
    expect(password).toBeDefined();
    if (!password) return;
    expect(password.confidence).toBeGreaterThan(50);
    expect(password.bbox.x).toBeGreaterThanOrEqual(20);
    expect(password.bbox.x).toBeLessThanOrEqual(40);
    expect(password.bbox.y).toBeGreaterThanOrEqual(PASSWORD_LINE.top);
    expect(password.bbox.y + password.bbox.height).toBeLessThanOrEqual(
      PASSWORD_LINE.bottom,
    );
    // 16 monospace characters of a 36px font are about 345px wide.
    expect(password.bbox.width).toBeGreaterThan(300);
    expect(password.bbox.width).toBeLessThan(400);

    const matches = detectSecrets(result.text);
    const secret = matches.find((m) => m.category === "password");
    expect(secret).toBeDefined();
    if (!secret) return;
    const boxes = boxesForRange(result, secret.offset, secret.length);
    expect(boxes).toHaveLength(1);
    expect(boxes[0]?.y).toBeGreaterThanOrEqual(PASSWORD_LINE.top);
    expect(boxes[0]?.width).toBeGreaterThan(100);

    const email = result.words.find((w) => w.text === "jane.doe@example.com");
    expect(email?.bbox.y).toBeGreaterThan(PASSWORD_LINE.bottom);

    // Nothing but GET requests for same-origin static files, none with a body.
    const urls = seen.requests.map((r) => r.url);
    for (const request of seen.requests) {
      expect(
        request.url.startsWith(origin),
        `Unexpected request: ${request.url}`,
      ).toBe(true);
      expect(request.method).toBe("GET");
      expect(request.hasBody).toBe(false);
    }
    for (const file of [
      "/worker.min.js",
      "/eng.traineddata.gz",
      "/por.traineddata.gz",
    ]) {
      expect(urls.some((u) => new URL(u).pathname.endsWith(file))).toBe(true);
    }
    expect(urls.some((u) => /\/tesseract-core-.*lstm\.wasm\.js$/.test(u))).toBe(
      true,
    );
    expect(urls.some((u) => u.includes("sample"))).toBe(false);

    // The worker runs under the page's CSP, including wasm-unsafe-eval, and nothing broke it.
    expect(seen.csp[0]).toContain("'wasm-unsafe-eval'");
    expect(seen.problems).toEqual([]);
  });

  test("aborting once the worker has started loading leaves one worker and no page error", async ({
    page,
  }) => {
    const seen = watch(page);
    await page.goto(HARNESS);
    const outcome = await page.evaluate(
      (b64) =>
        (
          window as unknown as {
            runOcrAborted: (b: string, phase: "loading") => Promise<string>;
          }
        ).runOcrAborted(b64, "loading"),
      base64,
    );
    expect(outcome).toBe("AbortError");

    const result = await runOcr(page);
    expect(result.text).toContain("password=hunter2");

    // One worker script and one fetch of each language file: no second worker was started.
    const count = (name: string) =>
      seen.requests.filter((r) => new URL(r.url).pathname.endsWith(name))
        .length;
    expect(count("/worker.min.js")).toBe(1);
    expect(count("/eng.traineddata.gz")).toBe(1);
    expect(count("/por.traineddata.gz")).toBe(1);
    expect(seen.pageErrors).toEqual([]);
    expect(seen.problems).toEqual([]);
  });

  test("aborting during recognition starts a fresh worker for the next call", async ({
    page,
  }) => {
    const seen = watch(page);
    await page.goto(HARNESS);
    const warm = await runOcr(page);
    expect(warm.text).toContain("password=hunter2");

    const outcome = await page.evaluate(
      (b64) =>
        (
          window as unknown as {
            runOcrAborted: (b: string, phase: "recognizing") => Promise<string>;
          }
        ).runOcrAborted(b64, "recognizing"),
      base64,
    );
    expect(outcome).toBe("AbortError");

    const result = await runOcr(page);
    expect(result.text).toContain("password=hunter2");
    // The aborted worker was terminated, so the next call fetched a second one.
    const workers = seen.requests.filter((r) =>
      new URL(r.url).pathname.endsWith("/worker.min.js"),
    );
    expect(workers).toHaveLength(2);
    expect(seen.pageErrors).toEqual([]);
  });
});
