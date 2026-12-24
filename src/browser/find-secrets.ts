import {
  type FindOptions,
  type Found,
  findInResult,
} from "../core/detect/find";
import { recognize } from "./recognize";

export async function findSecrets(
  bitmap: ImageBitmap,
  { languages, enabled, terms, signal, onProgress }: FindOptions,
): Promise<Found[]> {
  const result = await recognize(bitmap, { languages, signal, onProgress });
  return findInResult(result, bitmap, enabled, terms);
}
