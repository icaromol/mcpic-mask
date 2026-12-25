import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
  canvasLabel,
  drawRegion,
  findSecrets,
  inspect,
  loadViaPicker,
  ocrPng,
} from "./support";

// ocr-sample.png: 820x240, text at x=30 and y=30/90/150, 36px monospace (make-ocr-fixture.ts).
const PASSWORD_ROWS = { top: 90, bottom: 126 };

test.describe.configure({ timeout: 150_000 });

const regions = (page: Page) => page.getByText(/^Regions: \d+$/);
const find = (page: Page) =>
  page.getByRole("button", { name: "Find sensitive text" });
const accept = (page: Page) =>
  page.getByRole("button", { name: "Accept box 1, Password" });
const dismiss = (page: Page) =>
  page.getByRole("button", { name: "Dismiss box 1, Password" });

async function open(page: Page) {
  await page.goto("/");
  await loadViaPicker(page, "ocr-sample.png", ocrPng);
  await expect(page.getByLabel(canvasLabel.en)).toBeVisible();
  // The sample also has an e-mail line; these tests are about the password line.
  await page.getByLabel("Email addresses").uncheck();
}

// Counts amber-tinted pixels (the proposal overlay on a white background) in a band of rows.
function tinted(page: Page, top: number, bottom: number): Promise<number> {
  return page.evaluate(
    ([from, to]) => {
      const canvas =
        document.querySelector<HTMLCanvasElement>("canvas.preview");
      const context = canvas?.getContext("2d");
      if (!canvas || !context) throw new Error("No preview canvas");
      const { data } = context.getImageData(
        0,
        from ?? 0,
        canvas.width,
        (to ?? 0) - (from ?? 0),
      );
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        const [r = 0, , b = 0] = [data[i], data[i + 1], data[i + 2]];
        if (r > 240 && b > 150 && b < 215) count += 1;
      }
      return count;
    },
    [top, bottom] as const,
  );
}

test("finds the password, shows it as a proposal, and covers it only once accepted", async ({
  page,
}) => {
  await open(page);
  await findSecrets(page);

  await expect(page.getByTestId("detect-status")).toContainText(
    "Boxes found: 1",
  );
  await expect(page.getByTestId("proposal-count")).toHaveText(
    "Waiting for review: 1",
  );
  await expect(page.locator(".proposals li")).toHaveText(/1\. Password/);
  await expect(regions(page)).toHaveText("Regions: 0");

  // The proposal is drawn over the password line only, and nothing is covered yet.
  expect(
    await tinted(page, PASSWORD_ROWS.top, PASSWORD_ROWS.bottom),
  ).toBeGreaterThan(2000);
  expect(await tinted(page, 0, 75)).toBe(0);
  expect(await tinted(page, 150, 240)).toBe(0);

  // Export waits for the review.
  const download = page.getByRole("button", { name: "Download image" });
  await expect(download).toBeDisabled();
  await expect(page.getByText("Boxes waiting for review: 1")).toBeVisible();

  await accept(page).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await expect(page.getByTestId("review-status")).toHaveText(
    "Box accepted and now a region. Waiting for review: 0.",
  );
  await expect(find(page)).toBeFocused();
  await expect(page.locator(".proposals")).toHaveCount(0);

  await page.getByLabel("I reviewed every marked region").check();
  const started = page.waitForEvent("download");
  await download.click();
  const path = await (await started).path();
  if (!path) throw new Error("The download has no file path");
  const exported = readFileSync(path);

  // Under the box the pixels are solid black; the other lines are untouched.
  const points: [number, number][] = [
    [60, 108],
    [200, 108],
    [340, 108],
  ];
  const first = [0, 75] as [number, number];
  const last = [150, 240] as [number, number];
  const done = await inspect(page, exported, points, first);
  for (const pixel of done.points) expect(pixel).toEqual([0, 0, 0, 255]);
  const original = await inspect(page, ocrPng, points, first);
  expect(done.dark).toBe(original.dark);
  expect(done.dark).toBeGreaterThan(0);
  expect((await inspect(page, exported, [], last)).dark).toBe(
    (await inspect(page, ocrPng, [], last)).dark,
  );
});

test("an accepted box takes the chosen cover colour", async ({ page }) => {
  await open(page);
  await page.getByRole("radio", { name: "White" }).check();
  await findSecrets(page);
  await accept(page).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await page.getByLabel("I reviewed every marked region").check();
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image" }).click();
  const path = await (await started).path();
  if (!path) throw new Error("The download has no file path");
  const done = await inspect(page, readFileSync(path), [[200, 108]], [0, 1]);
  expect(done.points[0]).toEqual([255, 255, 255, 255]);
  // The text itself is gone: no dark pixel is left in the password rows.
  expect((await inspect(page, readFileSync(path), [], [90, 126])).dark).toBe(0);
});

// Under a bar in #2563eb with white text no pixel may stay black, as the sample text is.
async function expectBlueBarExport(page: Page) {
  await page.getByLabel("I reviewed every marked region").check();
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image" }).click();
  const path = await (await started).path();
  if (!path) throw new Error("The download has no file path");
  const pixels = await page.evaluate(async (base64) => {
    const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([data]));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The 2D canvas is not available");
    context.drawImage(bitmap, 0, 0);
    const rows = context.getImageData(0, 92, bitmap.width, 32).data;
    let bar = 0;
    let darkest = 255;
    let white = 0;
    for (let i = 0; i < rows.length; i += 4) {
      const [r = 0, g = 0, b = 0] = [rows[i], rows[i + 1], rows[i + 2]];
      darkest = Math.min(darkest, r);
      if (r === 37 && g === 99 && b === 235) bar += 1;
      if (r === 255 && g === 255 && b === 255) white += 1;
    }
    return { bar, darkest, white };
  }, readFileSync(path).toString("base64"));
  expect(pixels.bar).toBeGreaterThan(1000);
  expect(pixels.white).toBeGreaterThan(0);
  expect(pixels.darkest).toBeGreaterThanOrEqual(37);
}

async function chooseLabelBarInBlue(page: Page) {
  await page.getByRole("radio", { name: "Label bar" }).check();
  await page.getByLabel("Label text").fill("API KEY");
  await page.getByLabel("Custom colour").fill("#2563eb");
}

test("an accepted box takes the chosen label bar", async ({ page }) => {
  await open(page);
  await chooseLabelBarInBlue(page);
  await findSecrets(page);
  await accept(page).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await expectBlueBarExport(page);
});

test("accept all uses the chosen label bar, as one undo step", async ({
  page,
}) => {
  await open(page);
  await chooseLabelBarInBlue(page);
  await findSecrets(page);
  await page.getByRole("button", { name: "Accept all" }).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await expectBlueBarExport(page);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(regions(page)).toHaveText("Regions: 0");
});

async function chooseReplacementInBlue(page: Page) {
  await page.getByRole("radio", { name: "Replacement text" }).check();
  await page.getByRole("radio", { name: "hunter2" }).check();
  await page.getByLabel("Custom colour").fill("#2563eb");
}

test("an accepted box takes the chosen replacement text", async ({ page }) => {
  await open(page);
  await chooseReplacementInBlue(page);
  await findSecrets(page);
  await accept(page).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await expectBlueBarExport(page);
});

test("accept all uses the chosen replacement text, as one undo step", async ({
  page,
}) => {
  await open(page);
  await chooseReplacementInBlue(page);
  await findSecrets(page);
  await page.getByRole("button", { name: "Accept all" }).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await expectBlueBarExport(page);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(regions(page)).toHaveText("Regions: 0");
});

// The sample text is pure black on pure white; under a pixelate or a blur the password rows
// hold in-between greys and nothing that is still pure black.
async function expectSmeared(page: Page) {
  await page.getByLabel("I reviewed every marked region").check();
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image" }).click();
  const path = await (await started).path();
  if (!path) throw new Error("The download has no file path");
  const pixels = await page.evaluate(async (base64) => {
    const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([data]));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The 2D canvas is not available");
    context.drawImage(bitmap, 0, 0);
    const rows = context.getImageData(0, 92, bitmap.width, 32).data;
    let black = 0;
    let grey = 0;
    for (let i = 0; i < rows.length; i += 4) {
      const red = rows[i] ?? 0;
      if (red === 0) black += 1;
      else if (red > 0 && red < 255) grey += 1;
    }
    return { black, grey };
  }, readFileSync(path).toString("base64"));
  expect(pixels.grey).toBeGreaterThan(500);
  expect(pixels.black).toBe(0);
}

for (const effect of ["Pixelate", "Blur"]) {
  test(`an accepted box takes the chosen ${effect.toLowerCase()}`, async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("radio", { name: effect }).check();
    await findSecrets(page);
    await accept(page).click();
    await expect(regions(page)).toHaveText("Regions: 1");
    await expectSmeared(page);
  });

  test(`accept all uses the chosen ${effect.toLowerCase()}, as one undo step`, async ({
    page,
  }) => {
    await open(page);
    await page.getByRole("radio", { name: effect }).check();
    await findSecrets(page);
    await page.getByRole("button", { name: "Accept all" }).click();
    await expect(regions(page)).toHaveText("Regions: 1");
    await expectSmeared(page);

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(regions(page)).toHaveText("Regions: 0");
  });
}

// Under a hatch in #2563eb no black from the sample text may stay: only blue and white.
async function expectHatchExport(page: Page) {
  await page.getByLabel("I reviewed every marked region").check();
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image" }).click();
  const path = await (await started).path();
  if (!path) throw new Error("The download has no file path");
  const pixels = await page.evaluate(async (base64) => {
    const data = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([data]));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("The 2D canvas is not available");
    context.drawImage(bitmap, 0, 0);
    const rows = context.getImageData(0, 92, bitmap.width, 32).data;
    let blue = 0;
    let white = 0;
    let darkest = 255;
    for (let i = 0; i < rows.length; i += 4) {
      const [r = 0, g = 0, b = 0] = [rows[i], rows[i + 1], rows[i + 2]];
      darkest = Math.min(darkest, r);
      if (r === 37 && g === 99 && b === 235) blue += 1;
      if (r === 255 && g === 255 && b === 255) white += 1;
    }
    return { blue, white, darkest };
  }, readFileSync(path).toString("base64"));
  expect(pixels.blue).toBeGreaterThan(1000);
  expect(pixels.white).toBeGreaterThan(1000);
  expect(pixels.darkest).toBeGreaterThanOrEqual(37);
}

test("an accepted box takes the chosen hatch", async ({ page }) => {
  await open(page);
  await page.getByRole("radio", { name: "Hatch" }).check();
  await page.getByLabel("Custom colour").fill("#2563eb");
  await findSecrets(page);
  await accept(page).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await expectHatchExport(page);
});

test("accept all uses the chosen hatch, as one undo step", async ({ page }) => {
  await open(page);
  await page.getByRole("radio", { name: "Hatch" }).check();
  await page.getByLabel("Custom colour").fill("#2563eb");
  await findSecrets(page);
  await page.getByRole("button", { name: "Accept all" }).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await expectHatchExport(page);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(regions(page)).toHaveText("Regions: 0");
});

test("keyboard: dismiss, find again, accept all as one undo step", async ({
  page,
}) => {
  await open(page);
  await findSecrets(page);

  await page.keyboard.press("Tab");
  await expect(accept(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dismiss(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".proposals")).toHaveCount(0);
  await expect(find(page)).toBeFocused();
  await expect(page.getByTestId("review-status")).toHaveText(
    "Box dismissed. Waiting for review: 0.",
  );
  await expect(regions(page)).toHaveText("Regions: 0");
  expect(await tinted(page, 0, 240)).toBe(0);

  // A second run reuses the loaded model and brings the box back.
  await find(page).click();
  await expect(page.getByTestId("proposal-count")).toBeVisible({
    timeout: 30_000,
  });
  await page.getByRole("button", { name: "Accept all" }).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await expect(page.getByTestId("review-status")).toHaveText(
    "Boxes accepted and now regions: 1.",
  );

  // Running it again does not propose what is already covered.
  await find(page).click();
  await expect(page.getByTestId("detect-status")).toContainText(
    "Everything found is already under a region",
    {
      timeout: 30_000,
    },
  );
  await expect(page.locator(".proposals")).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(regions(page)).toHaveText("Regions: 0");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(regions(page)).toHaveText("Regions: 1");

  // Dismiss all, after another run on an image with a hand-drawn region.
  await page.getByRole("button", { name: "Undo" }).click();
  await find(page).click();
  await expect(page.getByTestId("proposal-count")).toBeVisible({
    timeout: 30_000,
  });
  await drawRegion(page);
  await page.getByRole("button", { name: "Dismiss all" }).click();
  await expect(page.locator(".proposals")).toHaveCount(0);
  await expect(regions(page)).toHaveText("Regions: 1");
});

test("cancel stops detection and leaves the editor usable", async ({
  page,
}) => {
  await open(page);
  await find(page).click();
  const cancel = page.getByRole("button", { name: "Cancel" });
  await expect(cancel).toBeFocused();
  await expect(page.getByRole("progressbar")).toBeVisible();
  // Export waits while a run is in progress, so a secret cannot slip out before the result.
  await expect(
    page.getByRole("button", { name: "Download image" }),
  ).toBeDisabled();
  await expect(page.getByText("Detection is still running.")).toBeVisible();
  await cancel.click();
  await expect(
    page.getByRole("button", { name: "Download image" }),
  ).toBeEnabled();

  await expect(page.getByTestId("detect-status")).toContainText(
    "Detection cancelled",
  );
  await expect(find(page)).toBeFocused();
  await expect(find(page)).toBeEnabled();
  await expect(
    page.getByText("Detection did not finish, so some text may not be marked."),
  ).toBeVisible();
  await drawRegion(page);
  await expect(regions(page)).toHaveText("Regions: 1");
  await expect(page.locator(".proposals")).toHaveCount(0);
});

test("Dismiss all does not bring back the export without a new confirmation", async ({
  page,
}) => {
  await open(page);
  await drawRegion(page);
  const confirm = page.getByLabel("I reviewed every marked region");
  const download = page.getByRole("button", { name: "Download image" });
  await confirm.check();
  await expect(download).toBeEnabled();

  await findSecrets(page);
  await page.getByRole("button", { name: "Dismiss all" }).click();
  await expect(page.locator(".proposals")).toHaveCount(0);
  await expect(confirm).not.toBeChecked();
  await expect(download).toBeDisabled();
  await confirm.check();
  await expect(download).toBeEnabled();
});

test("loading another image during a run drops the result of the first one", async ({
  page,
}) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/PP-OCRv6_small_rec.ort", async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  await open(page);
  await find(page).click();
  await expect(page.getByRole("progressbar")).toBeVisible();

  await loadViaPicker(page);
  await expect(page.getByRole("figure")).toContainText("sample.png");
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  release();

  // Run again on the new image: its own result is the only one that can appear.
  await find(page).click();
  await expect(page.getByTestId("detect-status")).toContainText(
    "Nothing found",
    { timeout: 90_000 },
  );
  await expect(page.locator(".proposals")).toHaveCount(0);
  await expect(page.getByTestId("proposal-count")).toHaveCount(0);
  await expect(regions(page)).toHaveText("Regions: 0");
});

test.describe("when the model cannot be loaded", () => {
  for (const [locale, messages] of [
    [
      "en",
      {
        find: "Find sensitive text",
        error: "Detection did not work",
        reminder: "Detection did not finish",
      },
    ],
    [
      "pt-BR",
      {
        find: "Encontrar texto sensível",
        error: "A detecção não funcionou",
        reminder: "A detecção não terminou",
      },
    ],
  ] as const) {
    test.describe(locale, () => {
      test.use({ locale });

      test("shows an error and keeps the editor usable", async ({ page }) => {
        await page.route("**/PP-OCRv6_small_rec.ort", (route) => route.abort());
        await page.goto("/");
        await loadViaPicker(page, "ocr-sample.png", ocrPng);
        await page.getByRole("button", { name: messages.find }).click();

        await expect(page.getByRole("alert")).toContainText(messages.error, {
          timeout: 60_000,
        });
        await expect(
          page.getByRole("button", { name: messages.find }),
        ).toBeEnabled();
        await expect(page.getByRole("progressbar")).toHaveCount(0);
        await expect(page.getByText(messages.reminder)).toBeVisible();
        await drawRegion(page, canvasLabel[locale]);
        await expect(page.getByText(/^(Regions|Regiões): 1$/)).toBeVisible();
      });
    });
  }
});
