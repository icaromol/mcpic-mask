import { coverPixels, type TextRenderer } from "../core/cover/cover";
import type { Operation } from "../core/cover/types";

const FONT_FAMILY = "system-ui, sans-serif";
// Anti-aliasing can spill a pixel or two past the measured text.
const INK_PAD = 2;

function font(size: number): string {
  return `bold ${size}px ${FONT_FAMILY}`;
}

let scratch: CanvasRenderingContext2D | undefined;

function scratchContext(): CanvasRenderingContext2D {
  if (!scratch) {
    const context = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("The 2D canvas is not available");
    scratch = context;
  }
  return scratch;
}

export const canvasText: TextRenderer = {
  measure(text, size) {
    const context = scratchContext();
    context.font = font(size);
    return context.measureText(text).width;
  },
  mask(text, size, width, height) {
    const context = scratchContext();
    context.font = font(size);
    const metrics = context.measureText(text);
    const ascent = Math.ceil(metrics.actualBoundingBoxAscent);
    const descent = Math.ceil(metrics.actualBoundingBoxDescent);
    const boxWidth = Math.ceil(metrics.width) + 2 * INK_PAD;
    const boxHeight = ascent + descent + 2 * INK_PAD;
    context.canvas.width = boxWidth;
    context.canvas.height = boxHeight;
    // Resizing the canvas resets its state.
    context.font = font(size);
    context.fillStyle = "#ffffff";
    context.textBaseline = "alphabetic";
    context.fillText(text, INK_PAD, INK_PAD + ascent);
    return {
      x: Math.round((width - metrics.width) / 2) - INK_PAD,
      y: Math.round((height - ascent - descent) / 2) - INK_PAD,
      width: boxWidth,
      height: boxHeight,
      data: context.getImageData(0, 0, boxWidth, boxHeight).data,
    };
  },
};

export function renderToCanvas(
  canvas: HTMLCanvasElement,
  bitmap: ImageBitmap,
  operations: Operation[],
): CanvasRenderingContext2D {
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The 2D canvas is not available");
  context.drawImage(bitmap, 0, 0);
  if (operations.length > 0) {
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    coverPixels(image, operations, canvasText);
    context.putImageData(image, 0, 0);
  }
  return context;
}
