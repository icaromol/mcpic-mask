// Boxes are in image pixel coordinates: origin at the top-left of the original image.
export interface OcrBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrWord {
  text: string;
  // 0 to 100.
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
  // Lines joined by "\n", words by " ". Offsets in words and lines index this string.
  text: string;
  // The same word objects as in `lines`, in reading order.
  words: OcrWord[];
  lines: OcrLine[];
}

export interface OcrProgress {
  // `loading` covers the models and the runtime (first use only).
  phase: "loading" | "recognizing";
  // 0 to 1 within the phase.
  progress: number;
}
