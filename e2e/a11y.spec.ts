import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import {
  canvasLabel,
  drawRegion,
  findSecrets,
  loadViaPicker,
  loadViaUrl,
  ocrPng,
} from "./support";

async function expectNoSeriousViolations(page: Page) {
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations.filter(
    (violation) =>
      violation.impact === "serious" || violation.impact === "critical",
  );
  expect(blocking, JSON.stringify(blocking, null, 2)).toEqual([]);
}

const locales = ["en", "pt-BR"] as const;
const labelBarName = { en: "Label bar", "pt-BR": "Barra de rótulo" };
const hatchName = { en: "Hatch", "pt-BR": "Hachura" };
const termLabels = {
  en: {
    input: "Word, phrase or pattern",
    mode: "Match as",
    regex: "Pattern (regex)",
  },
  "pt-BR": {
    input: "Palavra, frase ou padrão",
    mode: "Procurar como",
    regex: "Padrão (regex)",
  },
};
const replaceName = {
  en: "Replacement text",
  "pt-BR": "Texto de substituição",
};
const effectNames = {
  en: { pixelate: "Pixelate", blur: "Blur" },
  "pt-BR": { pixelate: "Pixelate", blur: "Desfoque" },
};
const effectWarning = {
  en: /^Pixelating or blurring is not redaction/,
  "pt-BR": /^Pixelar ou desfocar não é redação/,
};
const freeTextName = { en: "Free text", "pt-BR": "Texto livre" };
const textToWrite = { en: "Text to write", "pt-BR": "Texto a escrever" };
const schemes = ["light", "dark"] as const;

for (const locale of locales) {
  for (const colorScheme of schemes) {
    test.describe(`${locale}, ${colorScheme}`, () => {
      test.use({ locale, colorScheme });

      test("the landing screen has no serious or critical violations", async ({
        page,
      }) => {
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expectNoSeriousViolations(page);
      });

      test("the landing with a URL error has no serious or critical violations", async ({
        page,
      }) => {
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await loadViaUrl(page, "http://images.example.test/a.png", locale);
        await expect(page.getByRole("alert")).toBeVisible();
        await expectNoSeriousViolations(page);
      });

      test("the editor with an image and a region has no serious or critical violations", async ({
        page,
      }) => {
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await loadViaPicker(page);
        await drawRegion(page, canvasLabel[locale]);
        await expect(page.locator(".count")).not.toHaveText(/\b0$/);
        await expectNoSeriousViolations(page);
      });

      test("the editor with proposed boxes has no serious or critical violations", async ({
        page,
      }) => {
        test.setTimeout(150_000);
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await loadViaPicker(page, "ocr-sample.png", ocrPng);
        await expectNoSeriousViolations(page);
        // The Portuguese model misreads the @ of the sample's e-mail address.
        await page.locator("#detect-language").selectOption("eng");
        await findSecrets(page);
        await expect(page.locator(".proposals li")).toHaveCount(2);
        await expectNoSeriousViolations(page);

        // One kind off drops its boxes; with none checked, Find is disabled and a notice shows.
        const kinds = page
          .getByRole("group", { name: /^(Look for|Procurar)$/ })
          .getByRole("checkbox");
        await kinds.first().uncheck();
        await expect(page.locator(".proposals li")).toHaveCount(1);
        await expectNoSeriousViolations(page);
        for (const box of await kinds.all()) await box.uncheck();
        await expect(page.locator(".proposals li")).toHaveCount(0);
        await expectNoSeriousViolations(page);
      });

      test("the editor with typed terms and an inline error has no serious or critical violations", async ({
        page,
      }) => {
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await loadViaPicker(page);
        const input = page.getByLabel(termLabels[locale].input);
        await input.fill("acme");
        await input.press("Enter");
        // The panel ignores Enter while the terms chunk loads.
        await expect(page.locator(".terms-list li")).toHaveCount(1);
        await page
          .getByLabel(termLabels[locale].mode)
          .selectOption({ label: termLabels[locale].regex });
        await input.fill("(unclosed");
        await input.press("Enter");
        await expect(page.locator("#term-error")).toBeVisible();
        await expect(page.locator(".terms-list li")).toHaveCount(1);
        await expectNoSeriousViolations(page);
      });

      test("the editor with a label bar selected has no serious or critical violations", async ({
        page,
      }) => {
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await loadViaPicker(page);
        await drawRegion(page, canvasLabel[locale]);
        await page.getByRole("radio", { name: labelBarName[locale] }).check();
        await expect(
          page.getByLabel(/^(Label text|Texto do rótulo)/),
        ).toBeVisible();
        await expectNoSeriousViolations(page);
      });

      test("the editor with a hatch selected has no serious or critical violations", async ({
        page,
      }) => {
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await loadViaPicker(page);
        await drawRegion(page, canvasLabel[locale]);
        await page.getByRole("radio", { name: hatchName[locale] }).check();
        await expect(
          page.getByRole("radio", { name: hatchName[locale] }),
        ).toBeChecked();
        await expectNoSeriousViolations(page);
      });

      test("the editor with a replacement text selected has no serious or critical violations", async ({
        page,
      }) => {
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await loadViaPicker(page);
        await drawRegion(page, canvasLabel[locale]);
        await page.getByRole("radio", { name: replaceName[locale] }).check();
        await expect(
          page.getByRole("radio", { name: replaceName[locale] }),
        ).toBeChecked();
        await expectNoSeriousViolations(page);
        await page.getByRole("radio", { name: freeTextName[locale] }).check();
        await expect(
          page.getByRole("textbox", { name: textToWrite[locale] }),
        ).toBeVisible();
        await expectNoSeriousViolations(page);
      });

      for (const effect of ["pixelate", "blur"] as const) {
        test(`the editor with ${effect} selected and its warning shown has no serious or critical violations`, async ({
          page,
        }) => {
          await page.goto("/");
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          await loadViaPicker(page);
          await drawRegion(page, canvasLabel[locale]);
          await page
            .getByRole("radio", { name: effectNames[locale][effect] })
            .check();
          await expect(
            page.getByRole("note").filter({ hasText: effectWarning[locale] }),
          ).toHaveCount(2);
          await expectNoSeriousViolations(page);
        });
      }
    });
  }
}
