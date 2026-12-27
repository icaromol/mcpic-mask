import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const core = fileURLToPath(new URL("../", import.meta.url));
const sources = readdirSync(core, { recursive: true, encoding: "utf8" }).filter(
  (file) => file.endsWith(".ts") && !file.endsWith(".test.ts"),
);
// (?i:x) and (?-i:x) are syntax errors before Safari 26, Firefox 132 and Chrome 125.
const MODIFIER_GROUP = /\(\?(?:[ims]+(?:-[ims]*)?|-[ims]+):/;

describe("regex syntax of the core", () => {
  it.each(sources)("%s has no inline modifier group", (file) => {
    expect(readFileSync(join(core, file), "utf8")).not.toMatch(MODIFIER_GROUP);
  });
});
