import { unionBoxes } from "./boxes";
import type { OcrBox, OcrLine, OcrResult, OcrWord } from "./types";

// The parts of PaddleOCR's result that we read: rows of items in reading order.
export interface RawItem {
  text: string;
  box: OcrBox;
  // 0 to 1.
  confidence: number;
}

export interface RawResult {
  lines: RawItem[][];
}

// PaddleOCR boxes whole runs of text, not words, so each word gets the slice of its item's box
// that its characters take up.
function wordsOf(item: RawItem): { text: string; box: OcrBox }[] {
  const text = item.text.trim();
  const { box } = item;
  return [...text.matchAll(/\S+/g)].map((match) => ({
    text: match[0],
    box: {
      x: box.x + (box.width * match.index) / text.length,
      y: box.y,
      width: (box.width * match[0].length) / text.length,
      height: box.height,
    },
  }));
}

// Builds our own text from the words so that every offset is exact.
export function normalizeResult(result: RawResult): OcrResult {
  const lines: OcrLine[] = [];
  const allWords: OcrWord[] = [];
  let text = "";
  for (const row of result.lines) {
    const lineOffset = text === "" ? 0 : text.length + 1;
    const words: OcrWord[] = [];
    let lineText = "";
    for (const item of row) {
      for (const word of wordsOf(item)) {
        words.push({
          text: word.text,
          confidence: item.confidence * 100,
          bbox: word.box,
          offset: lineOffset + lineText.length + (lineText === "" ? 0 : 1),
        });
        lineText += (lineText === "" ? "" : " ") + word.text;
      }
    }
    if (words.length === 0) continue;
    text += (text === "" ? "" : "\n") + lineText;
    lines.push({
      text: lineText,
      offset: lineOffset,
      bbox: unionBoxes(words.map((word) => word.bbox)),
      words,
    });
    allWords.push(...words);
  }
  return { text, words: allWords, lines };
}
