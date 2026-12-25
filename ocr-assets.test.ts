import { statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ocrAssets } from "./ocr-assets";

// The plugin hooks are plain functions here: none of them uses the build context.
const plugin = ocrAssets() as unknown as {
  resolveId(id: string): string | undefined;
  load(id: string): string | undefined;
};

function virtualModule(): {
  ocrBase: string;
  ocrFiles: Record<string, number>;
} {
  const id = plugin.resolveId("virtual:ocr-assets");
  const source = plugin.load(id ?? "") ?? "";
  const exports = [...source.matchAll(/export const (\w+) = (.*);/g)];
  return Object.fromEntries(
    exports.map(([, name, value]) => [name, JSON.parse(value ?? "null")]),
  ) as ReturnType<typeof virtualModule>;
}

describe("the OCR assets module", () => {
  it("serves from the app's own directory in dev", () => {
    expect(virtualModule().ocrBase).toBe("/ocr");
  });

  it("lists the files the worker downloads, each with its size on disk", () => {
    const { ocrFiles } = virtualModule();
    expect(Object.keys(ocrFiles).sort()).toEqual([
      "PP-OCRv6_small_det.ort",
      "PP-OCRv6_small_rec.ort",
      "ort-wasm-simd-threaded.wasm",
      "ppocrv6_dict.txt",
    ]);
    for (const size of Object.values(ocrFiles)) expect(size).toBeGreaterThan(0);
    const models = new URL("./src/ocr/models/", import.meta.url);
    expect(ocrFiles["PP-OCRv6_small_rec.ort"]).toBe(
      statSync(new URL("PP-OCRv6_small_rec.ort", models)).size,
    );
  });
});
