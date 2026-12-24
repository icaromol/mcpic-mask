import type { OcrLanguage, OcrResult } from "../core/ocr/types";

// Test-only page, built by `vite build --mode e2e` and absent from the production build.
// It lets Playwright run the real OCR worker under the real CSP without any UI for it.
declare global {
  interface Window {
    runOcr: (
      pngBase64: string,
      languages?: OcrLanguage[],
    ) => Promise<OcrResult>;
    // Aborts as soon as the first progress event of `phase` arrives and returns the name of
    // the error the call rejected with, so the abort lands inside that phase every time.
    runOcrAborted: (
      pngBase64: string,
      phase: "loading" | "recognizing",
    ) => Promise<string>;
  }
}

async function decode(pngBase64: string): Promise<ImageBitmap> {
  const bytes = Uint8Array.from(atob(pngBase64), (c) => c.charCodeAt(0));
  // The type is only a hint: the decoder sniffs PNG and JPEG alike.
  return createImageBitmap(new Blob([bytes], { type: "image/png" }));
}

window.runOcr = async (pngBase64, languages) => {
  const { recognize } = await import("../browser/recognize");
  return recognize(await decode(pngBase64), { languages });
};

window.runOcrAborted = async (pngBase64, phase) => {
  const { recognize } = await import("../browser/recognize");
  const controller = new AbortController();
  try {
    await recognize(await decode(pngBase64), {
      signal: controller.signal,
      onProgress: (progress) => {
        if (progress.phase === phase) controller.abort();
      },
    });
    return "resolved";
  } catch (error) {
    return error instanceof Error ? error.name : String(error);
  }
};
