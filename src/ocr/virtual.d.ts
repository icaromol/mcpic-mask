declare module "virtual:ocr-assets" {
  // Same-origin directory that holds the OCR models, dictionary and wasm.
  export const ocrBase: string;
  // The files the worker downloads, with their size in bytes.
  export const ocrFiles: Record<string, number>;
}
