import { fileURLToPath } from "node:url";
import VueI18nPlugin from "@intlify/unplugin-vue-i18n/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";
import { ocrAssets } from "./ocr-assets.ts";
import { pageHeaders } from "./security-headers.ts";

export default defineConfig({
  plugins: [
    vue(),
    ocrAssets(),
    // Compiles the message files at build time, so the bundle ships vue-i18n's runtime
    // without its message compiler. Also sets the __VUE_I18N_*__ feature flags.
    VueI18nPlugin({
      include: [
        fileURLToPath(new URL("./src/i18n/messages/**", import.meta.url)),
      ],
      runtimeOnly: true,
      dropMessageCompiler: true,
      compositionOnly: true,
      fullInstall: false,
    }),
  ],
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
            chunk.moduleIds.some(
              (id) =>
                id.includes("tesseract.js") ||
                id.includes("/src/core/ocr/engine"),
            ) ||
            chunk.moduleIds.every((id) => id.includes("/src/core/ocr/"))
          ) {
            return "assets/ocr/[name]-[hash].js";
          }
          const entry = chunk.facadeModuleId ?? "";
          // The categories module is shared by the editor and the detection code.
          if (
            entry.endsWith("/src/ui/App.vue") ||
            chunk.moduleIds.every((id) =>
              id.endsWith("/src/core/detect/categories.ts"),
            )
          ) {
            return "assets/editor/[name]-[hash].js";
          }
          if (entry.endsWith("/src/ui/UrlForm.vue")) {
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
