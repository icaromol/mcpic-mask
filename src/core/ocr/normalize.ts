import { unionBoxes } from "./boxes";
import type { OcrLine, OcrResult, OcrWord } from "./types";

// The parts of Tesseract's block output that we read.
export interface RawWord {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

export interface RawBlock {
  paragraphs: { lines: { words: RawWord[] }[] }[];
}

// Builds our own text from the words so that every offset is exact, instead of trusting
// Tesseract's whitespace.
export function normalizeBlocks(blocks: RawBlock[]): OcrResult {
  const lines: OcrLine[] = [];
  const allWords: OcrWord[] = [];
  let text = "";
  for (const block of blocks) {
    for (const paragraph of block.paragraphs) {
      for (const line of paragraph.lines) {
        const kept = line.words.filter((word) => word.text.trim() !== "");
        if (kept.length === 0) continue;
        const lineOffset = text === "" ? 0 : text.length + 1;
        const words: OcrWord[] = [];
        let lineText = "";
        for (const raw of kept) {
          const wordText = raw.text.trim();
          words.push({
            text: wordText,
            confidence: raw.confidence,
            bbox: {
              x: raw.bbox.x0,
              y: raw.bbox.y0,
              width: raw.bbox.x1 - raw.bbox.x0,
              height: raw.bbox.y1 - raw.bbox.y0,
            },
            offset: lineOffset + lineText.length + (lineText === "" ? 0 : 1),
          });
          lineText += (lineText === "" ? "" : " ") + wordText;
        }
        text += (text === "" ? "" : "\n") + lineText;
        lines.push({
          text: lineText,
          offset: lineOffset,
          bbox: unionBoxes(words.map((word) => word.bbox)),
          words,
        });
        allWords.push(...words);
      }
    }
  }
  return { text, words: allWords, lines };
}
