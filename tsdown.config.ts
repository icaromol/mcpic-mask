import { toolBuild } from "@mcpic/config/tsdown";
import { build as buildTypes, defineConfig } from "tsdown";
import { build as buildReact } from "vite";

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
  // The React editor goes to dist-core/react/ once the clean above is done: its code through
  // Vite, which handles the worker and the CSS, and its types through tsdown.
  onSuccess: async () => {
    await buildReact({
      configFile: "vite.config.react.ts",
      logLevel: "warn",
    });
    await buildTypes({
      ...toolBuild,
      config: false,
      entry: ["src/react/mask-editor.tsx"],
      root: "src",
      outDir: "dist-core",
      tsconfig: "tsconfig.app.json",
      clean: false,
      dts: { generator: "oxc", dtsOnly: true },
    });
  },
});
