import type { OcrResult } from "../core/ocr/types";

// Test-only page, built by `pnpm build:e2e` and absent from the production build. It lets
// Playwright run the real OCR worker over many images under the real CSP without any UI.
declare global {
  interface Window {
    runOcr: (pngBase64: string) => Promise<OcrResult>;
  }
}

window.runOcr = async (pngBase64) => {
  const { recognize } = await import("../browser/recognize");
  const bytes = Uint8Array.from(atob(pngBase64), (c) => c.charCodeAt(0));
  // The type is only a hint: the decoder sniffs PNG and JPEG alike.
  const bitmap = await createImageBitmap(
    new Blob([bytes], { type: "image/png" }),
  );
  return recognize(bitmap);
};
