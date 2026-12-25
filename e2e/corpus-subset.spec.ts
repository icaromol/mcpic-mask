import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { HARNESS, runCorpus } from "../corpus/run.ts";
import {
  failures,
  summarize,
  type Thresholds,
  type Truth,
} from "../corpus/score.ts";

// The small committed part of the OCR corpus (corpus/generate.ts --subset): the browser
// worker has to stay above the thresholds for it.
const dir = fileURLToPath(new URL("../corpus/subset/", import.meta.url));
const { subset } = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../corpus/thresholds.json", import.meta.url)),
    "utf8",
  ),
) as { subset: Thresholds };

test("the committed corpus subset stays above its OCR thresholds", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const truths = readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(`${dir}${name}`, "utf8")) as Truth);
  expect(truths.length).toBeGreaterThan(0);

  await page.goto(HARNESS);
  const { images } = await runCorpus(page, dir, truths);

  expect(failures(summarize(images), subset)).toEqual([]);
});
