import type { OcrBox, OcrResult } from "./types";

export function unionBoxes(boxes: readonly OcrBox[]): OcrBox {
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const box of boxes) {
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

// Boxes of the words that a text range touches, one box per line. A word that the range
// only partly covers is included whole: covering a little too much is the safe side.
export function boxesForRange(
  result: Pick<OcrResult, "lines">,
  offset: number,
  length: number,
): OcrBox[] {
  const end = offset + length;
  const boxes: OcrBox[] = [];
  if (length <= 0) return boxes;
  for (const line of result.lines) {
    const touched = line.words.filter(
      (word) => word.offset < end && word.offset + word.text.length > offset,
    );
    if (touched.length > 0) {
      boxes.push(unionBoxes(touched.map((word) => word.bbox)));
    }
  }
  return boxes;
}
