import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
  addTerm,
  canvasLabel,
  findSecrets,
  inspect,
  loadViaPicker,
  personalPng,
} from "./support";

// personal-sample.png: 820x440, a line every 50px from y=20, 36px monospace (make-personal-fixture.ts).
const line = (index: number): [number, number] => [
  20 + index * 50,
  20 + index * 50 + 36,
];

test.describe.configure({ timeout: 150_000 });

const items = (page: Page) => page.locator(".proposals li");
const regions = (page: Page) => page.getByText(/^Regions: \d+$/);
const termList = (page: Page) =>
  page.getByRole("list", { name: "Text to hide" });
const termError = (page: Page) => page.locator('[id$="term-error"]');

async function open(page: Page) {
  await page.goto("/");
  await loadViaPicker(page, "personal-sample.png", personalPng);
  await expect(page.getByLabel(canvasLabel.en)).toBeVisible();
  // Only the typed terms are under test.
  const kinds = page
    .getByRole("group", { name: "Look for" })
    .getByRole("checkbox");
  await expect(kinds).toHaveCount(6);
  for (const box of await kinds.all()) {
    await box.uncheck();
  }
}

test("a word and a pattern each become boxes, and only accepted ones are covered", async ({
  page,
}) => {
  await open(page);
  const find = page.getByRole("button", { name: "Find sensitive text" });
  await expect(find).toBeDisabled();

  // A phrase matches whatever the case and spacing, a pattern is read as one.
  await addTerm(page, "  customer   RECORD ");
  await addTerm(page, "order \\d+", "Pattern (regex)");
  await expect(termList(page).locator("li")).toHaveCount(2);
  await expect(termList(page).locator("li").nth(1)).toContainText(
    "Pattern (regex)order \\d+",
  );
  await expect(find).toBeEnabled();

  await findSecrets(page);
  await expect(items(page)).toHaveText([
    /^1\. Text you chose/,
    /^2\. Text you chose/,
  ]);

  await items(page)
    .first()
    .getByRole("button", { name: /^Accept/ })
    .click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await expect(items(page)).toHaveCount(1);

  // Changing the terms leaves what was accepted alone and takes effect on the next search.
  await termList(page)
    .getByRole("button", { name: /customer record/i })
    .click();
  await expect(termList(page).locator("li")).toHaveCount(1);
  await expect(regions(page)).toHaveText("Regions: 1");
  await expect(items(page)).toHaveCount(1);

  await page.getByRole("button", { name: "Find sensitive text" }).click();
  await expect(page.getByTestId("detect-status")).toContainText(
    "Boxes found: 1",
    { timeout: 60_000 },
  );
  await expect(items(page)).toHaveCount(1);
  await expect(regions(page)).toHaveText("Regions: 1");

  await page.getByRole("button", { name: "Accept all" }).click();
  await expect(regions(page)).toHaveText("Regions: 2");
  await page.getByLabel("I reviewed every marked region").check();
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image" }).click();
  const path = await (await started).path();
  if (!path) throw new Error("The download has no file path");
  const exported = readFileSync(path);

  for (const index of [0, 7]) {
    const done = await inspect(
      page,
      exported,
      [[200, line(index)[0] + 18]],
      [0, 1],
    );
    expect(done.points[0], `line ${index}`).toEqual([0, 0, 0, 255]);
  }
  for (const index of [1, 3, 5]) {
    const now = await inspect(page, exported, [], line(index));
    const before = await inspect(page, personalPng, [], line(index));
    expect(now.dark, `line ${index}`).toBe(before.dark);
  }
});

test("Enter adds a term and Delete on its row removes it", async ({ page }) => {
  await open(page);
  const input = page.getByLabel("Word, phrase or pattern");
  await input.fill("one");
  await input.press("Enter");
  await input.fill("two");
  await input.press("Enter");
  await expect(input).toHaveValue("");
  await expect(termList(page).locator("li")).toHaveCount(2);

  // A region stays selected, so Delete must act on the term and not on the region.
  await page.getByRole("button", { name: "Add region" }).click();
  await expect(regions(page)).toHaveText("Regions: 1");
  await termList(page).getByRole("button", { name: /two/ }).focus();
  await page.keyboard.press("Delete");
  await expect(termList(page).locator("li")).toHaveCount(1);
  await expect(regions(page)).toHaveText("Regions: 1");
  await expect(
    termList(page).getByRole("button", { name: /one/ }),
  ).toBeFocused();

  await page.keyboard.press("Delete");
  await expect(termList(page)).toHaveCount(0);
  await expect(input).toBeFocused();
});

test("a second Enter while the first add is loading, and an Enter that ends a composition, add nothing extra", async ({
  page,
}) => {
  await open(page);
  const input = page.getByLabel("Word, phrase or pattern");
  await input.fill("acme");
  await input.press("Enter");
  await input.press("Enter");
  await expect(termList(page).locator("li")).toHaveCount(1);
  await expect(termError(page)).toHaveCount(0);

  await input.fill("café");
  await input.evaluate((element) => {
    element.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await expect(termList(page).locator("li")).toHaveCount(1);
  await expect(input).toHaveValue("café");
  await input.press("Enter");
  await expect(termList(page).locator("li")).toHaveCount(2);
});

test("an invalid, too complex or repeated entry shows an inline error and adds nothing", async ({
  page,
}) => {
  await open(page);
  const input = page.getByLabel("Word, phrase or pattern");

  await addTerm(page, "(unclosed", "Pattern (regex)");
  await expect(termError(page)).toContainText("Not a valid pattern");
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(input).toHaveAttribute("aria-describedby", /term-error$/);
  await expect(input).toHaveValue("(unclosed");

  // Typing clears the message; a literal with the same characters is fine.
  await input.fill("(unclosed");
  await expect(termError(page)).toHaveCount(0);
  await page.getByLabel("Match as").selectOption({ label: "Words or phrase" });
  await input.press("Enter");
  await expect(termError(page)).toHaveCount(0);
  await expect(termList(page).locator("li")).toHaveCount(1);

  await addTerm(page, "a(?=b)", "Pattern (regex)");
  await expect(termError(page)).toContainText("Not a valid pattern");
  await addTerm(page, "[a-z]{1,900}x", "Pattern (regex)");
  await expect(termError(page)).toContainText("Too complex");
  await addTerm(page, "x".repeat(201));
  await expect(termError(page)).toContainText("Use at most 200 characters.");
  await addTerm(page, "(unclosed");
  await expect(termError(page)).toHaveText("Already in the list.");
  await expect(termList(page).locator("li")).toHaveCount(1);
});

test.describe("pt-BR", () => {
  test.use({ locale: "pt-BR" });

  test("the controls, the error and the box labels are in Portuguese", async ({
    page,
  }) => {
    await page.goto("/");
    await loadViaPicker(page, "personal-sample.png", personalPng);
    const group = page.getByRole("group", { name: "Procurar" });
    await expect(group.getByRole("checkbox")).toHaveCount(6);
    for (const box of await group.getByRole("checkbox").all()) {
      await box.uncheck();
    }

    const input = page.getByLabel("Palavra, frase ou padrão");
    await page
      .getByLabel("Procurar como")
      .selectOption({ label: "Padrão (regex)" });
    await input.fill("(aberto");
    await input.press("Enter");
    await expect(page.locator('[id$="term-error"]')).toContainText(
      "Padrão inválido",
    );

    await input.fill("order \\d+");
    await input.press("Enter");
    const list = page.getByRole("list", { name: "Texto a esconder" });
    await expect(list.locator("li")).toHaveCount(1);
    await expect(
      list.getByRole("button", { name: "Remover Padrão (regex) order \\d+" }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Encontrar texto sensível" })
      .click();
    await expect(page.getByTestId("proposal-count")).toBeVisible({
      timeout: 90_000,
    });
    await expect(items(page)).toHaveText([/^1\. Texto escolhido por você/]);
  });
});
