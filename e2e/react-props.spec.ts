import { expect, type Locator, test } from "@playwright/test";
import { imageHost, png, serveImages, urlLabel } from "./support";

const harness = "/src/testing/react-harness.html";
const custom = "Baixe o arquivo e abra ele aqui.";

async function load(editor: Locator, label: string) {
  const field = editor.getByLabel(label);
  await field.fill(`${imageHost}/shot.png`);
  await field.press("Enter");
}

test("locale and linkErrorMessage change one editor and leave the other and the page alone", async ({
  page,
  context,
}) => {
  await serveImages(context, { cors: false });
  await page.goto(harness);
  const pinned = page.getByTestId("custom");
  const plain = page.getByTestId("standard");

  await load(pinned, urlLabel["pt-BR"]);
  await load(plain, urlLabel.en);

  await expect(pinned.getByRole("alert")).toHaveText(custom);
  await expect(plain.getByRole("alert")).toContainText(
    "The browser could not fetch this image.",
  );
  await expect(pinned.locator(".mask-editor")).toHaveAttribute("lang", "pt-BR");
  await expect(plain.locator(".mask-editor")).not.toHaveAttribute("lang");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle("React editor harness");
  expect(await page.evaluate(() => localStorage.getItem("locale"))).toBeNull();

  // The editor chunk, loaded on demand, is in the same language.
  await pinned.locator('input[type="file"]').setInputFiles({
    name: "sample.png",
    mimeType: "image/png",
    buffer: png,
  });
  await expect(
    pinned.getByRole("button", { name: "Baixar imagem" }),
  ).toBeVisible();
});

test("linkErrorMessage replaces only the failed fetch, not the other link errors", async ({
  page,
}) => {
  await page.goto(harness);
  const pinned = page.getByTestId("custom");
  const field = pinned.getByLabel(urlLabel["pt-BR"]);

  await field.fill("http://images.example.test/shot.png");
  await field.press("Enter");

  await expect(pinned.getByRole("alert")).toContainText("https://");
  await expect(pinned.getByRole("alert")).not.toHaveText(custom);
});
