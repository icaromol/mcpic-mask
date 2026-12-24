import { toolBuild } from "@mcpic/config/tsdown";
import { defineConfig } from "tsdown";

// The engine and the MCP tools as a package. The output is dist-core/ because dist/ holds the app.
export default defineConfig({
  ...toolBuild,
  entry: [
    "src/core/find-secrets.ts",
    "src/core/detect/categories.ts",
    "src/core/detect/find.ts",
    "src/core/ocr/engine.ts",
    "src/core/cover/cover.ts",
    "src/core/cover/types.ts",
    "src/mcp/tools.ts",
  ],
  root: "src",
  outDir: "dist-core",
  tsconfig: "tsconfig.mcp.json",
  // Keeps the source layout, so the relative path to the language data is the same built and
  // unbuilt.
  unbundle: true,
  copy: [{ from: "src/ocr/models/*", to: "dist-core/ocr/models" }],
});
