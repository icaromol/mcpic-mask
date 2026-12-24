import type { TextRenderer } from "./cover";

// The part of a 2D context the text covers use. Browser and Node canvases both have it.
export interface TextContext {
  font: string;
  fillStyle: unknown;
  textBaseline: unknown;
  canvas: { width: number; height: number };
  measureText(text: string): {
    width: number;
    actualBoundingBoxAscent: number;
    actualBoundingBoxDescent: number;
  };
  fillText(text: string, x: number, y: number): void;
  getImageData(
    x: number,
    y: number,
    width: number,
    height: number,
  ): { data: Uint8ClampedArray };
}

const FONT_FAMILY = "system-ui, sans-serif";
// Anti-aliasing can spill a pixel or two past the measured text.
const INK_PAD = 2;

function font(size: number): string {
  return `bold ${size}px ${FONT_FAMILY}`;
}

// The context is a scratch one: drawing a mask resizes its canvas.
export function canvasTextRenderer(
  scratchContext: () => TextContext,
): TextRenderer {
  return {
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
}
