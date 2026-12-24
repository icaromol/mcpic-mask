import { canvasTextRenderer } from "../core/cover/canvas-text";
import { coverPixels } from "../core/cover/cover";
import type { Operation } from "../core/cover/types";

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

export const canvasText = canvasTextRenderer(scratchContext);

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
