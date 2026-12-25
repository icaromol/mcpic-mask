import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { PERSONAL_CATEGORIES } from "../src/core/detect/categories";
import { foundInText } from "../src/core/detect/find";
import type { OcrResult } from "../src/core/ocr/types";
import { type ImageScore, scoreImage, type Truth } from "./score.ts";

// The harness page exists only in `vite build` + `build:e2e` (see playwright.config.ts).
export const HARNESS = "/src/testing/ocr-harness.html";

export interface Run {
  images: ImageScore[];
  // The text OCR read, per image id, for finding out why a secret was missed.
  text: Record<string, string>;
}

// Runs the shipped OCR in the harness page, then the real detection over its text, and scores
// every image. The first image is read once before timing starts, so the times leave out the
// worker, wasm and model loading.
export async function runCorpus(
  page: Page,
  dir: string,
  truths: readonly Truth[],
): Promise<Run> {
  const images: ImageScore[] = [];
  const text: Record<string, string> = {};
  let warmed = false;
  for (const truth of truths) {
    const base64 = readFileSync(`${dir}${truth.image}`).toString("base64");
    const read = (): Promise<OcrResult> =>
      page.evaluate(
        (data) =>
          (
            window as unknown as { runOcr: (b: string) => Promise<OcrResult> }
          ).runOcr(data),
        base64,
      );
    if (!warmed) {
      await read();
      warmed = true;
    }
    const started = performance.now();
    const result = await read();
    const found = foundInText(
      result,
      { width: truth.width, height: truth.height },
      ["secrets", ...PERSONAL_CATEGORIES],
    );
    const ms = performance.now() - started;
    text[truth.id] = result.text;
    images.push(scoreImage(truth, result.text, found, ms));
  }
  return { images, text };
}
