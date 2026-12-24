import { boxesForRange } from "../ocr/boxes";
import type { OcrBox, OcrLanguage, OcrProgress, OcrResult } from "../ocr/types";
import {
  type Category,
  PERSONAL_CATEGORIES,
  type Term,
  type Toggle,
} from "./categories";
import { contains, overlaps } from "./match";
import { detectPersonal } from "./personal";
import { detectSecrets } from "./secrets";
import type { TermMatch } from "./terms";

export interface Found {
  category: Category;
  box: OcrBox;
}

export interface FindOptions {
  languages: OcrLanguage[];
  enabled: readonly Toggle[];
  terms?: readonly Term[];
  signal?: AbortSignal;
  onProgress?: (progress: OcrProgress) => void;
}

interface Bounds {
  width: number;
  height: number;
}

// Tesseract's boxes hug the glyphs; a margin keeps ascenders and descenders under the cover.
function pad(box: OcrBox, bounds: Bounds): OcrBox {
  const margin = Math.max(2, Math.round(box.height * 0.15));
  const x = Math.max(0, Math.floor(box.x - margin));
  const y = Math.max(0, Math.floor(box.y - margin));
  const right = Math.min(bounds.width, Math.ceil(box.x + box.width + margin));
  const bottom = Math.min(
    bounds.height,
    Math.ceil(box.y + box.height + margin),
  );
  return { x, y, width: right - x, height: bottom - y };
}

interface Match {
  offset: number;
  length: number;
  category: Category;
}

// These fire on any long token or digit run, so a more specific match under them wins.
const GENERIC_RULES = new Set(["high-entropy", "card-number"]);

// Overlapping matches keep one: specific secret rules, then personal data, then the generic rules.
// What the user typed is dropped only when a match above already covers all of it, so a typed
// word never hides part of a secret's box.
export function detect(
  text: string,
  enabled: readonly Toggle[],
  typed: readonly TermMatch[] = [],
): Match[] {
  const secrets = enabled.includes("secrets") ? detectSecrets(text) : [];
  const personal = detectPersonal(
    text,
    PERSONAL_CATEGORIES.filter((category) => enabled.includes(category)),
  );
  const kept: Match[] = secrets.filter((m) => !GENERIC_RULES.has(m.ruleId));
  const later = [
    ...personal,
    ...secrets.filter((m) => GENERIC_RULES.has(m.ruleId)),
  ];
  for (const match of later) {
    if (!kept.some((other) => overlaps(other, match))) kept.push(match);
  }
  for (const match of typed) {
    if (!kept.some((other) => contains(other, match))) kept.push(match);
  }
  return kept.sort((a, b) => a.offset - b.offset);
}

export function foundInText(
  result: OcrResult,
  bounds: Bounds,
  enabled: readonly Toggle[],
  typed: readonly TermMatch[] = [],
): Found[] {
  return detect(result.text, enabled, typed).flatMap((match) =>
    boxesForRange(result, match.offset, match.length).map((box) => ({
      category: match.category,
      box: pad(box, bounds),
    })),
  );
}

export async function findInResult(
  result: OcrResult,
  bounds: Bounds,
  enabled: readonly Toggle[],
  terms?: readonly Term[],
): Promise<Found[]> {
  // The regex engine loads only when there is something typed to search for.
  const typed = terms?.length
    ? (await import("./terms")).detectTerms(result.text, terms)
    : [];
  return foundInText(result, bounds, enabled, typed);
}
