import { type FindOptions, type Found, findInResult } from "./detect/find";
import type { OcrAssets } from "./ocr/engine";

export interface FindSecretsOptions extends FindOptions {
  assets: OcrAssets;
}

// The headless pipeline: image file bytes (PNG, JPEG) and pixel size in, boxes to cover out.
export async function findSecrets(
  image: Uint8Array,
  bounds: { width: number; height: number },
  { assets, languages, enabled, terms, signal, onProgress }: FindSecretsOptions,
): Promise<Found[]> {
  const { recognizeImage } = await import("./ocr/engine");
  const result = await recognizeImage(
    image,
    languages,
    assets,
    signal,
    onProgress,
  );
  return findInResult(result, bounds, enabled, terms);
}
