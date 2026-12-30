// Checks what `pnpm build:core` made for `@mcpic/mask/react`: the files the package points to
// exist, the stylesheet styles nothing outside the editor, and no script has a root-relative
// /assets/ path baked in.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "dist-core/react");
const problems = [];

function targets(entry) {
  return typeof entry === "string" ? [entry] : Object.values(entry ?? {});
}

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
for (const key of ["./react", "./react/style.css"]) {
  const list = targets(pkg.exports?.[key]);
  if (list.length === 0) problems.push(`package.json has no exports["${key}"]`);
  for (const target of list) {
    if (!existsSync(join(root, target))) {
      problems.push(
        `exports["${key}"] points to ${target}, which does not exist`,
      );
    }
  }
}

function filesUnder(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

if (!existsSync(out)) {
  problems.push("dist-core/react does not exist");
} else {
  for (const file of filesUnder(out)) {
    if (
      file.endsWith(".js") &&
      readFileSync(file, "utf8").includes('"/assets/')
    ) {
      problems.push(`${file.slice(root.length)} has a "/assets/ path`);
    }
  }
}

// Splits at the commas that are not inside parentheses or brackets.
function selectorsOf(list) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i++) {
    const char = list[i];
    if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (char === "," && depth === 0) {
      parts.push(list.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(list.slice(start));
  return parts.map((part) => part.trim()).filter(Boolean);
}

// True when the selector picks .mask-editor or something inside it.
function insideEditor(selector) {
  // What is left in parentheses or brackets says nothing about where the element is,
  // except an :is() or :where() whose every alternative is a compound with .mask-editor.
  let flat = selector.replace(/\[[^\]]*\]/g, "[]");
  let before;
  do {
    before = flat;
    flat = flat.replace(
      /(:(?:is|where))?\(([^()]*)\)/g,
      (_, pseudo = "", args) =>
        pseudo &&
        args
          .split(",")
          .every((part) =>
            /^[^\s>+~]*\.mask-editor(?![\w-])[^\s>+~]*$/.test(part.trim()),
          )
          ? ".mask-editor"
          : pseudo,
    );
  } while (flat !== before);
  // Compounds at the even indexes, the combinator that follows each at the odd ones.
  const parts = flat.split(/\s*([>+~])\s*|\s+/);
  return parts.some(
    (part, i) =>
      i % 2 === 0 &&
      /\.mask-editor(?![\w-])/.test(part) &&
      parts[i + 1] !== "+" &&
      parts[i + 1] !== "~",
  );
}

// Index of the brace that closes the one opened at `open`.
function closing(css, open) {
  let depth = 0;
  let quote = "";
  for (let i = open; i < css.length; i++) {
    const char = css[i];
    if (quote) {
      if (char === "\\") i++;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return i;
  }
  return css.length;
}

const GROUPING = /^@(media|supports|layer|container)\b/;
const KEYFRAMES = /^@(-\w+-)?keyframes\b/;

function checkRules(css) {
  let position = 0;
  while (position < css.length) {
    const brace = css.indexOf("{", position);
    const semicolon = css.indexOf(";", position);
    if (brace === -1 && semicolon === -1) break;
    if (semicolon !== -1 && (brace === -1 || semicolon < brace)) {
      const statement = css.slice(position, semicolon).trim();
      if (/^@import\b/.test(statement)) problems.push("the CSS has an @import");
      position = semicolon + 1;
      continue;
    }
    const prelude = css.slice(position, brace).trim();
    const end = closing(css, brace);
    const body = css.slice(brace + 1, end);
    position = end + 1;
    if (KEYFRAMES.test(prelude)) continue;
    if (GROUPING.test(prelude)) {
      checkRules(body);
    } else if (prelude.startsWith("@")) {
      problems.push(`the CSS has an unexpected ${prelude.split(/\s/)[0]}`);
    } else {
      for (const selector of selectorsOf(prelude)) {
        if (!insideEditor(selector)) {
          problems.push(
            `the selector "${selector}" is not inside .mask-editor`,
          );
        }
      }
    }
  }
}

const stylesheet = join(out, "style.css");
if (existsSync(stylesheet)) {
  checkRules(readFileSync(stylesheet, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""));
}

if (problems.length > 0) {
  console.error(problems.map((problem) => `- ${problem}`).join("\n"));
  process.exit(1);
}
console.log("dist-core/react is self-contained");
