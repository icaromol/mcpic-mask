import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { PERSONAL_CATEGORIES } from "../src/core/detect/categories";
import { foundInText } from "../src/core/detect/find";
import type { OcrLanguage, OcrResult } from "../src/core/ocr/types";
import { type ImageScore, scoreImage, type Truth } from "./score.ts";

// The harness page exists only in `vite build` + `build:e2e` (see playwright.config.ts).
export const HARNESS = "/src/testing/ocr-harness.html";

export type Mode = "matched" | "both";

const LANGUAGES: Record<Mode, (language: Truth["language"]) => OcrLanguage[]> =
  {
    // What a user does: pick the language of the screenshot.
    matched: (language) => [language === "en" ? "eng" : "por"],
    both: () => ["eng", "por"],
  };

export interface Run {
  images: ImageScore[];
  // The text OCR read, per image id, for finding out why a secret was missed.
  text: Record<string, string>;
}

// Runs the shipped OCR in the harness page, then the real detection over its text, and scores
// every image. The first image of each language set is read once before timing starts, so the
// times leave out the worker, wasm and model loading.
export async function runCorpus(
  page: Page,
  dir: string,
  truths: readonly Truth[],
  mode: Mode,
): Promise<Run> {
  const ordered = [...truths].sort((a, b) =>
    a.language === b.language ? 0 : a.language === "en" ? -1 : 1,
  );
  const images: ImageScore[] = [];
  const text: Record<string, string> = {};
  const warmed = new Set<string>();
  for (const truth of ordered) {
    const languages = LANGUAGES[mode](truth.language);
    const base64 = readFileSync(`${dir}${truth.image}`).toString("base64");
    const read = (): Promise<OcrResult> =>
      page.evaluate(
        ([data, langs]) =>
          (
            window as unknown as {
              runOcr: (b: string, l: string[]) => Promise<OcrResult>;
            }
          ).runOcr(data as string, langs as string[]),
        [base64, languages] as const,
      );
    if (!warmed.has(languages.join())) {
      await read();
      warmed.add(languages.join());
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
