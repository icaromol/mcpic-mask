import { statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ocrAssets } from "./ocr-assets";

// The plugin hooks are plain functions here: none of them uses the build context.
type Hooks = {
  configResolved(config: { command: string; base: string }): void;
  resolveId(id: string): string | undefined;
  load(id: string): string | undefined;
  generateBundle(): void;
};

const plugin = ocrAssets() as unknown as Hooks;

function virtualModule(hooks: Hooks = plugin): {
  ocrBase: string;
  ocrFiles: Record<string, number>;
} {
  const id = hooks.resolveId("virtual:ocr-assets");
  const source = hooks.load(id ?? "") ?? "";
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

  it("copies the files to a hashed folder in a build", () => {
    const copying = ocrAssets() as unknown as Hooks;
    copying.configResolved({ command: "build", base: "/" });
    expect(virtualModule(copying).ocrBase).toMatch(/^\/assets\/ocr\/\w{10}$/);
  });

  it("copies nothing and looks in /ocr when the host serves the files", () => {
    const hosted = ocrAssets({ copy: false }) as unknown as Hooks;
    hosted.configResolved({ command: "build", base: "./" });
    expect(virtualModule(hosted).ocrBase).toBe("/ocr");
    expect(() => hosted.generateBundle()).not.toThrow();
  });
});
