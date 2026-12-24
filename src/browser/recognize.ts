import { ocrBase } from "virtual:ocr-assets";
import type { OcrLanguage, OcrProgress, OcrResult } from "../core/ocr/types";

export interface OcrOptions {
  // Order matters: the first language is the primary one. Defaults to English and Portuguese.
  languages?: OcrLanguage[];
  signal?: AbortSignal;
  onProgress?: (progress: OcrProgress) => void;
}

export type OcrSource =
  ImageBitmap | ImageData | HTMLCanvasElement | OffscreenCanvas;

const ASSETS = {
  workerPath: `${ocrBase}/worker.min.js`,
  corePath: ocrBase,
  langPath: ocrBase,
};

const DEFAULT_LANGUAGES = ["eng", "por"] as const;

async function toPng(source: OcrSource): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(source.width, source.height);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not available");
  if (source instanceof ImageData) {
    context.putImageData(source, 0, 0);
  } else {
    context.drawImage(source, 0, 0);
  }
  const png = await canvas.convertToBlob({ type: "image/png" });
  return new Uint8Array(await png.arrayBuffer());
}

// Runs OCR in a Web Worker. Everything heavy (Tesseract.js, the worker, the wasm core and
// the language data) loads on the first call, from the app's own origin. Word and line boxes
// are in image pixel coordinates.
export async function recognize(
  source: OcrSource,
  options: OcrOptions = {},
): Promise<OcrResult> {
  const { languages = [...DEFAULT_LANGUAGES], signal, onProgress } = options;
  if (languages.length === 0) {
    throw new RangeError("recognize needs at least one language");
  }
  signal?.throwIfAborted();
  const [image, engine] = await Promise.all([
    toPng(source),
    import("../core/ocr/engine"),
  ]);
  return engine.recognizeImage(image, languages, ASSETS, signal, onProgress);
}
