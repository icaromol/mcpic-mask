import { describe, expect, it } from "vitest";
import {
  blurCover,
  hatchCover,
  labelCover,
  pixelateCover,
  replaceCover,
} from "../../ui/operations";
import {
  coverPixels,
  labelFontSize,
  MIN_LABEL_FONT_SIZE,
  type PixelBuffer,
  parseColor,
  replacementFontSize,
  type TextRenderer,
  textColorFor,
  textFontSize,
} from "./cover";
import type { Operation } from "./types";

function buffer(width: number, height: number, value: number): PixelBuffer {
  return {
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4).fill(value),
  };
}

function operation(region: Operation["region"], color: string): Operation {
  return { id: 1, region, cover: { type: "solid", color } };
}

function pixelAt(pixels: PixelBuffer, x: number, y: number): number[] {
  const index = (y * pixels.width + x) * 4;
  return Array.from(pixels.data.slice(index, index + 4));
}

describe("parseColor", () => {
  it("reads black, white and six-digit colours", () => {
    expect(parseColor("#000000")).toEqual([0, 0, 0]);
    expect(parseColor("#ffffff")).toEqual([255, 255, 255]);
    expect(parseColor("#1a2b3c")).toEqual([26, 43, 60]);
  });

  it("expands three-digit colours", () => {
    expect(parseColor("#f0a")).toEqual([255, 0, 170]);
  });
});

describe("coverPixels", () => {
  it("overwrites every pixel of the region with the cover colour", () => {
    const pixels = buffer(8, 6, 17);
    coverPixels(pixels, [
      operation({ x: 2, y: 1, width: 3, height: 2 }, "#ff0000"),
    ]);

    for (let y = 0; y < pixels.height; y += 1) {
      for (let x = 0; x < pixels.width; x += 1) {
        const inside = x >= 2 && x < 5 && y >= 1 && y < 3;
        expect(pixelAt(pixels, x, y)).toEqual(
          inside ? [255, 0, 0, 255] : [17, 17, 17, 17],
        );
      }
    }
  });

  it("writes an opaque black default with no trace of the original", () => {
    const pixels = buffer(4, 4, 200);
    coverPixels(pixels, [
      operation({ x: 0, y: 0, width: 4, height: 4 }, "#000000"),
    ]);

    for (let index = 0; index < pixels.data.length; index += 4) {
      expect(Array.from(pixels.data.slice(index, index + 4))).toEqual([
        0, 0, 0, 255,
      ]);
    }
  });

  it("clips a region that reaches past the image edges", () => {
    const pixels = buffer(3, 3, 9);
    coverPixels(pixels, [
      operation({ x: 2, y: 2, width: 10, height: 10 }, "#ffffff"),
    ]);

    expect(pixelAt(pixels, 2, 2)).toEqual([255, 255, 255, 255]);
    expect(pixelAt(pixels, 1, 1)).toEqual([9, 9, 9, 9]);
  });

  it("applies operations in order", () => {
    const pixels = buffer(2, 1, 0);
    coverPixels(pixels, [
      operation({ x: 0, y: 0, width: 2, height: 1 }, "#000000"),
      operation({ x: 1, y: 0, width: 1, height: 1 }, "#ffffff"),
    ]);

    expect(pixelAt(pixels, 0, 0)).toEqual([0, 0, 0, 255]);
    expect(pixelAt(pixels, 1, 0)).toEqual([255, 255, 255, 255]);
  });

  it("covers each region in its own colour, fully opaque", () => {
    const pixels = buffer(6, 2, 50);
    coverPixels(pixels, [
      { ...operation({ x: 0, y: 0, width: 2, height: 2 }, "#ffffff"), id: 1 },
      { ...operation({ x: 3, y: 0, width: 2, height: 2 }, "#12ab9f"), id: 2 },
    ]);

    for (let y = 0; y < 2; y += 1) {
      for (const x of [0, 1]) {
        expect(pixelAt(pixels, x, y)).toEqual([255, 255, 255, 255]);
      }
      for (const x of [3, 4]) {
        expect(pixelAt(pixels, x, y)).toEqual([18, 171, 159, 255]);
      }
      expect(pixelAt(pixels, 2, y)).toEqual([50, 50, 50, 50]);
      expect(pixelAt(pixels, 5, y)).toEqual([50, 50, 50, 50]);
    }
  });
});

describe("textColorFor", () => {
  it("picks white on dark bars and black on light bars", () => {
    expect(textColorFor("#000000")).toBe("#ffffff");
    expect(textColorFor("#2563eb")).toBe("#ffffff");
    expect(textColorFor("#ffffff")).toBe("#000000");
    expect(textColorFor("#ffd400")).toBe("#000000");
    expect(textColorFor("#12ab9f")).toBe("#000000");
  });
});

// Every glyph is a square of 0.6 em per character.
const measure: TextRenderer["measure"] = (text, size) =>
  text.length * size * 0.6;

describe("labelFontSize", () => {
  it("is limited by the height of a wide box", () => {
    expect(labelFontSize("AB", { width: 400, height: 40 }, measure)).toBe(
      Math.floor((40 - 8) / 1.15),
    );
  });

  it("is limited by the width of a narrow box", () => {
    const size = labelFontSize("REDACTED", { width: 100, height: 60 }, measure);
    expect(size).toBeLessThan(Math.floor((60 - 12) / 1.15));
    expect(measure("REDACTED", size)).toBeLessThanOrEqual(100 - 12);
  });

  it("is 0 for empty text and for boxes where it cannot be read", () => {
    expect(labelFontSize("", { width: 400, height: 40 }, measure)).toBe(0);
    expect(labelFontSize("REDACTED", { width: 30, height: 12 }, measure)).toBe(
      0,
    );
    expect(labelFontSize("A", { width: 400, height: 1 }, measure)).toBe(0);
    expect(MIN_LABEL_FONT_SIZE).toBeGreaterThan(0);
  });
});

describe("coverPixels with a label bar", () => {
  function recorder() {
    const calls: {
      text: string;
      size: number;
      width: number;
      height: number;
    }[] = [];
    const text: TextRenderer = {
      measure,
      mask(label, size, width, height) {
        calls.push({ text: label, size, width, height });
        const mask = new Uint8ClampedArray(width * height * 4);
        // Ink in the middle third of every row, half-covered on its first column.
        for (let y = 0; y < height; y += 1) {
          for (
            let x = Math.floor(width / 3);
            x < Math.ceil((2 * width) / 3);
            x += 1
          ) {
            mask[(y * width + x) * 4 + 3] =
              x === Math.floor(width / 3) ? 128 : 255;
          }
        }
        return { x: 0, y: 0, width, height, data: mask };
      },
    };
    return { calls, text };
  }

  function noisy(width: number, height: number): PixelBuffer {
    const pixels = buffer(width, height, 0);
    for (let index = 0; index < pixels.data.length; index += 1) {
      pixels.data[index] = (index * 37 + 11) % 251;
    }
    return pixels;
  }

  const box = { x: 4, y: 3, width: 60, height: 20 };

  it("leaves only the bar and the text colour inside the region", () => {
    const original = noisy(80, 30);
    const pixels = { ...original, data: original.data.slice() };
    const { text } = recorder();
    coverPixels(
      pixels,
      [{ id: 1, region: box, cover: labelCover("#000000", "REDACTED") }],
      text,
    );

    let ink = 0;
    for (let y = 0; y < pixels.height; y += 1) {
      for (let x = 0; x < pixels.width; x += 1) {
        const inside =
          x >= box.x &&
          x < box.x + box.width &&
          y >= box.y &&
          y < box.y + box.height;
        const [red, green, blue, alpha] = pixelAt(pixels, x, y);
        if (!inside) {
          expect([red, green, blue, alpha]).toEqual(pixelAt(original, x, y));
          continue;
        }
        expect(alpha).toBe(255);
        expect(red).toBe(green);
        expect(green).toBe(blue);
        if (red !== 0) ink += 1;
        expect([0, 128, 255]).toContain(red);
      }
    }
    expect(ink).toBeGreaterThan(0);
  });

  it("uses the contrasting text colour on a light bar", () => {
    const pixels = noisy(80, 30);
    const { text } = recorder();
    coverPixels(
      pixels,
      [{ id: 1, region: box, cover: labelCover("#ffffff", "REDACTED") }],
      text,
    );
    const values = new Set<number>();
    for (let y = box.y; y < box.y + box.height; y += 1) {
      for (let x = box.x; x < box.x + box.width; x += 1) {
        values.add(pixelAt(pixels, x, y)[0] ?? -1);
      }
    }
    expect([...values].sort((a, b) => a - b)).toEqual([0, 127, 255]);
  });

  it("asks for text no larger than the region, clipped to the image", () => {
    const pixels = noisy(40, 30);
    const { calls, text } = recorder();
    coverPixels(
      pixels,
      [
        {
          id: 1,
          region: { x: 20, y: 10, width: 100, height: 100 },
          cover: labelCover("#000000", "  KEY  "),
        },
      ],
      text,
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ text: "KEY", width: 20, height: 20 });
  });

  it("never writes outside the region when the text box spills past its edges", () => {
    const original = noisy(80, 50);
    const pixels = { ...original, data: original.data.slice() };
    const text: TextRenderer = {
      measure,
      mask() {
        const data = new Uint8ClampedArray(12 * 12 * 4).fill(255);
        return { x: -4, y: -4, width: 12, height: 12, data };
      },
    };
    coverPixels(
      pixels,
      [
        {
          id: 1,
          region: { x: 10, y: 6, width: 40, height: 20 },
          cover: labelCover("#000000", "KEY"),
        },
      ],
      text,
    );
    for (let y = 0; y < 50; y += 1) {
      for (let x = 0; x < 80; x += 1) {
        const inRegion = x >= 10 && x < 50 && y >= 6 && y < 26;
        const ink = x >= 10 && x < 18 && y >= 6 && y < 14;
        const expected = ink
          ? [255, 255, 255, 255]
          : inRegion
            ? [0, 0, 0, 255]
            : pixelAt(original, x, y);
        expect(pixelAt(pixels, x, y)).toEqual(expected);
      }
    }
  });

  it("draws a fully opaque bar without text when the box is too small", () => {
    const pixels = noisy(40, 30);
    const { calls, text } = recorder();
    coverPixels(
      pixels,
      [
        {
          id: 1,
          region: { x: 2, y: 2, width: 30, height: 6 },
          cover: labelCover("#336699", "REDACTED"),
        },
        {
          id: 2,
          region: { x: 2, y: 12, width: 30, height: 10 },
          cover: labelCover("#336699", "   "),
        },
      ],
      text,
    );
    expect(calls).toEqual([]);
    for (const [top, rows] of [
      [2, 6],
      [12, 10],
    ] as const) {
      for (let y = top; y < top + rows; y += 1) {
        for (let x = 2; x < 32; x += 1) {
          expect(pixelAt(pixels, x, y)).toEqual([51, 102, 153, 255]);
        }
      }
    }
  });
});

describe("coverPixels with a hatch", () => {
  function noisy(width: number, height: number): PixelBuffer {
    const pixels = buffer(width, height, 0);
    for (let index = 0; index < pixels.data.length; index += 1) {
      pixels.data[index] = (index * 37 + 11) % 251;
    }
    return pixels;
  }

  const box = { x: 5, y: 4, width: 50, height: 30 };

  function hatched(color: string, source = noisy(80, 50)) {
    const pixels = { ...source, data: source.data.slice() };
    coverPixels(pixels, [{ id: 1, region: box, cover: hatchCover(color) }]);
    return { source, pixels };
  }

  it("leaves only the two pattern colours in the region and the rest untouched", () => {
    const { source, pixels } = hatched("#2563eb");
    const seen = new Set<string>();
    for (let y = 0; y < pixels.height; y += 1) {
      for (let x = 0; x < pixels.width; x += 1) {
        const inside =
          x >= box.x &&
          x < box.x + box.width &&
          y >= box.y &&
          y < box.y + box.height;
        const value = pixelAt(pixels, x, y);
        if (!inside) {
          expect(value).toEqual(pixelAt(source, x, y));
          continue;
        }
        seen.add(value.join());
      }
    }
    expect([...seen].sort()).toEqual(["255,255,255,255", "37,99,235,255"]);
  });

  it("uses black and white on a black hatch", () => {
    const { pixels } = hatched("#000000");
    const seen = new Set<string>();
    for (let y = box.y; y < box.y + box.height; y += 1) {
      for (let x = box.x; x < box.x + box.width; x += 1) {
        seen.add(pixelAt(pixels, x, y).join());
      }
    }
    expect([...seen].sort()).toEqual(["0,0,0,255", "255,255,255,255"]);
  });

  it("draws diagonal stripes: constant along a diagonal, alternating across it", () => {
    const { pixels } = hatched("#000000");
    const at = (x: number, y: number) => pixelAt(pixels, x, y)[0];
    expect(at(box.x + 10, box.y + 10)).toBe(at(box.x + 11, box.y + 9));
    // x + y = 16 at the start, a stripe boundary.
    const across = [];
    for (let step = 0; step < 16; step += 1) {
      across.push(at(12 + step, box.y));
    }
    expect(across).toEqual([
      ...Array(4).fill(across[0]),
      ...Array(4).fill(across[4]),
      ...Array(4).fill(across[0]),
      ...Array(4).fill(across[4]),
    ]);
    expect(across[0]).not.toBe(across[4]);
  });

  it("is deterministic, so the preview and the export match", () => {
    const first = hatched("#12ab9f");
    const second = hatched("#12ab9f");
    expect(second.pixels.data).toEqual(first.pixels.data);
  });

  it("widens the stripes with the image and clips at its edges", () => {
    const wide = buffer(1000, 20, 99);
    coverPixels(wide, [
      {
        id: 1,
        region: { x: 990, y: 0, width: 100, height: 20 },
        cover: hatchCover("#000000"),
      },
    ]);
    const row = [];
    for (let x = 0; x < 1000; x += 1) row.push(pixelAt(wide, x, 0)[0]);
    expect(row.slice(0, 990).every((value) => value === 99)).toBe(true);
    expect(row.slice(990).every((value) => value === 0 || value === 255)).toBe(
      true,
    );
    // 1000 px wide: stripes of round(1000 / 200) = 5 px.
    expect(new Set(row.slice(990, 995)).size).toBe(1);
  });
});

describe("replacementFontSize", () => {
  it("follows the region height, a little larger than the label in the same bar", () => {
    const box = { width: 600, height: 40 };
    expect(replacementFontSize("hunter2", box, measure)).toBe(
      Math.floor((40 - 4) / 1.15),
    );
    expect(replacementFontSize("hunter2", box, measure)).toBeGreaterThan(
      labelFontSize("hunter2", box, measure),
    );
  });

  it("scales with the height of the text line it replaces", () => {
    const small = replacementFontSize(
      "hunter2",
      { width: 600, height: 20 },
      measure,
    );
    const large = replacementFontSize(
      "hunter2",
      { width: 600, height: 60 },
      measure,
    );
    expect(large).toBeGreaterThan(small * 2);
  });

  it("shrinks long text until it fits the width", () => {
    const box = { width: 120, height: 40 };
    const size = replacementFontSize("a very long replacement", box, measure);
    expect(size).toBeGreaterThan(0);
    expect(size).toBeLessThan(Math.floor((40 - 4) / 1.15));
    expect(measure("a very long replacement", size)).toBeLessThanOrEqual(
      120 - 4,
    );
  });

  it("is 0 for empty text, for a tiny box and for text that would be unreadable", () => {
    expect(replacementFontSize("", { width: 400, height: 40 }, measure)).toBe(
      0,
    );
    expect(
      replacementFontSize("hunter2", { width: 6, height: 6 }, measure),
    ).toBe(0);
    expect(
      replacementFontSize("hunter2", { width: 400, height: 1 }, measure),
    ).toBe(0);
    expect(
      replacementFontSize("x".repeat(64), { width: 60, height: 30 }, measure),
    ).toBe(0);
  });

  it("is picked by cover type and ignores surrounding blanks", () => {
    const box = { width: 600, height: 40 };
    expect(
      textFontSize(replaceCover("#000000", "  hunter2 "), box, measure),
    ).toBe(replacementFontSize("hunter2", box, measure));
    expect(textFontSize(labelCover("#000000", " hunter2"), box, measure)).toBe(
      labelFontSize("hunter2", box, measure),
    );
  });
});

describe("coverPixels with replacement text", () => {
  const box = { x: 4, y: 3, width: 60, height: 20 };

  function noisy(width: number, height: number): PixelBuffer {
    const pixels = buffer(width, height, 0);
    for (let index = 0; index < pixels.data.length; index += 1) {
      pixels.data[index] = (index * 37 + 11) % 251;
    }
    return pixels;
  }

  function recorder() {
    const calls: {
      text: string;
      size: number;
      width: number;
      height: number;
    }[] = [];
    const text: TextRenderer = {
      measure,
      mask(shown, size, width, height) {
        calls.push({ text: shown, size, width, height });
        const data = new Uint8ClampedArray(width * height * 4);
        // Ink in the middle third of every row.
        for (let y = 0; y < height; y += 1) {
          for (
            let x = Math.floor(width / 3);
            x < Math.ceil((2 * width) / 3);
            x += 1
          ) {
            data[(y * width + x) * 4 + 3] = 255;
          }
        }
        return { x: 0, y: 0, width, height, data };
      },
    };
    return { calls, text };
  }

  it("leaves only the cover colour and the text colour, none of a noisy original", () => {
    const original = noisy(80, 30);
    const pixels = { ...original, data: original.data.slice() };
    const { text } = recorder();
    coverPixels(
      pixels,
      [{ id: 1, region: box, cover: replaceCover("#2563eb", "hunter2") }],
      text,
    );

    const seen = new Set<string>();
    for (let y = 0; y < pixels.height; y += 1) {
      for (let x = 0; x < pixels.width; x += 1) {
        const inside =
          x >= box.x &&
          x < box.x + box.width &&
          y >= box.y &&
          y < box.y + box.height;
        const value = pixelAt(pixels, x, y);
        if (inside) seen.add(value.join());
        else expect(value).toEqual(pixelAt(original, x, y));
      }
    }
    expect([...seen].sort()).toEqual(["255,255,255,255", "37,99,235,255"]);
  });

  it("writes the text in black on a light cover", () => {
    const pixels = noisy(80, 30);
    const { text } = recorder();
    coverPixels(
      pixels,
      [{ id: 1, region: box, cover: replaceCover("#ffffff", "hunter2") }],
      text,
    );
    const seen = new Set<string>();
    for (let y = box.y; y < box.y + box.height; y += 1) {
      for (let x = box.x; x < box.x + box.width; x += 1) {
        seen.add(pixelAt(pixels, x, y).join());
      }
    }
    expect([...seen].sort()).toEqual(["0,0,0,255", "255,255,255,255"]);
  });

  it("asks for the trimmed text at the size taken from the region", () => {
    const pixels = noisy(80, 30);
    const { calls, text } = recorder();
    coverPixels(
      pixels,
      [{ id: 1, region: box, cover: replaceCover("#000000", "  ••••••  ") }],
      text,
    );
    expect(calls).toEqual([
      {
        text: "••••••",
        size: replacementFontSize("••••••", box, measure),
        width: 60,
        height: 20,
      },
    ]);
  });

  it("draws a fully opaque box without text when the region is tiny or the text empty", () => {
    const pixels = noisy(40, 30);
    const { calls, text } = recorder();
    coverPixels(
      pixels,
      [
        {
          id: 1,
          region: { x: 2, y: 2, width: 10, height: 6 },
          cover: replaceCover("#336699", "hunter2"),
        },
        {
          id: 2,
          region: { x: 2, y: 12, width: 30, height: 10 },
          cover: replaceCover("#336699", "   "),
        },
        {
          id: 3,
          region: { x: 20, y: 2, width: 15, height: 8 },
          cover: replaceCover("#336699", "x".repeat(64)),
        },
      ],
      text,
    );
    expect(calls).toEqual([]);
    for (const [left, top, columns, rows] of [
      [2, 2, 10, 6],
      [2, 12, 30, 10],
      [20, 2, 15, 8],
    ] as const) {
      for (let y = top; y < top + rows; y += 1) {
        for (let x = left; x < left + columns; x += 1) {
          expect(pixelAt(pixels, x, y)).toEqual([51, 102, 153, 255]);
        }
      }
    }
  });

  it("is deterministic, so the preview and the export match", () => {
    const original = noisy(80, 30);
    const render = () => {
      const pixels = { ...original, data: original.data.slice() };
      coverPixels(
        pixels,
        [{ id: 1, region: box, cover: replaceCover("#000000", "hunter2") }],
        recorder().text,
      );
      return pixels;
    };
    expect(render().data).toEqual(render().data);
  });
});

describe("coverPixels with pixelate and blur", () => {
  function noise(width: number, height: number): PixelBuffer {
    const pixels = buffer(width, height, 0);
    for (let i = 0; i < pixels.data.length; i += 1) {
      pixels.data[i] = (i * 2654435761) >>> 24;
    }
    return pixels;
  }

  const region = { x: 4, y: 3, width: 16, height: 10 };

  it("pixelates the region by its strength and leaves the rest as it was", () => {
    const original = noise(30, 20);
    const pixels = noise(30, 20);
    coverPixels(pixels, [{ id: 1, region, cover: pixelateCover(50) }]);
    // 50% of the shorter side (10) is a block of 5, anchored at the region's corner.
    expect(pixelAt(pixels, 4, 3)).toEqual(pixelAt(pixels, 8, 7));
    expect(pixelAt(pixels, 4, 3)).not.toEqual(pixelAt(pixels, 9, 3));
    expect(pixelAt(pixels, 4, 3)).not.toEqual(pixelAt(original, 4, 3));
    for (let y = 0; y < 20; y += 1) {
      for (let x = 0; x < 30; x += 1) {
        const inside = x >= 4 && x < 20 && y >= 3 && y < 13;
        if (!inside)
          expect(pixelAt(pixels, x, y)).toEqual(pixelAt(original, x, y));
      }
    }
  });

  it("blurs the region and leaves the rest as it was", () => {
    const original = noise(30, 20);
    const pixels = noise(30, 20);
    coverPixels(pixels, [{ id: 1, region, cover: blurCover(40) }]);
    expect(pixelAt(pixels, 10, 8)).not.toEqual(pixelAt(original, 10, 8));
    expect(pixelAt(pixels, 3, 8)).toEqual(pixelAt(original, 3, 8));
    expect(pixelAt(pixels, 20, 8)).toEqual(pixelAt(original, 20, 8));
    expect(pixelAt(pixels, 10, 13)).toEqual(pixelAt(original, 10, 13));
  });

  it("gives the same pixels every time, which is what keeps the preview and the export equal", () => {
    for (const cover of [pixelateCover(35), blurCover(35)]) {
      const first = coverPixels(noise(30, 20), [{ id: 1, region, cover }]);
      const second = coverPixels(noise(30, 20), [{ id: 1, region, cover }]);
      expect(first.data).toEqual(second.data);
    }
  });

  it("clips a region that sticks out of the image", () => {
    const pixels = noise(10, 10);
    const original = noise(10, 10);
    coverPixels(pixels, [
      {
        id: 1,
        region: { x: 6, y: 6, width: 20, height: 20 },
        cover: blurCover(40),
      },
      {
        id: 2,
        region: { x: -5, y: -5, width: 8, height: 8 },
        cover: pixelateCover(40),
      },
    ]);
    expect(pixelAt(pixels, 0, 9)).toEqual(pixelAt(original, 0, 9));
    expect(pixelAt(pixels, 9, 9)).not.toEqual(pixelAt(original, 9, 9));
  });

  it("works on what the earlier covers left, in order", () => {
    const pixels = buffer(30, 20, 40);
    coverPixels(pixels, [
      operation(region, "#ff0000"),
      { id: 2, region, cover: blurCover(40) },
    ]);
    expect(pixelAt(pixels, 10, 8)).toEqual([255, 0, 0, 255]);
  });
});

describe("coverPixels without a text renderer", () => {
  it("refuses a text cover instead of dropping the text", () => {
    expect(() =>
      coverPixels(buffer(200, 40, 0), [
        {
          id: 1,
          region: { x: 0, y: 0, width: 200, height: 40 },
          cover: labelCover("#000000", "hidden"),
        },
      ]),
    ).toThrow("text renderer");
  });
});
