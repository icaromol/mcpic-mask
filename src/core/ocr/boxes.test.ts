import { describe, expect, it } from "vitest";
import { boxesForRange, unionBoxes } from "./boxes";
import { normalizeBlocks } from "./normalize";

function word(text: string, x0: number, y0: number, x1: number, y1: number) {
  return { text, confidence: 90, bbox: { x0, y0, x1, y1 } };
}

const result = normalizeBlocks([
  {
    paragraphs: [
      {
        lines: [
          {
            words: [
              word("password=hunter2", 10, 10, 170, 30),
              word("ok", 180, 12, 200, 32),
            ],
          },
          { words: [word("jane@example.com", 10, 50, 170, 70)] },
          {
            words: [
              word("token", 10, 90, 60, 110),
              word("abc123", 70, 92, 130, 112),
            ],
          },
        ],
      },
    ],
  },
]);

describe("unionBoxes", () => {
  it("returns the smallest box that holds all of them", () => {
    expect(
      unionBoxes([
        { x: 10, y: 20, width: 30, height: 5 },
        { x: 0, y: 25, width: 20, height: 10 },
      ]),
    ).toEqual({ x: 0, y: 20, width: 40, height: 15 });
  });
});

describe("boxesForRange", () => {
  it("maps a match inside one word to that word's box", () => {
    const start = result.text.indexOf("hunter2");
    expect(boxesForRange(result, start, "hunter2".length)).toEqual([
      { x: 10, y: 10, width: 160, height: 20 },
    ]);
  });

  it("maps a whole-line match to one box per line", () => {
    const start = result.text.indexOf("jane@example.com");
    expect(boxesForRange(result, start, "jane@example.com".length)).toEqual([
      { x: 10, y: 50, width: 160, height: 20 },
    ]);
  });

  it("unions the words of a match that spans several words", () => {
    const start = result.text.indexOf("token abc123");
    expect(boxesForRange(result, start, "token abc123".length)).toEqual([
      { x: 10, y: 90, width: 120, height: 22 },
    ]);
  });

  it("returns one box per line when a match crosses a line break", () => {
    const start = result.text.indexOf("ok");
    const end = result.text.indexOf("@");
    expect(boxesForRange(result, start, end - start)).toEqual([
      { x: 180, y: 12, width: 20, height: 20 },
      { x: 10, y: 50, width: 160, height: 20 },
    ]);
  });

  it("includes a word the match only partly covers", () => {
    const start = result.text.indexOf("abc");
    expect(boxesForRange(result, start, 3)).toEqual([
      { x: 70, y: 92, width: 60, height: 20 },
    ]);
  });

  it("does not pull in the next word when the match ends on a space", () => {
    const start = result.text.indexOf("hunter2");
    expect(boxesForRange(result, start, "hunter2 ".length)).toEqual([
      { x: 10, y: 10, width: 160, height: 20 },
    ]);
  });

  it("returns nothing for an empty or out-of-range match", () => {
    expect(boxesForRange(result, 3, 0)).toEqual([]);
    expect(boxesForRange(result, result.text.length + 5, 4)).toEqual([]);
  });
});
