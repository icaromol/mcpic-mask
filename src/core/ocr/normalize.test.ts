import { describe, expect, it } from "vitest";
import { normalizeResult, type RawItem } from "./normalize";

function item(
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  confidence = 0.87,
): RawItem {
  return { text, box: { x, y, width, height }, confidence };
}

describe("normalizeResult", () => {
  it("turns an item into a word with its box and a confidence from 0 to 100", () => {
    const { words } = normalizeResult({ lines: [[item("hi", 5, 6, 20, 10)]] });
    expect(words).toHaveLength(1);
    expect(words[0]).toMatchObject({
      text: "hi",
      bbox: { x: 5, y: 6, width: 20, height: 10 },
      offset: 0,
    });
    expect(words[0]?.confidence).toBeCloseTo(87);
  });

  it("joins the items of a row with a space and the rows with a newline", () => {
    const result = normalizeResult({
      lines: [
        [item("one", 0, 0, 30, 10), item("two", 40, 0, 30, 10)],
        [item("three", 0, 20, 50, 10)],
        [item("four", 0, 40, 40, 10)],
      ],
    });
    expect(result.text).toBe("one two\nthree\nfour");
    expect(result.lines.map((line) => line.offset)).toEqual([0, 8, 14]);
    expect(result.lines.map((line) => line.text)).toEqual([
      "one two",
      "three",
      "four",
    ]);
  });

  it("cuts an item into words and its box in proportion to the characters", () => {
    const { words } = normalizeResult({
      lines: [[item("ab cdef", 100, 8, 70, 14)]],
    });
    expect(words.map((word) => word.text)).toEqual(["ab", "cdef"]);
    expect(words[0]?.bbox).toEqual({ x: 100, y: 8, width: 20, height: 14 });
    expect(words[1]?.bbox).toEqual({ x: 130, y: 8, width: 40, height: 14 });
  });

  it("gives every word an offset that points at its text", () => {
    const result = normalizeResult({
      lines: [
        [item("a bb", 0, 0, 40, 10), item("ccc  d", 50, 0, 60, 10)],
        [item(" eee ", 0, 20, 50, 10)],
      ],
    });
    expect(result.text).toBe("a bb ccc d\neee");
    for (const w of result.words) {
      expect(result.text.slice(w.offset, w.offset + w.text.length)).toBe(
        w.text,
      );
    }
    for (const line of result.lines) {
      expect(
        result.text.slice(line.offset, line.offset + line.text.length),
      ).toBe(line.text);
    }
  });

  it("keeps the same word objects in words and in lines", () => {
    const result = normalizeResult({
      lines: [[item("a b", 0, 0, 30, 10)], [item("c", 0, 20, 10, 10)]],
    });
    expect(result.words).toEqual(result.lines.flatMap((line) => line.words));
    expect(result.words[0]).toBe(result.lines[0]?.words[0]);
  });

  it("drops blank items and rows", () => {
    const result = normalizeResult({
      lines: [
        [item(" ", 0, 0, 10, 10)],
        [item("  x ", 0, 20, 40, 10), item("", 50, 20, 10, 10)],
        [],
      ],
    });
    expect(result.text).toBe("x");
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]?.offset).toBe(0);
    expect(result.words).toHaveLength(1);
  });

  it("boxes a line as the union of its words", () => {
    const { lines } = normalizeResult({
      lines: [[item("a", 10, 12, 10, 18), item("b", 25, 10, 15, 18)]],
    });
    expect(lines[0]?.bbox).toEqual({ x: 10, y: 10, width: 30, height: 20 });
  });

  it("returns an empty result for an image with no text", () => {
    expect(normalizeResult({ lines: [] })).toEqual({
      text: "",
      words: [],
      lines: [],
    });
  });
});
