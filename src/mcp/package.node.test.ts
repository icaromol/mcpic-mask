import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import pkg from "../../package.json" with { type: "json" };

// What goes to the npm registry. `prepare` already built dist-core on install.
const root = fileURLToPath(new URL("../..", import.meta.url));

describe("npm package", () => {
  it("is public and builds itself when packed", () => {
    expect(pkg).not.toHaveProperty("private");
    expect(pkg.publishConfig).toEqual({ access: "public" });
    expect(pkg.scripts.prepack).toBe("tsdown");
    expect(JSON.stringify(pkg.dependencies)).not.toMatch(/git|github|file:/);
  });

  it("holds the built engine and its licences, nothing else", () => {
    const [packed] = JSON.parse(
      execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
        cwd: root,
        encoding: "utf8",
      }),
    );
    const files: string[] = packed.files.map(
      (file: { path: string }) => file.path,
    );

    expect(files.filter((file) => !file.startsWith("dist-core/"))).toEqual([
      "LICENSE",
      "README.md",
      "package.json",
    ]);
    expect(files).toEqual(
      expect.arrayContaining([
        "dist-core/mcp/tools.js",
        "dist-core/core/find-secrets.js",
        "dist-core/core/ocr/engine.js",
        "dist-core/ocr/models/PP-OCRv6_small_det.ort",
        "dist-core/ocr/models/PP-OCRv6_small_rec.ort",
        "dist-core/ocr/models/ppocrv6_dict.txt",
        "dist-core/ocr/models/NOTICE.txt",
        "dist-core/ocr/models/LICENSE-APACHE-2.0.txt",
      ]),
    );
    expect(
      files.filter((file) => /\.test\.|fixtures|corpus/.test(file)),
    ).toEqual([]);
  }, 30_000);
});
