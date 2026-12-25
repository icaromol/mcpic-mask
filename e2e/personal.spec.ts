import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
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
const LINES = { email: 1, phone: 2, cpf: 3, cnpj: 4, iban: 5, ip: 6, look: 7 };

test.describe.configure({ timeout: 150_000 });

const kinds = (page: Page) => page.getByRole("group", { name: "Look for" });
const items = (page: Page) => page.locator(".proposals li");
const regions = (page: Page) => page.getByText(/^Regions: \d+$/);

async function open(page: Page) {
  await page.goto("/");
  await loadViaPicker(page, "personal-sample.png", personalPng);
  await expect(page.getByLabel(canvasLabel.en)).toBeVisible();
}

test("every kind is on at first and finds its line, not the look-alikes", async ({
  page,
}) => {
  await open(page);
  const boxes = kinds(page).getByRole("checkbox");
  await expect(boxes).toHaveCount(6);
  for (const box of await boxes.all()) await expect(box).toBeChecked();

  await findSecrets(page);
  await expect(page.getByTestId("detect-status")).toContainText(
    "Boxes found: 6",
  );
  await expect(items(page)).toHaveText([
    /^1\. Email address/,
    /^2\. Phone number/,
    /^3\. CPF or CNPJ/,
    /^4\. CPF or CNPJ/,
    /^5\. IBAN/,
    /^6\. IP address/,
  ]);
});

test("a kind that is off gives no boxes, and the accepted ones are covered in the export", async ({
  page,
}) => {
  await open(page);
  await findSecrets(page);
  await expect(items(page)).toHaveCount(6);

  // Unchecking a kind takes its boxes out of the list straight away.
  await kinds(page).getByLabel("IP addresses").uncheck();
  await expect(items(page)).toHaveCount(5);
  await expect(page.getByTestId("proposal-count")).toHaveText(
    "Waiting for review: 5",
  );
  await expect(page.getByRole("button", { name: /IP address/ })).toHaveCount(0);

  // A new search with the kinds off does not bring them back.
  await kinds(page).getByLabel("Phone numbers").uncheck();
  await kinds(page).getByLabel("Email addresses").uncheck();
  await page.getByRole("button", { name: "Find sensitive text" }).click();
  await expect(page.getByTestId("detect-status")).toContainText(
    "Boxes found: 3",
    { timeout: 60_000 },
  );
  await expect(items(page)).toHaveText([
    /^1\. CPF or CNPJ/,
    /^2\. CPF or CNPJ/,
    /^3\. IBAN/,
  ]);

  // Checking one back does not add boxes until the next search.
  await kinds(page).getByLabel("IP addresses").check();
  await expect(items(page)).toHaveCount(3);

  await page.getByRole("button", { name: "Accept all" }).click();
  await expect(regions(page)).toHaveText("Regions: 3");
  await page.getByLabel("I reviewed every marked region").check();
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image" }).click();
  const path = await (await started).path();
  if (!path) throw new Error("The download has no file path");
  const exported = readFileSync(path);

  // The value of each accepted line is solid black; the other lines are untouched.
  const middle = (index: number): [number, number] => [
    300,
    (line(index)[0] ?? 0) + 18,
  ];
  for (const index of [LINES.cpf, LINES.cnpj, LINES.iban]) {
    const done = await inspect(page, exported, [middle(index)], [0, 1]);
    expect(done.points[0], `line ${index}`).toEqual([0, 0, 0, 255]);
  }
  for (const index of [0, LINES.email, LINES.phone, LINES.ip, LINES.look]) {
    const now = await inspect(page, exported, [], line(index));
    const before = await inspect(page, personalPng, [], line(index));
    expect(now.dark, `line ${index}`).toBe(before.dark);
  }
});

test("Find stays off while no kind is checked", async ({ page }) => {
  await open(page);
  for (const box of await kinds(page).getByRole("checkbox").all()) {
    await box.uncheck();
  }
  await expect(
    page.getByRole("button", { name: "Find sensitive text" }),
  ).toBeDisabled();
  await expect(
    page.getByText(
      "Choose at least one kind of text to look for, or add text to hide.",
    ),
  ).toBeVisible();
  await kinds(page).getByLabel("Passwords, keys and tokens").check();
  await expect(
    page.getByRole("button", { name: "Find sensitive text" }),
  ).toBeEnabled();
});

test.describe("pt-BR", () => {
  test.use({ locale: "pt-BR" });

  test("the kinds and the box labels are in Portuguese", async ({ page }) => {
    await page.goto("/");
    await loadViaPicker(page, "personal-sample.png", personalPng);
    const group = page.getByRole("group", { name: "Procurar" });
    await expect(group.getByRole("checkbox")).toHaveCount(6);
    await group.getByLabel("Telefones").uncheck();
    await findSecrets(page);
    await expect(items(page)).toHaveText([
      /^1\. Endereço de e-mail/,
      /^2\. CPF ou CNPJ/,
      /^3\. CPF ou CNPJ/,
      /^4\. IBAN/,
      /^5\. Endereço IP/,
    ]);
  });
});
