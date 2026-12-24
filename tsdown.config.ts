import { toolBuild } from "@mcpic/config/tsdown";
import { defineConfig } from "tsdown";

// The engine as a package. The output is dist-core/ because dist/ holds the app.
export default defineConfig({
  ...toolBuild,
  entry: [
    "src/core/find-secrets.ts",
    "src/core/detect/categories.ts",
    "src/core/detect/find.ts",
    "src/core/ocr/engine.ts",
    "src/core/cover/cover.ts",
    "src/core/cover/types.ts",
  ],
  root: "src/core",
  outDir: "dist-core",
  tsconfig: "tsconfig.core.json",
});
