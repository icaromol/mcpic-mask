import { defineConfig } from "vite";
import { ocrAssets, ortWasmFromBytes } from "./ocr-assets.ts";
import pkg from "./package.json" with { type: "json" };

// The editor as a library: dist-core/react/. React and the package's own dependencies stay
// external, so the host's bundler supplies them. The OCR worker is a file of its own, found
// through new URL(..., import.meta.url); the models and the wasm runtime are not part of it.
const external = [...Object.keys(pkg.dependencies), "react", "react-dom"];

export default defineConfig({
  base: "./",
  publicDir: false,
  plugins: [ocrAssets({ copy: false })],
  resolve: {
    alias: [{ find: /^onnxruntime-web$/, replacement: "onnxruntime-web/wasm" }],
  },
  worker: {
    format: "es",
    plugins: () => [ortWasmFromBytes()],
  },
  build: {
    outDir: "dist-core/react",
    emptyOutDir: true,
    lib: {
      entry: "src/react/mask-editor.tsx",
      formats: ["es"],
      fileName: "mask-editor",
      cssFileName: "style",
    },
    rolldownOptions: {
      external: (id) =>
        external.some((name) => id === name || id.startsWith(`${name}/`)),
    },
  },
});
