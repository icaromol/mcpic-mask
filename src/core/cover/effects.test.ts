import { describe, expect, it } from "vitest";
import type { PixelBuffer } from "./cover";
import {
  blur,
  blurRadius,
  DEFAULT_STRENGTH,
  effectSize,
  MAX_STRENGTH,
  MIN_STRENGTH,
  pixelate,
} from "./effects";

// A fixed pseudo-random image, so a failure reproduces.
function noise(width: number, height: number, seed = 1): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  let state = seed;
  for (let i = 0; i < data.length; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[i] = state >>> 24;
  }
  return { width, height, data };
}

function copy(pixels: PixelBuffer): PixelBuffer {
  return { ...pixels, data: pixels.data.slice() };
}

function at(pixels: PixelBuffer, x: number, y: number): number[] {
  const index = (y * pixels.width + x) * 4;
  return Array.from(pixels.data.slice(index, index + 4));
}

function inside(
  region: { x: number; y: number; width: number; height: number },
  x: number,
  y: number,
): boolean {
  return (
    x >= region.x &&
    x < region.x + region.width &&
    y >= region.y &&
    y < region.y + region.height
  );
}

function expectOutsideUntouched(
  before: PixelBuffer,
  after: PixelBuffer,
  region: { x: number; y: number; width: number; height: number },
) {
  for (let y = 0; y < before.height; y += 1) {
    for (let x = 0; x < before.width; x += 1) {
      if (!inside(region, x, y))
        expect(at(after, x, y)).toEqual(at(before, x, y));
    }
  }
}

describe("effectSize", () => {
  it("is a share of the region's shorter side", () => {
    expect(effectSize(50, { x: 0, y: 0, width: 300, height: 40 })).toBe(20);
    expect(effectSize(50, { x: 0, y: 0, width: 40, height: 300 })).toBe(20);
  });

  it("makes the default clearly visible on a line of text and never exceeds the region", () => {
    const line = { x: 0, y: 0, width: 300, height: 20 };
    expect(effectSize(DEFAULT_STRENGTH, line)).toBe(8);
    expect(effectSize(MAX_STRENGTH, line)).toBe(20);
  });

  it("keeps the strength within its bounds and the size at 2 or more", () => {
    const region = { x: 0, y: 0, width: 100, height: 100 };
    expect(effectSize(0, region)).toBe(effectSize(MIN_STRENGTH, region));
    expect(effectSize(-3, region)).toBe(effectSize(MIN_STRENGTH, region));
    expect(effectSize(1000, region)).toBe(100);
    expect(effectSize(MIN_STRENGTH, { x: 0, y: 0, width: 3, height: 3 })).toBe(
      2,
    );
  });

  it("reaches half the size when blurring, at least 1", () => {
    expect(blurRadius(8)).toBe(4);
    expect(blurRadius(2)).toBe(1);
    expect(blurRadius(3)).toBe(2);
  });
});

describe("pixelate", () => {
  const region = { x: 3, y: 2, width: 11, height: 7 };

  it("turns every block into the mean of its own pixels and leaves the rest alone", () => {
    const original = noise(20, 14);
    const pixels = copy(original);
    pixelate(pixels, region, 4);

    for (let top = region.y; top < region.y + region.height; top += 4) {
      for (let left = region.x; left < region.x + region.width; left += 4) {
        const bottom = Math.min(top + 4, region.y + region.height);
        const right = Math.min(left + 4, region.x + region.width);
        const sums = [0, 0, 0, 0];
        for (let y = top; y < bottom; y += 1) {
          for (let x = left; x < right; x += 1) {
            at(original, x, y).forEach((value, c) => {
              sums[c] = (sums[c] ?? 0) + value;
            });
          }
        }
        const count = (bottom - top) * (right - left);
        const mean = sums.map((sum) => Math.round(sum / count));
        for (let y = top; y < bottom; y += 1) {
          for (let x = left; x < right; x += 1) {
            expect(at(pixels, x, y)).toEqual(mean);
          }
        }
      }
    }
    expectOutsideUntouched(original, pixels, region);
  });

  it("changes a block with detail and keeps a flat block as it was", () => {
    const flat = {
      width: 8,
      height: 8,
      data: new Uint8ClampedArray(8 * 8 * 4).fill(90),
    };
    const flatBefore = copy(flat);
    pixelate(flat, { x: 0, y: 0, width: 8, height: 8 }, 4);
    expect(flat.data).toEqual(flatBefore.data);

    const detailed = noise(8, 8);
    const detailedBefore = copy(detailed);
    pixelate(detailed, { x: 0, y: 0, width: 8, height: 8 }, 4);
    expect(detailed.data).not.toEqual(detailedBefore.data);
  });

  it("makes one block of a region smaller than the block", () => {
    const original = noise(10, 10);
    const pixels = copy(original);
    const small = { x: 2, y: 2, width: 3, height: 2 };
    pixelate(pixels, small, 50);
    const first = at(pixels, 2, 2);
    for (let y = 2; y < 4; y += 1) {
      for (let x = 2; x < 5; x += 1) expect(at(pixels, x, y)).toEqual(first);
    }
    expectOutsideUntouched(original, pixels, small);
  });

  it("leaves a 1x1 region as it was", () => {
    const original = noise(5, 5);
    const pixels = copy(original);
    pixelate(pixels, { x: 2, y: 3, width: 1, height: 1 }, 8);
    expect(pixels.data).toEqual(original.data);
  });

  it("is the same every time", () => {
    const a = noise(30, 20);
    const b = copy(a);
    pixelate(a, region, 5);
    pixelate(b, region, 5);
    expect(a.data).toEqual(b.data);
  });
});

describe("blur", () => {
  const region = { x: 4, y: 3, width: 12, height: 9 };

  it("changes the pixels of the region and nothing outside it", () => {
    const original = noise(24, 16);
    const pixels = copy(original);
    blur(pixels, region, 2);
    let changed = 0;
    for (let y = region.y; y < region.y + region.height; y += 1) {
      for (let x = region.x; x < region.x + region.width; x += 1) {
        if (at(pixels, x, y).join() !== at(original, x, y).join()) changed += 1;
      }
    }
    expect(changed).toBeGreaterThan(region.width * region.height * 0.9);
    expectOutsideUntouched(original, pixels, region);
  });

  it("smooths: the spread of the values drops", () => {
    const spread = (pixels: PixelBuffer) => {
      const values: number[] = [];
      for (let y = region.y; y < region.y + region.height; y += 1) {
        for (let x = region.x; x < region.x + region.width; x += 1) {
          values.push(at(pixels, x, y)[0] ?? 0);
        }
      }
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      return values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length;
    };
    const original = noise(24, 16);
    const pixels = copy(original);
    blur(pixels, region, 2);
    expect(spread(pixels)).toBeLessThan(spread(original) / 4);
  });

  it("uses only the region's own pixels: a bright surround does not bleed in", () => {
    const pixels = {
      width: 20,
      height: 12,
      data: new Uint8ClampedArray(20 * 12 * 4).fill(255),
    };
    for (let y = region.y; y < region.y + region.height; y += 1) {
      for (let x = region.x; x < region.x + region.width; x += 1) {
        pixels.data.set([10, 20, 30, 255], (y * pixels.width + x) * 4);
      }
    }
    blur(pixels, region, 5);
    for (let y = region.y; y < region.y + region.height; y += 1) {
      for (let x = region.x; x < region.x + region.width; x += 1) {
        expect(at(pixels, x, y)).toEqual([10, 20, 30, 255]);
      }
    }
  });

  it("is symmetric: a mirrored image blurs to a mirrored result", () => {
    const width = 15;
    const height = 11;
    const base = noise(width, height, 7);
    const mirrored = copy(base);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        mirrored.data.set(
          at(base, width - 1 - x, height - 1 - y),
          (y * width + x) * 4,
        );
      }
    }
    const all = { x: 0, y: 0, width, height };
    blur(base, all, 3);
    blur(mirrored, all, 3);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        expect(at(mirrored, x, y)).toEqual(
          at(base, width - 1 - x, height - 1 - y),
        );
      }
    }
  });

  it("spreads a single bright pixel evenly around it", () => {
    const pixels = {
      width: 21,
      height: 21,
      data: new Uint8ClampedArray(21 * 21 * 4),
    };
    pixels.data.set([255, 255, 255, 255], (10 * 21 + 10) * 4);
    const all = { x: 0, y: 0, width: 21, height: 21 };
    blur(pixels, all, 2);
    expect(at(pixels, 10, 10)[0]).toBeGreaterThan(0);
    expect(at(pixels, 10, 10)[0]).toBeGreaterThanOrEqual(
      at(pixels, 8, 10)[0] ?? 0,
    );
    for (let d = 1; d <= 5; d += 1) {
      expect(at(pixels, 10 + d, 10)).toEqual(at(pixels, 10 - d, 10));
      expect(at(pixels, 10, 10 + d)).toEqual(at(pixels, 10, 10 - d));
    }
  });

  it("handles regions smaller than the kernel, down to 1x1 and one-pixel lines", () => {
    const flat = (width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4).fill(77),
    });
    for (const [width, height] of [
      [1, 1],
      [1, 6],
      [6, 1],
      [3, 2],
    ] as const) {
      const pixels = flat(width, height);
      blur(pixels, { x: 0, y: 0, width, height }, 25);
      expect(Array.from(new Set(pixels.data))).toEqual([77]);
    }

    const single = noise(4, 4);
    const before = copy(single);
    blur(single, { x: 1, y: 2, width: 1, height: 1 }, 9);
    expect(single.data).toEqual(before.data);

    const tiny = noise(8, 8);
    const tinyBefore = copy(tiny);
    const small = { x: 2, y: 2, width: 3, height: 2 };
    blur(tiny, small, 20);
    expectOutsideUntouched(tinyBefore, tiny, small);
    expect(tiny.data).not.toEqual(tinyBefore.data);
  });

  it("handles a region that fills the image, edges clamped", () => {
    const pixels = noise(9, 9);
    const before = copy(pixels);
    blur(pixels, { x: 0, y: 0, width: 9, height: 9 }, 3);
    expect(pixels.data).not.toEqual(before.data);
    expect(pixels.data.length).toBe(before.data.length);
  });

  it("is the same every time", () => {
    const a = noise(30, 20);
    const b = copy(a);
    blur(a, region, 3);
    blur(b, region, 3);
    expect(a.data).toEqual(b.data);
  });
});

// A brute-force reference: three box passes per axis (rows, then columns), each output the
// mean of the 2r+1 samples around it with the first and last pixel repeated past the ends,
// rounded half up. Written as a plain double loop so it shares no code or trick with blur().
function referenceBlur(
  pixels: PixelBuffer,
  region: { x: number; y: number; width: number; height: number },
  radius: number,
): PixelBuffer {
  const out = copy(pixels);
  const size = 2 * radius + 1;
  const pass = (
    length: number,
    index: (line: number, i: number, channel: number) => number,
    lines: number,
  ) => {
    for (let line = 0; line < lines; line += 1) {
      for (let channel = 0; channel < 4; channel += 1) {
        const before: number[] = [];
        for (let i = 0; i < length; i += 1) {
          before.push(out.data[index(line, i, channel)] ?? 0);
        }
        for (let i = 0; i < length; i += 1) {
          let sum = 0;
          for (let k = -radius; k <= radius; k += 1) {
            sum += before[Math.min(Math.max(i + k, 0), length - 1)] ?? 0;
          }
          out.data[index(line, i, channel)] = Math.floor(
            (2 * sum + size) / (2 * size),
          );
        }
      }
    }
  };
  const row = (line: number, i: number, channel: number) =>
    ((region.y + line) * pixels.width + region.x + i) * 4 + channel;
  const column = (line: number, i: number, channel: number) =>
    ((region.y + i) * pixels.width + region.x + line) * 4 + channel;
  for (let n = 0; n < 3; n += 1) pass(region.width, row, region.height);
  for (let n = 0; n < 3; n += 1) pass(region.height, column, region.width);
  return out;
}

describe("blur against a brute-force reference", () => {
  const shapes: [string, number, number, number][] = [
    ["12x9", 12, 9, 2],
    ["1x6", 1, 6, 3],
    ["7x1", 7, 1, 9],
    ["5x5", 5, 5, 1],
    ["20x13", 20, 13, 7],
    ["3x2", 3, 2, 25],
  ];
  for (const [name, width, height, radius] of shapes) {
    it(`matches byte for byte on ${name} with radius ${radius}`, () => {
      const original = noise(width, height, width * 31 + height);
      const pixels = copy(original);
      const region = { x: 0, y: 0, width, height };
      blur(pixels, region, radius);
      expect(Array.from(pixels.data)).toEqual(
        Array.from(referenceBlur(original, region, radius).data),
      );
    });
  }

  it("matches byte for byte on a region inside a larger buffer, leaving the rest alone", () => {
    const original = noise(30, 22, 7);
    const region = { x: 5, y: 4, width: 17, height: 11 };
    for (const radius of [1, 3, 8]) {
      const pixels = copy(original);
      blur(pixels, region, radius);
      expect(Array.from(pixels.data)).toEqual(
        Array.from(referenceBlur(original, region, radius).data),
      );
      expectOutsideUntouched(original, pixels, region);
    }
  });
});

describe("cost", () => {
  it("handles a 4000x3000 region in time linear in its pixels, whatever the strength", () => {
    const pixels = noise(4000, 3000);
    const region = { x: 0, y: 0, width: 4000, height: 3000 };
    const started = performance.now();
    blur(pixels, region, 200);
    pixelate(pixels, region, 40);
    blur(pixels, region, 2);
    pixelate(pixels, region, 2);
    // A quadratic kernel would take minutes; this only guards against that.
    expect(performance.now() - started).toBeLessThan(15_000);
  }, 30_000);
});
