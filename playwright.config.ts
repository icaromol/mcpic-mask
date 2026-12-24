import { toolE2e } from "@mcpic/config/playwright";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  ...toolE2e,
  testMatch: "**/*.spec.ts",
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  webServer: {
    ...toolE2e.webServer,
    // The e2e build is the production build plus the OCR harness page (see vite.config.ts).
    command: "pnpm build:e2e && pnpm preview:e2e",
  },
});
