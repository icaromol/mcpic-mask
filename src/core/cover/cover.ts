import { blur, blurRadius, effectSize, pixelate } from "./effects";
import type { LabelCover, Operation, Region, ReplaceCover } from "./types";

export interface PixelBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export type Rgb = [number, number, number];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function parseColor(color: string): Rgb {
  const match = HEX.exec(color);
  if (!match) throw new Error(`Unsupported cover colour: ${color}`);
  const hex = match[1] ?? "";
  if (hex.length === 3) {
    const red = hex.slice(0, 1);
    const green = hex.slice(1, 2);
    const blue = hex.slice(2, 3);
    return [
      Number.parseInt(red + red, 16),
      Number.parseInt(green + green, 16),
      Number.parseInt(blue + blue, 16),
    ];
  }
  return [
    Number.parseInt(hex.slice(0, 2), 16),
    Number.parseInt(hex.slice(2, 4), 16),
    Number.parseInt(hex.slice(4, 6), 16),
  ];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function clipped(region: Region, width: number, height: number): Region {
  const x = clamp(Math.round(region.x), 0, width);
  const y = clamp(Math.round(region.y), 0, height);
  return {
    x,
    y,
    width: clamp(Math.round(region.width), 0, width - x),
    height: clamp(Math.round(region.height), 0, height - y),
  };
}

// RGBA of the box around the text, placed relative to the region; the alpha is the coverage.
export interface TextMask extends Region {
  data: Uint8ClampedArray;
}

export interface TextRenderer {
  measure(text: string, size: number): number;
  // Text centred in a width x height region, rasterised only inside its own bounding box.
  mask(text: string, size: number, width: number, height: number): TextMask;
}

const LINE_HEIGHT = 1.15;
const REFERENCE_SIZE = 100;

// Below this a text cannot be read, so the box is drawn without it.
export const MIN_LABEL_FONT_SIZE = 8;

// Margin around the text, as a share of the region height: a label sits in a bar with room to
// spare, a replacement fills the line the original text was on.
const LABEL_MARGIN = 0.1;
const REPLACEMENT_MARGIN = 0.05;

// Black or white, whichever contrasts more with the bar (WCAG relative luminance).
export function textColorFor(color: string): string {
  const [red, green, blue] = parseColor(color).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return luminance > 0.179 ? "#000000" : "#ffffff";
}

// One line that fits the box with a margin; 0 when the text would be too small to read.
function fitFontSize(
  text: string,
  box: { width: number; height: number },
  measure: TextRenderer["measure"],
  marginShare: number,
): number {
  if (text === "") return 0;
  const margin = Math.round(box.height * marginShare);
  const width = box.width - 2 * margin;
  const height = box.height - 2 * margin;
  if (width <= 0 || height <= 0) return 0;
  const perPixel = measure(text, REFERENCE_SIZE) / REFERENCE_SIZE;
  const size = Math.floor(Math.min(height / LINE_HEIGHT, width / perPixel));
  return size >= MIN_LABEL_FONT_SIZE ? size : 0;
}

export function labelFontSize(
  text: string,
  box: { width: number; height: number },
  measure: TextRenderer["measure"],
): number {
  return fitFontSize(text, box, measure, LABEL_MARGIN);
}

export function replacementFontSize(
  text: string,
  box: { width: number; height: number },
  measure: TextRenderer["measure"],
): number {
  return fitFontSize(text, box, measure, REPLACEMENT_MARGIN);
}

// 0 when the trimmed text is empty or cannot be read in the region.
export function textFontSize(
  cover: LabelCover | ReplaceCover,
  box: { width: number; height: number },
  measure: TextRenderer["measure"],
): number {
  const sizeOf = cover.type === "label" ? labelFontSize : replacementFontSize;
  return sizeOf(cover.text.trim(), box, measure);
}

function textMask(
  cover: LabelCover | ReplaceCover,
  region: Region,
  text: TextRenderer | undefined,
): TextMask | undefined {
  // Failing beats exporting a cover without the text the user asked for.
  if (!text) throw new Error(`The ${cover.type} cover needs a text renderer`);
  const size = textFontSize(cover, region, text.measure);
  if (size === 0) return undefined;
  return text.mask(cover.text.trim(), size, region.width, region.height);
}

// Diagonal stripes in the cover colour and its contrast, never thinner than 4 px; the width grows
// with the image so the pattern looks the same on a large screenshot.
function stripeWidth(width: number, height: number): number {
  return Math.max(4, Math.round(Math.max(width, height) / 200));
}

function mix(bar: number, ink: number, coverage: number): number {
  return Math.round(bar + ((ink - bar) * coverage) / 255);
}

export function coverPixels(
  pixels: PixelBuffer,
  operations: Operation[],
  // Needed only by the label and replace covers: drawing text depends on the platform.
  text?: TextRenderer,
): PixelBuffer {
  const { data, width, height } = pixels;
  for (const operation of operations) {
    const { cover } = operation;
    const region = clipped(operation.region, width, height);
    if (cover.type === "pixelate" || cover.type === "blur") {
      const size = effectSize(cover.strength, region);
      if (cover.type === "pixelate") pixelate(pixels, region, size);
      else blur(pixels, region, blurRadius(size));
      continue;
    }
    const [red, green, blue] = parseColor(cover.color);
    const stripe = stripeWidth(width, height);
    const [otherRed, otherGreen, otherBlue] =
      cover.type === "hatch"
        ? parseColor(textColorFor(cover.color))
        : [red, green, blue];
    const right = region.x + region.width;
    const bottom = region.y + region.height;
    for (let y = region.y; y < bottom; y += 1) {
      for (let x = region.x; x < right; x += 1) {
        const index = (y * width + x) * 4;
        const other =
          cover.type === "hatch" && Math.floor((x + y) / stripe) % 2 === 1;
        data[index] = other ? otherRed : red;
        data[index + 1] = other ? otherGreen : green;
        data[index + 2] = other ? otherBlue : blue;
        data[index + 3] = 255;
      }
    }
    const mask =
      cover.type === "label" || cover.type === "replace"
        ? textMask(cover, region, text)
        : null;
    if (!mask) continue;
    const [inkRed, inkGreen, inkBlue] = parseColor(textColorFor(cover.color));
    const fromX = Math.max(0, mask.x);
    const fromY = Math.max(0, mask.y);
    const toX = Math.min(region.width, mask.x + mask.width);
    const toY = Math.min(region.height, mask.y + mask.height);
    for (let y = fromY; y < toY; y += 1) {
      for (let x = fromX; x < toX; x += 1) {
        const coverage =
          mask.data[((y - mask.y) * mask.width + (x - mask.x)) * 4 + 3] ?? 0;
        const index = ((region.y + y) * width + region.x + x) * 4;
        data[index] = mix(red, inkRed, coverage);
        data[index + 1] = mix(green, inkGreen, coverage);
        data[index + 2] = mix(blue, inkBlue, coverage);
      }
    }
  }
  return pixels;
}
