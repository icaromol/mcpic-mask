import { defineConfig } from "vitest/config";
import { ocrAssets, ortWasmFromBytes } from "./ocr-assets.ts";
import { pageHeaders } from "./security-headers.ts";

export default defineConfig({
  plugins: [ocrAssets()],
  resolve: {
    // The wasm-only build of onnxruntime-web: no WebGPU, and its loader code is inside the
    // bundle, so only the wasm file has to be served.
    alias: [{ find: /^onnxruntime-web$/, replacement: "onnxruntime-web/wasm" }],
  },
  worker: {
    format: "es",
    plugins: () => [ortWasmFromBytes()],
    rolldownOptions: {
      output: {
        entryFileNames: "assets/ocr/[name]-[hash].js",
        chunkFileNames: "assets/ocr/[name]-[hash].js",
      },
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // Chunks that load on demand get their own folder, so the size budgets can tell them
        // from the first-load files without guessing at file names: the editor, the detection
        // code, the term matching, the URL fetch, the non-default locales and the OCR code.
        chunkFileNames: (chunk) => {
          // The regex engine is large, so it loads only for users who type a term.
          if (
            chunk.facadeModuleId?.endsWith("/src/core/detect/terms.ts") ||
            chunk.moduleIds.some((id) => id.includes("/re2js/"))
          ) {
            return "assets/terms/[name]-[hash].js";
          }
          if (
            chunk.moduleIds.some((id) =>
              id.endsWith("/src/browser/recognize.ts"),
            )
          ) {
            return "assets/ocr/[name]-[hash].js";
          }
          const entry = chunk.facadeModuleId ?? "";
          // The categories module is shared by the editor and the detection code.
          if (
            entry.endsWith("/src/react/editor.tsx") ||
            chunk.moduleIds.every((id) =>
              id.endsWith("/src/core/detect/categories.ts"),
            )
          ) {
            return "assets/editor/[name]-[hash].js";
          }
          if (entry.endsWith("/src/react/url-form.tsx")) {
            return "assets/url/[name]-[hash].js";
          }
          if (entry.endsWith("/src/browser/find-secrets.ts")) {
            return "assets/detect/[name]-[hash].js";
          }
          if (entry.includes("/src/i18n/messages/")) {
            return "assets/locales/[name]-[hash].js";
          }
          return "assets/[name]-[hash].js";
        },
      },
    },
  },
  // Playwright runs against `vite preview`, so e2e tests run under the real CSP.
  preview: { headers: { ...pageHeaders } },
  test: {
    include: [
      "src/**/*.test.ts",
      "*.test.ts",
      "docker/*.test.ts",
      "corpus/*.test.ts",
    ],
  },
});
