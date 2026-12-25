import {
  type FindOptions,
  type Found,
  findInResult,
} from "../core/detect/find";

export async function findSecrets(
  bitmap: ImageBitmap,
  { enabled, terms, signal, onProgress }: FindOptions,
): Promise<Found[]> {
  // The OCR client, and with it the worker, loads only now.
  const { recognize } = await import("./recognize");
  const result = await recognize(bitmap, { signal, onProgress });
  return findInResult(result, bitmap, enabled, terms);
}
