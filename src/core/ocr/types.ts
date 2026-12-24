// Boxes are in image pixel coordinates: origin at the top-left of the original image.
export interface OcrBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrWord {
  text: string;
  // 0 to 100, as reported by Tesseract.
  confidence: number;
  bbox: OcrBox;
  // Start of the word in OcrResult.text; it ends at offset + text.length.
  offset: number;
}

export interface OcrLine {
  text: string;
  // Start of the line in OcrResult.text; it ends at offset + text.length.
  offset: number;
  bbox: OcrBox;
  words: OcrWord[];
}

export interface OcrResult {
  // Lines joined by "\n", words by " ", except where the glyphs touch. Offsets in words and lines index this string.
  text: string;
  // The same word objects as in `lines`, in reading order.
  words: OcrWord[];
  lines: OcrLine[];
}

export type OcrLanguage = "eng" | "por";

export interface OcrProgress {
  // `loading` covers the worker, the wasm core and the language data (first use only).
  phase: "loading" | "recognizing";
  // 0 to 1 within the phase.
  progress: number;
}
