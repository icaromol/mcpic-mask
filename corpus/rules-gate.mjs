// Fails when the detection rules lose a match the base commit had, mark what they must not,
// or miss a required form. Runs the built package: pnpm build:core && node corpus/rules-gate.mjs
//   node corpus/rules-gate.mjs [kept|forbidden|required...]
//
// base-spans.json holds, for each text of `kept`, what the rules of commit 024db57 matched.
import { readFileSync } from "node:fs";
import { PERSONAL_CATEGORIES } from "../dist-core/core/detect/categories.js";
import { detect } from "../dist-core/core/detect/find.js";
import { forbidden, kept, required } from "./rules-cases.mjs";

const spans = JSON.parse(
  readFileSync(new URL("./base-spans.json", import.meta.url), "utf8"),
);
const groups = process.argv.slice(2);
const wanted = (name) => groups.length === 0 || groups.includes(name);

// The character offsets the current rules hide.
function marked(text) {
  const offsets = new Set();
  for (const m of detect(text, ["secrets", ...PERSONAL_CATEGORIES]))
    for (let i = m.offset; i < m.offset + m.length; i++) offsets.add(i);
  return offsets;
}

const failures = [];
const uncovered = (offsets, text, start, end) => {
  for (let i = start; i < end; i++)
    if (!/\s/.test(text[i]) && !offsets.has(i)) return true;
  return false;
};

if (wanted("kept")) {
  if (spans.length !== kept.length) failures.push("base-spans.json is stale");
  kept.forEach((text, i) => {
    const offsets = marked(text);
    for (const [start, end] of spans[i] ?? [])
      if (uncovered(offsets, text, start, end))
        failures.push(`kept #${i}: ${JSON.stringify(text.slice(start, end))}`);
  });
}
if (wanted("forbidden"))
  for (const { text, avoid } of forbidden) {
    const offsets = [...marked(text)];
    const from = avoid ? text.indexOf(avoid) : 0;
    const to = avoid ? from + avoid.length : text.length;
    if (offsets.some((i) => i >= from && i < to))
      failures.push(`forbidden: ${JSON.stringify(text)}`);
  }
if (wanted("required"))
  for (const { text, cover } of required) {
    const start = text.indexOf(cover);
    if (uncovered(marked(text), text, start, start + cover.length))
      failures.push(`required: ${JSON.stringify(text)}`);
  }

for (const failure of failures) console.log(`FAIL ${failure}`);
console.log(`failures=${failures.length}`);
process.exit(failures.length ? 1 : 0);
