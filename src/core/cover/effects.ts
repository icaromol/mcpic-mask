import type { PixelBuffer } from "./cover";
import type { Region } from "./types";

export const MIN_STRENGTH = 5;
export const MAX_STRENGTH = 100;
export const DEFAULT_STRENGTH = 40;

// Pixelate block size and blur reach in pixels. Strength is a share of the region's shorter
// side, so the same setting looks the same on a text line and on a large box, and a block
// never exceeds the region.
export function effectSize(strength: number, region: Region): number {
  const share = Math.min(Math.max(strength, MIN_STRENGTH), MAX_STRENGTH) / 100;
  return Math.max(2, Math.round(share * Math.min(region.width, region.height)));
}

export function blurRadius(size: number): number {
  return Math.max(1, Math.round(size / 2));
}

// Every block of a grid anchored at the region's corner becomes the mean of its own pixels.
export function pixelate(
  pixels: PixelBuffer,
  region: Region,
  block: number,
): void {
  const { data, width } = pixels;
  const right = region.x + region.width;
  const bottom = region.y + region.height;
  for (let top = region.y; top < bottom; top += block) {
    const blockBottom = Math.min(top + block, bottom);
    for (let left = region.x; left < right; left += block) {
      const blockRight = Math.min(left + block, right);
      let s0 = 0;
      let s1 = 0;
      let s2 = 0;
      let s3 = 0;
      for (let y = top; y < blockBottom; y += 1) {
        for (let x = left; x < blockRight; x += 1) {
          const index = (y * width + x) * 4;
          s0 += data[index] ?? 0;
          s1 += data[index + 1] ?? 0;
          s2 += data[index + 2] ?? 0;
          s3 += data[index + 3] ?? 0;
        }
      }
      const count = (blockBottom - top) * (blockRight - left);
      const m0 = Math.round(s0 / count);
      const m1 = Math.round(s1 / count);
      const m2 = Math.round(s2 / count);
      const m3 = Math.round(s3 / count);
      for (let y = top; y < blockBottom; y += 1) {
        for (let x = left; x < blockRight; x += 1) {
          const index = (y * width + x) * 4;
          data[index] = m0;
          data[index + 1] = m1;
          data[index + 2] = m2;
          data[index + 3] = m3;
        }
      }
    }
  }
}

// One box blur along a line of pixels, in place: a running sum over 2 * radius + 1 samples,
// with the first and last pixel repeated past the ends so nothing outside the line is read.
function boxLine(
  data: Uint8ClampedArray,
  start: number,
  step: number,
  length: number,
  radius: number,
  line: Uint8ClampedArray,
): void {
  for (let i = 0; i < length; i += 1) {
    const from = start + i * step;
    line[i * 4] = data[from] ?? 0;
    line[i * 4 + 1] = data[from + 1] ?? 0;
    line[i * 4 + 2] = data[from + 2] ?? 0;
    line[i * 4 + 3] = data[from + 3] ?? 0;
  }
  const size = 2 * radius + 1;
  const half = size >> 1;
  const last = length - 1;
  let s0 = (radius + 1) * (line[0] ?? 0);
  let s1 = (radius + 1) * (line[1] ?? 0);
  let s2 = (radius + 1) * (line[2] ?? 0);
  let s3 = (radius + 1) * (line[3] ?? 0);
  for (let k = 1; k <= radius; k += 1) {
    const at = Math.min(k, last) * 4;
    s0 += line[at] ?? 0;
    s1 += line[at + 1] ?? 0;
    s2 += line[at + 2] ?? 0;
    s3 += line[at + 3] ?? 0;
  }
  for (let i = 0; i < length; i += 1) {
    const to = start + i * step;
    data[to] = ((s0 + half) / size) | 0;
    data[to + 1] = ((s1 + half) / size) | 0;
    data[to + 2] = ((s2 + half) / size) | 0;
    data[to + 3] = ((s3 + half) / size) | 0;
    const add = Math.min(i + radius + 1, last) * 4;
    const drop = Math.max(i - radius, 0) * 4;
    s0 += (line[add] ?? 0) - (line[drop] ?? 0);
    s1 += (line[add + 1] ?? 0) - (line[drop + 1] ?? 0);
    s2 += (line[add + 2] ?? 0) - (line[drop + 2] ?? 0);
    s3 += (line[add + 3] ?? 0) - (line[drop + 3] ?? 0);
  }
}

const PASSES = 3;

// Three box blurs per axis approximate a gaussian with sigma close to the radius, in time
// linear in the pixel count whatever the radius. Only the region's own pixels are read.
export function blur(
  pixels: PixelBuffer,
  region: Region,
  radius: number,
): void {
  const { data, width } = pixels;
  const line = new Uint8ClampedArray(Math.max(region.width, region.height) * 4);
  for (let y = region.y; y < region.y + region.height; y += 1) {
    const start = (y * width + region.x) * 4;
    for (let pass = 0; pass < PASSES; pass += 1) {
      boxLine(data, start, 4, region.width, radius, line);
    }
  }
  // Column by column, so neighbouring columns share the cache lines the last one loaded.
  for (let x = region.x; x < region.x + region.width; x += 1) {
    const start = (region.y * width + x) * 4;
    for (let pass = 0; pass < PASSES; pass += 1) {
      boxLine(data, start, width * 4, region.height, radius, line);
    }
  }
}
