import { expect, test } from "@playwright/test";
import { canvasLabel, findSecrets, loadViaPicker, ocrPng } from "./support";

test.describe.configure({ timeout: 150_000 });

const text = {
  en: {
    title: "Review before you share.",
    body: "Automatic detection can miss text, and no tool catches everything. Check the whole image yourself before you share it.",
    download: "Download image",
    confirm: "I reviewed every marked region",
  },
  "pt-BR": {
    title: "Revise antes de compartilhar.",
    body: "A detecção automática pode deixar texto passar, e nenhuma ferramenta pega tudo. Confira a imagem inteira por conta própria antes de compartilhar.",
    download: "Baixar imagem",
    confirm: "Revisei todas as regiões marcadas",
  },
} as const;

for (const locale of ["en", "pt-BR"] as const) {
  test.describe(locale, () => {
    test.use({ locale });

    test("the review notice is in the export panel, with and without a detection run, and describes the download button", async ({
      page,
    }) => {
      const { title, body, download, confirm } = text[locale];
      await page.goto("/");
      await loadViaPicker(page, "ocr-sample.png", ocrPng);
      await expect(page.getByLabel(canvasLabel[locale])).toBeVisible();

      const notice = page.locator('[id$="review-notice"]');
      const button = page.getByRole("button", { name: download });
      await expect(notice).toHaveText(`${title} ${body}`);
      await expect(button).toHaveAccessibleDescription(`${title} ${body}`);

      await findSecrets(page);
      await expect(notice).toHaveText(`${title} ${body}`);
      await expect(page.getByText(body)).toHaveCount(1);

      // The notice asks for no click of its own: after review, the one confirmation that was
      // already there is all that stands between the user and the download.
      await page
        .getByRole("button", { name: /^(Accept all|Aceitar todas)$/ })
        .click();
      await expect(page.getByRole("checkbox", { name: confirm })).toHaveCount(
        1,
      );
      await expect(notice).toBeVisible();
      await page.getByRole("checkbox", { name: confirm }).check();
      await expect(button).toBeEnabled();
    });
  });
}
