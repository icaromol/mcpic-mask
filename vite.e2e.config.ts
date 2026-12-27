import { mergeConfig } from "vite";
import base from "./vite.config.ts";

// Second pass of `pnpm build:e2e`: adds the OCR and React editor harness pages next to the untouched production
// build in dist-e2e, so the app that the e2e specs run against is the one `pnpm build` makes.
export default mergeConfig(base, {
  build: {
    outDir: "dist-e2e",
    emptyOutDir: false,
    copyPublicDir: false,
    rolldownOptions: {
      input: ["src/testing/ocr-harness.html", "src/testing/react-harness.html"],
    },
  },
});
