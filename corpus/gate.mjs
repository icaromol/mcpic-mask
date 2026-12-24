// Fails when a required secret is not detected, or an image without secrets gets a box.
// Runs the built package the way Node users do: pnpm build:core && node corpus/gate.mjs
//   node corpus/gate.mjs [--dir <folder>] [--category <name>] [image-id...]
// --category and the ids narrow what is required; images without secrets are always checked.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { PERSONAL_CATEGORIES } from "../dist-core/core/detect/categories.js";
import { foundInText } from "../dist-core/core/detect/find.js";
import { closeOcr, recognizeImage } from "../dist-core/core/ocr/engine.js";
import { scoreImage, secretText } from "./score.ts";

const { values, positionals: ids } = parseArgs({
  options: {
    dir: { type: "string" },
    category: { type: "string" },
    // Also print what the OCR read, to tell a rule problem from a reading one.
    text: { type: "boolean" },
  },
  allowPositionals: true,
});
const dir = values.dir
  ? resolve(values.dir)
  : fileURLToPath(new URL("./subset/", import.meta.url));
const assets = {
  langPath: fileURLToPath(new URL("../dist-core/ocr/models", import.meta.url)),
};

const truths = readdirSync(dir)
  .filter((name) => name.endsWith(".json"))
  .sort()
  .map((name) => JSON.parse(readFileSync(join(dir, name), "utf8")));
const unknown = ids.filter((id) => !truths.some((truth) => truth.id === id));
if (unknown.length) throw new Error(`Unknown image: ${unknown.join(", ")}`);

const required = (secret) =>
  !values.category || secret.category === values.category;

let total = 0;
let missed = 0;
let full = 0;
let proposals = 0;
let offSecret = 0;
let noisy = 0;

for (const truth of truths) {
  const clean = truth.secrets.length === 0;
  if (!clean && ids.length && !ids.includes(truth.id)) continue;
  const result = await recognizeImage(
    readFileSync(join(dir, truth.image)),
    ["eng", "por"],
    assets,
  );
  const found = foundInText(result, truth, ["secrets", ...PERSONAL_CATEGORIES]);
  const score = scoreImage(truth, result.text, found, 0);
  if (values.text) console.log(`--- ${truth.id}\n${result.text}\n---`);
  proposals += score.proposals.length;
  offSecret += score.proposals.filter((p) => !p.right).length;
  if (clean && found.length) {
    noisy += 1;
    console.log(`FAIL ${truth.id}: ${found.length} box(es) on a clean image`);
  }
  score.secrets.forEach((s, i) => {
    if (!required(truth.secrets[i])) return;
    total += 1;
    if (!s.detected) missed += 1;
    if (s.full) full += 1;
    const state = !s.detected ? "MISS" : s.full ? "full" : "part";
    // Every value in the corpus is fake; the head is enough to tell them apart.
    console.log(
      `${state} ${truth.id} ${s.category} ${secretText(truth.secrets[i]).slice(0, 6)}… coverage=${s.coverage.toFixed(2)} read=${s.read}`,
    );
  });
}
await closeOcr();

console.log(
  `required=${total} missed=${missed} full=${full} boxes=${proposals} off-secret=${offSecret} noisy-clean=${noisy}`,
);
if (total === 0) console.log("FAIL nothing was required");
process.exit(missed || noisy || total === 0 ? 1 : 0);
