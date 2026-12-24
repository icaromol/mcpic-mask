import { RE2JS } from "re2js";
import { MAX_TERM_LENGTH, MAX_TERMS, type Term } from "./categories";

export interface TermMatch {
  offset: number;
  length: number;
  category: "custom";
  ruleId: string;
}

export type TermProblem =
  "empty" | "too-long" | "invalid" | "too-complex" | "limit" | "duplicate";

// Patterns run on RE2, which matches in time proportional to the text and never backtracks,
// so a pattern like (a+)+$ cannot freeze the page. Its cost still grows with the size of the
// compiled program, the text and the number of matches, so each of those is capped.
export const MAX_PROGRAM_SIZE = 1000;
export const MAX_TEXT_LENGTH = 50_000;
export const MAX_MATCHES_PER_TERM = 500;

// A phrase matches across any run of whitespace, since OCR may break or space a line differently.
function source({ mode, value }: Term): string {
  if (mode === "regex") return value;
  return value.split(/\s+/).map(RE2JS.quote).join("\\s+");
}

function compile(term: Term): RE2JS | TermProblem {
  const value = term.value.trim();
  if (value === "") return "empty";
  if (value.length > MAX_TERM_LENGTH) return "too-long";
  try {
    const pattern = RE2JS.compile(
      source({ mode: term.mode, value }),
      RE2JS.CASE_INSENSITIVE,
    );
    return pattern.programSize() > MAX_PROGRAM_SIZE ? "too-complex" : pattern;
  } catch {
    return "invalid";
  }
}

// Why a term cannot be added to the existing ones, or null when it can.
export function checkTerm(
  term: Term,
  existing: readonly Term[] = [],
): TermProblem | null {
  const compiled = compile(term);
  if (typeof compiled === "string") return compiled;
  if (existing.length >= MAX_TERMS) return "limit";
  const value = term.value.trim();
  return existing.some(
    (item) => item.mode === term.mode && item.value.trim() === value,
  )
    ? "duplicate"
    : null;
}

// Every non-overlapping occurrence of each term, by offset. A term that is empty or does not
// compile finds nothing.
export function detectTerms(text: string, terms: readonly Term[]): TermMatch[] {
  const searched = text.slice(0, MAX_TEXT_LENGTH);
  const matches: TermMatch[] = [];
  for (const term of terms) {
    const compiled = compile(term);
    if (typeof compiled === "string") continue;
    const matcher = compiled.matcher(searched);
    // Empty finds do not count toward the cap, but each one moves on by a character, so the
    // total is bounded by the text length.
    let found = 0;
    for (
      let steps = 0;
      found < MAX_MATCHES_PER_TERM &&
      steps <= searched.length + MAX_MATCHES_PER_TERM &&
      matcher.find();
      steps++
    ) {
      const length = matcher.end() - matcher.start();
      if (length === 0) continue;
      found++;
      matches.push({
        offset: matcher.start(),
        length,
        category: "custom",
        ruleId: `custom-${term.mode}`,
      });
    }
  }
  return matches.sort((a, b) => a.offset - b.offset || b.length - a.length);
}
