import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(
  new URL("./scripts/check-react-export.mjs", import.meta.url),
);

// Runs the check on a made-up build, in a folder whose name has a space.
function check(css: string) {
  const root = mkdtempSync(join(tmpdir(), "react export "));
  for (const folder of ["scripts", "dist-core/react"]) {
    mkdirSync(join(root, folder), { recursive: true });
  }
  copyFileSync(script, join(root, "scripts/check.mjs"));
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      exports: {
        "./react": "./dist-core/react/mask-editor.js",
        "./react/style.css": "./dist-core/react/style.css",
      },
    }),
  );
  writeFileSync(join(root, "dist-core/react/mask-editor.js"), "");
  writeFileSync(join(root, "dist-core/react/style.css"), css);
  return spawnSync(process.execPath, [join(root, "scripts/check.mjs")], {
    encoding: "utf8",
  });
}

describe("check-react-export", () => {
  it("accepts selectors that pick the editor or something inside it", () => {
    const result = check(
      [
        ".mask-editor",
        ":where(.mask-editor) button",
        ".dark .mask-editor > a",
        ".mask-editor.wide:not(.x) li + li",
        ":is(.mask-editor):hover",
        ":where(.mask-editor.wide) button",
        ":is(.mask-editor:hover) a",
        ":is(.mask-editor.wide, .mask-editor:not(.x, .y)) a",
        ':where(.mask-editor[data-state="a, b"]) a',
        ":is(:where(.mask-editor.wide):focus) a",
      ]
        .join(",")
        .concat("{color:red}"),
    );
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it.each([
    ".mask-editor + button",
    ".mask-editor ~ .x a",
    "body:not(.mask-editor)",
    ".mask-editor-like",
    'a[title=".mask-editor"]',
    "body:has(.mask-editor)",
    ":is(.mask-editor, body) button",
    ":is(.mask-editor, [hidden]) button",
    ":where(.mask-editor-like) a",
    ":is(body:not(.mask-editor)) a",
    ":is(body:has(.mask-editor)) a",
    ':where(a[title=".mask-editor"]) b',
    "body:not(:is(.mask-editor.wide)) a",
  ])("rejects %s", (selector) => {
    const result = check(`${selector}{color:red}`);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`"${selector}" is not inside .mask-editor`);
  });
});
