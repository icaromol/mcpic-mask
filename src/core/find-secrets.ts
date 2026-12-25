import { type FindOptions, type Found, findInResult } from "./detect/find";

// The headless pipeline: image file bytes (PNG, JPEG) and pixel size in, boxes to cover out.
export async function findSecrets(
  image: Uint8Array,
  bounds: { width: number; height: number },
  { enabled, terms, signal, onProgress }: FindOptions,
): Promise<Found[]> {
  const { recognizeImage } = await import("./ocr/engine");
  const result = await recognizeImage(image, signal, onProgress);
  return findInResult(result, bounds, enabled, terms);
}
