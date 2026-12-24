import { describe, expect, it } from "vitest";
import { normalizeBlocks } from "./normalize";

function word(text: string, x0: number, y0: number, x1: number, y1: number) {
  return { text, confidence: 87, bbox: { x0, y0, x1, y1 } };
}

describe("normalizeBlocks", () => {
  it("converts corner boxes to x, y, width and height", () => {
    const { words } = normalizeBlocks([
      { paragraphs: [{ lines: [{ words: [word("hi", 5, 6, 25, 16)] }] }] },
    ]);
    expect(words).toEqual([
      {
        text: "hi",
        confidence: 87,
        bbox: { x: 5, y: 6, width: 20, height: 10 },
        offset: 0,
      },
    ]);
  });

  it("joins words with spaces and lines with newlines, across blocks and paragraphs", () => {
    const result = normalizeBlocks([
      {
        paragraphs: [
          {
            lines: [
              { words: [word("one", 0, 0, 3, 3), word("two", 4, 0, 7, 3)] },
            ],
          },
          { lines: [{ words: [word("three", 0, 5, 5, 8)] }] },
        ],
      },
      { paragraphs: [{ lines: [{ words: [word("four", 0, 9, 4, 12)] }] }] },
    ]);
    expect(result.text).toBe("one two\nthree\nfour");
    expect(result.lines.map((line) => line.offset)).toEqual([0, 8, 14]);
  });

  it("gives every word an offset that points at its text", () => {
    const result = normalizeBlocks([
      {
        paragraphs: [
          {
            lines: [
              { words: [word("a", 0, 0, 1, 1), word("bb", 2, 0, 4, 1)] },
              { words: [word("ccc", 0, 2, 3, 3)] },
            ],
          },
        ],
      },
    ]);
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

  it("drops blank words and lines, and trims word text", () => {
    const result = normalizeBlocks([
      {
        paragraphs: [
          {
            lines: [
              { words: [word(" ", 0, 0, 1, 1)] },
              { words: [word("  x ", 0, 2, 4, 3), word("", 5, 2, 6, 3)] },
            ],
          },
        ],
      },
    ]);
    expect(result.text).toBe("x");
    expect(result.lines).toHaveLength(1);
    expect(result.words).toHaveLength(1);
  });

  it("boxes a line as the union of its words", () => {
    const { lines } = normalizeBlocks([
      {
        paragraphs: [
          {
            lines: [
              {
                words: [word("a", 10, 12, 20, 30), word("b", 25, 10, 40, 28)],
              },
            ],
          },
        ],
      },
    ]);
    expect(lines[0]?.bbox).toEqual({ x: 10, y: 10, width: 30, height: 20 });
  });

  it("returns an empty result for an image with no text", () => {
    expect(normalizeBlocks([])).toEqual({ text: "", words: [], lines: [] });
  });
});

describe("normalizeBlocks gluing", () => {
  // Ten pixels per character; a real space leaves about ten more.
  const read = (...words: [string, number][]) => {
    let x = 0;
    const raw = words.map(([text, gap]) => {
      const x0 = x + gap;
      x = x0 + text.length * 10;
      return word(text, x0, 0, x, 16);
    });
    return normalizeBlocks([{ paragraphs: [{ lines: [{ words: raw }] }] }]);
  };

  it("joins words split inside an address, a URL or a connection string", () => {
    expect(read(["2001:db8:2f13:", 0], [":bbe", 6]).text).toBe(
      "2001:db8:2f13::bbe",
    );
    expect(read(["example.", 0], ["com", 6]).text).toBe("example.com");
    expect(read(["mongodb:", 0], ["//app", 6]).text).toBe("mongodb://app");
    expect(read(["db8", 0], [".", 5], ["example", 5]).text).toBe("db8.example");
  });

  it("keeps the offsets of the words it joined", () => {
    const result = read(["a", 0], ["b:", 20], [":c", 5]);
    expect(result.text).toBe("a b::c");
    expect(result.words.map((w) => w.offset)).toEqual([0, 2, 4]);
  });

  it("keeps a space that is as wide as a character", () => {
    expect(read(["host:", 0], [":x", 10]).text).toBe("host: :x");
    expect(read(["example.", 0], ["com", 10]).text).toBe("example. com");
  });

  it("keeps the space in plain text and key/value pairs", () => {
    expect(read(["senha:", 0], ["Vermelho", 6]).text).toBe("senha: Vermelho");
    expect(read(["done.", 0], ["Next", 6]).text).toBe("done. Next");
    expect(read(["GET", 0], ["/api", 6]).text).toBe("GET /api");
  });

  it("does not join words that overlap, as when the order is scrambled", () => {
    expect(read(["a.", 0], ["b", -30]).text).toBe("a. b");
  });
});
