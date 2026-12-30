import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  canvasLabel,
  findSecrets,
  loadViaPicker,
  ocrPng,
  png,
} from "./support";

// Two editors on one page, as a host of `./react` mounts them: "custom" in pt-BR, "standard" in
// English, each with its own OCR location.
const harness = "/src/testing/react-harness.html";

async function open(page: Page) {
  await page.goto(harness);
  const first = page.getByTestId("custom");
  const second = page.getByTestId("standard");
  for (const editor of [first, second]) {
    await editor.locator('input[type="file"]').setInputFiles({
      name: "start.png",
      mimeType: "image/png",
      buffer: png,
    });
    await expect(editor.locator("figcaption")).toHaveText("start.png");
  }
  return { first, second };
}

// Fires a paste or drag event carrying an image on the element, and tells if it was taken.
function send(target: Locator, type: string, name: string) {
  return target.evaluate(
    (element, { base64, type, name }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], name, { type: "image/png" }));
      let event: Event;
      if (type === "paste") {
        event = new ClipboardEvent(type, { bubbles: true, cancelable: true });
        Object.defineProperty(event, "clipboardData", { value: transfer });
      } else {
        event = new DragEvent(type, {
          bubbles: true,
          cancelable: true,
          dataTransfer: transfer,
        });
      }
      element.dispatchEvent(event);
      return event.defaultPrevented;
    },
    { base64: png.toString("base64"), type, name },
  );
}

test("paste and drop load the image only in the editor they happen in", async ({
  page,
}) => {
  const { first, second } = await open(page);

  await send(first.locator("figcaption"), "dragenter", "drag.png");
  await expect(first.locator(".drop-overlay")).toBeVisible();
  await expect(second.locator(".drop-overlay")).toHaveCount(0);

  await send(first.locator("figcaption"), "drop", "dropped.png");
  await expect(first.locator("figcaption")).toHaveText("dropped.png");
  await expect(second.locator("figcaption")).toHaveText("start.png");

  await send(second.locator("canvas"), "paste", "pasted.png");
  await expect(second.locator("figcaption")).toHaveText("pasted.png");
  await expect(first.locator("figcaption")).toHaveText("dropped.png");

  // With two editors an event on nothing in particular has no clear destination.
  expect(await send(page.locator("body"), "drop", "body.png")).toBe(false);
  expect(await send(page.locator("body"), "paste", "body.png")).toBe(false);
});

test("a lone editor takes events on the blank page, not those of the host's content", async ({
  page,
}) => {
  const { first, second } = await open(page);
  await page.evaluate(() => {
    document.querySelector('[data-testid="standard"]')?.remove();
    document.body.insertAdjacentHTML("beforeend", '<input id="host">');
  });
  await expect(second).toHaveCount(0);
  const host = page.locator("#host");

  for (const type of ["paste", "dragover", "drop"]) {
    expect(await send(host, type, "host.png")).toBe(false);
  }
  await expect(first.locator("figcaption")).toHaveText("start.png");

  expect(await send(page.locator("body"), "paste", "body.png")).toBe(true);
  await expect(first.locator("figcaption")).toHaveText("body.png");
});

test("undo and delete act only on the editor with focus", async ({ page }) => {
  const { first, second } = await open(page);
  const one = first.getByText("Regiões: 1", { exact: true });
  const two = second.getByText("Regions: 1", { exact: true });
  const noneInSecond = second.getByText("Regions: 0", { exact: true });
  await first.getByRole("button", { name: "Adicionar região" }).click();
  await second.getByRole("button", { name: "Add region" }).click();

  await page.keyboard.press("Delete");
  await expect(noneInSecond).toBeVisible();
  await expect(one).toBeVisible();

  await page.keyboard.press("Control+z");
  await expect(two).toBeVisible();
  await expect(one).toBeVisible();

  // Nothing focused: neither editor acts.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("Control+z");
  await expect(two).toBeVisible();
  await expect(one).toBeVisible();

  // Drawing with the mouse focuses that editor's image, so Delete reaches it.
  const image = first.getByLabel(canvasLabel["pt-BR"]);
  await image.dragTo(image, {
    sourcePosition: { x: 0, y: 0 },
    targetPosition: { x: 40, y: 20 },
  });
  await expect(first.getByText("Regiões: 2", { exact: true })).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(one).toBeVisible();
  await expect(two).toBeVisible();
});

test("radio groups and ids do not clash between editors", async ({ page }) => {
  const { first, second } = await open(page);

  await first.getByRole("radio", { name: "Branco" }).check();
  await expect(first.getByRole("radio", { name: "Branco" })).toBeChecked();
  await expect(second.getByRole("radio", { name: "Black" })).toBeChecked();

  // Shows the strength slider and, by adding a term twice, the term error.
  await first.getByRole("radio", { name: "Desfoque" }).check();
  await second.getByRole("radio", { name: "Blur" }).check();
  for (const [editor, label] of [
    [first, "Palavra, frase ou padrão"],
    [second, "Word, phrase or pattern"],
  ] as const) {
    const input = editor.getByLabel(label);
    await input.fill("abc");
    await input.press("Enter");
    await expect(input).toHaveValue("");
    await input.fill("abc");
    await input.press("Enter");
    await expect(editor.getByRole("alert")).toBeVisible();
  }

  expect(
    await page.evaluate(() => {
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      return ids.filter((id, index) => ids.indexOf(id) !== index);
    }),
  ).toEqual([]);
});

test("each editor reads the OCR files from its own location, relative to the page", async ({
  page,
  context,
}) => {
  const requested: string[] = [];
  context.on("request", (request) => {
    requested.push(new URL(request.url()).pathname);
  });
  const { first, second } = await open(page);

  await first.getByRole("button", { name: "Encontrar texto sensível" }).click();
  await second.getByRole("button", { name: "Find sensitive text" }).click();

  for (const base of ["/src/testing/ocr-a/", "/src/testing/ocr-b/"]) {
    await expect
      .poll(() => requested.some((path) => path.startsWith(base)))
      .toBe(true);
  }
});

test("announcements follow a change of language", async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto("/");
  await loadViaPicker(page, "ocr-sample.png", ocrPng);
  const input = page.getByLabel("Word, phrase or pattern");
  await input.fill("abc");
  await input.press("Enter");
  await expect(
    page.getByRole("status").filter({ hasText: "Added: abc. Entries: 1." }),
  ).toHaveCount(1);

  await findSecrets(page);
  await page.getByRole("button", { name: "Accept all" }).click();
  const review = page.getByTestId("review-status");
  await expect(review).toContainText("Boxes accepted and now regions:");

  await page.locator("#language").selectOption("pt-BR");
  await expect(review).toContainText("Caixas aceitas, agora são regiões:");
  await expect(
    page.getByRole("status").filter({ hasText: "Adicionado: abc. Itens: 1." }),
  ).toHaveCount(1);
});
