import { readdirSync, readFileSync } from "node:fs";
import { copyFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import {
  failures,
  type Proposal,
  scoreImage,
  summarize,
  type Thresholds,
  type Truth,
} from "../../corpus/score.ts";
import { tools } from "./tools.ts";

// The committed screenshots and the thresholds the browser is held to
// (e2e/corpus-subset.spec.ts), here through the tool in Node.
const dir = fileURLToPath(new URL("../../corpus/subset/", import.meta.url));
const { subset } = JSON.parse(
  readFileSync(
    new URL("../../corpus/thresholds.json", import.meta.url),
    "utf8",
  ),
) as { subset: Thresholds };

it("stays above the OCR thresholds of the corpus subset", async () => {
  const out = await mkdtemp(join(tmpdir(), "mask-corpus-"));
  const images = [];
  for (const name of readdirSync(dir).filter((file) =>
    file.endsWith(".json"),
  )) {
    const truth = JSON.parse(readFileSync(join(dir, name), "utf8")) as Truth;
    const input = join(out, truth.image);
    await copyFile(join(dir, truth.image), input);
    const result = await tools[0]?.run({ path: input });
    expect(result?.isError).toBeUndefined();
    const { boxes = [] } = JSON.parse(result?.content[0]?.text ?? "{}") as {
      boxes?: ({ category: Proposal["category"] } & Proposal["box"])[];
    };
    const proposals = boxes.map(({ category, ...box }) => ({ category, box }));
    images.push(scoreImage(truth, "", proposals, 0));
  }

  expect(images.length).toBeGreaterThan(0);
  expect(failures(summarize(images), subset)).toEqual([]);
}, 120_000);
