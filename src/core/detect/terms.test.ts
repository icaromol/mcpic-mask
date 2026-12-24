import { describe, expect, it } from "vitest";
import { MAX_TERM_LENGTH, MAX_TERMS, type Term } from "./categories";
import {
  checkTerm,
  detectTerms,
  MAX_MATCHES_PER_TERM,
  MAX_PROGRAM_SIZE,
  MAX_TEXT_LENGTH,
} from "./terms";

const text = (value: string): Term => ({ mode: "text", value });
const regex = (value: string): Term => ({ mode: "regex", value });
const spans = (found: { offset: number; length: number }[]) =>
  found.map(({ offset, length }) => [offset, length]);

describe("detectTerms", () => {
  const cases: [string, string, Term[], number[][]][] = [
    ["a literal word", "send it to Acme today", [text("acme")], [[11, 4]]],
    [
      "every occurrence",
      "Acme and ACME and acme",
      [text("acme")],
      [
        [0, 4],
        [9, 4],
        [18, 4],
      ],
    ],
    [
      "a literal is not a pattern",
      "a.c abc a+c",
      [text("a.c"), text("a+c")],
      [
        [0, 3],
        [8, 3],
      ],
    ],
    [
      "a phrase across other spacing",
      "Project   Falcon\nlaunch",
      [text("project falcon launch")],
      [[0, 23]],
    ],
    ["a phrase with edge spaces", "a b", [text("  a   b  ")], [[0, 3]]],
    ["a literal with an accent", "São Paulo", [text("são")], [[0, 3]]],
    [
      "a pattern",
      "id 4821 and id 77",
      [regex("id \\d+")],
      [
        [0, 7],
        [12, 5],
      ],
    ],
    [
      "a pattern ignores case",
      "Token ABC-123",
      [regex("[a-z]{3}-\\d+")],
      [[6, 7]],
    ],
    ["an empty literal", "anything", [text("")], []],
    ["a blank literal", "anything", [text("   ")], []],
    ["an empty pattern", "anything", [regex("")], []],
    ["a pattern that only matches nothing", "abc", [regex("x*")], []],
    ["an invalid pattern", "abc (", [regex("(abc"), regex("[")], []],
    ["a lookahead, which RE2 does not have", "ab", [regex("a(?=b)")], []],
    ["no text", "", [text("a"), regex("a")], []],
    ["no terms", "abc", [], []],
    [
      "non-overlapping inside one term",
      "aaaaa",
      [text("aa")],
      [
        [0, 2],
        [2, 2],
      ],
    ],
    [
      "overlapping terms, longer first at the same offset",
      "john smith",
      [text("john"), text("john smith"), text("smith")],
      [
        [0, 10],
        [0, 4],
        [5, 5],
      ],
    ],
    [
      "terms that overlap in part",
      "abcdef",
      [text("abcd"), text("cdef")],
      [
        [0, 4],
        [2, 4],
      ],
    ],
    ["an emoji before the match", "😀 secret", [text("secret")], [[3, 6]]],
  ];

  it.each(cases)("%s", (_name, input, terms, expected) => {
    expect(spans(detectTerms(input, terms))).toEqual(expected);
  });

  it("reports the category and the rule of each match", () => {
    expect(detectTerms("ab", [text("a"), regex("b")])).toEqual([
      { offset: 0, length: 1, category: "custom", ruleId: "custom-text" },
      { offset: 1, length: 1, category: "custom", ruleId: "custom-regex" },
    ]);
  });

  it("skips a bad term and still applies the others", () => {
    expect(spans(detectTerms("a b", [regex("("), text("b")]))).toEqual([
      [2, 1],
    ]);
  });

  it("caps the matches of one term", () => {
    const found = detectTerms("a".repeat(MAX_MATCHES_PER_TERM * 3), [
      regex("a"),
    ]);
    expect(found).toHaveLength(MAX_MATCHES_PER_TERM);
  });

  it("does not let empty matches use up the cap", () => {
    const input = `${"x".repeat(MAX_MATCHES_PER_TERM * 3)}123`;
    expect(spans(detectTerms(input, [regex("\\d*")]))).toEqual([
      [MAX_MATCHES_PER_TERM * 3, 3],
    ]);
  });

  it("ends when a pattern only matches the empty string", () => {
    expect(detectTerms("b".repeat(MAX_TEXT_LENGTH), [regex("a*")])).toEqual([]);
  });

  it("searches only the first part of an enormous text", () => {
    const long = `${"x".repeat(MAX_TEXT_LENGTH)}needle`;
    expect(detectTerms(long, [text("needle")])).toEqual([]);
    const near = `${"x".repeat(MAX_TEXT_LENGTH - 6)}needle`;
    expect(spans(detectTerms(near, [text("needle")]))).toEqual([
      [MAX_TEXT_LENGTH - 6, 6],
    ]);
  });

  it("searches across CRLF and other line breaks", () => {
    expect(
      spans(detectTerms("api\r\nkey\r\n\r\nvalue", [text("api key value")])),
    ).toEqual([[0, 17]]);
    expect(spans(detectTerms("a\r\nb", [regex("a.b")]))).toEqual([]);
    expect(spans(detectTerms("a\r\nb", [regex("a\\r\\nb")]))).toEqual([[0, 4]]);
  });

  it("reports UTF-16 offsets, so a dot over an emoji is two units", () => {
    expect(spans(detectTerms("a😀b", [regex("a.b")]))).toEqual([[0, 4]]);
    expect(spans(detectTerms("😀😀 x", [regex(".")]))).toEqual([
      [0, 2],
      [2, 2],
      [4, 1],
      [5, 1],
    ]);
  });

  it("takes a literal word with regex metacharacters or quote markers as it is", () => {
    const literals = ["a\\Eb", "\\Qab", "a\\Q.*\\Eb", "(x|y)[z]^$?+{2}|\\"];
    for (const literal of literals) {
      const input = `no ${literal} here, plus axb`;
      expect(spans(detectTerms(input, [text(literal)])), literal).toEqual([
        [3, literal.length],
      ]);
    }
  });

  it("handles a very long text in a short time", () => {
    const long = "lorem ipsum dolor ".repeat(5000);
    const start = performance.now();
    const found = detectTerms(long, [text("dolor"), regex("\\w+ ipsum")]);
    expect(found.length).toBe(MAX_MATCHES_PER_TERM * 2);
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it.each([
    ["(a+)+$", `${"a".repeat(30_000)}!`],
    ["(a|aa)+$", `${"a".repeat(30_000)}!`],
    ["(a*)*b", "a".repeat(30_000)],
    ["(.*a){25}", "a".repeat(30_000)],
    ["^(\\w+\\s?)*$", `${"word ".repeat(6000)}!`],
  ])("does not backtrack on %s", (pattern, input) => {
    const start = performance.now();
    detectTerms(input, [regex(pattern)]);
    expect(performance.now() - start).toBeLessThan(2000);
  });

  it("still finds a match for a pattern that would backtrack in a JS engine", () => {
    expect(spans(detectTerms("aaaa", [regex("(a+)+$")]))).toEqual([[0, 4]]);
  });
});

describe("checkTerm", () => {
  const cases: [string, Term, ReturnType<typeof checkTerm>][] = [
    ["a word", text("acme"), null],
    ["a pattern", regex("\\d{3}-\\d{4}"), null],
    ["an empty word", text(""), "empty"],
    ["a blank pattern", regex("  "), "empty"],
    ["an unclosed group", regex("(abc"), "invalid"],
    ["an unclosed class", regex("[a-"), "invalid"],
    ["a dangling quantifier", regex("*a"), "invalid"],
    ["a backreference", regex("(a)\\1"), "invalid"],
    ["a lookahead", regex("a(?=b)"), "invalid"],
    ["a word at the length limit", text("a".repeat(MAX_TERM_LENGTH)), null],
    [
      "a word over the length limit",
      text("a".repeat(MAX_TERM_LENGTH + 1)),
      "too-long",
    ],
    [
      "a pattern over the length limit",
      regex("a".repeat(MAX_TERM_LENGTH + 1)),
      "too-long",
    ],
    ["nested counted repeats", regex("((a?){50}){20}b"), "too-complex"],
    [
      "a counted repeat that is too big to run",
      regex("[a-z]{1,900}x"),
      "too-complex",
    ],
  ];

  it.each(cases)("%s", (_name, term, expected) => {
    expect(checkTerm(term)).toBe(expected);
  });

  it("takes up to MAX_TERMS entries and refuses the next one", () => {
    const entries = Array.from({ length: MAX_TERMS }, (_, i) => text(`w${i}`));
    expect(checkTerm(text("next"), entries.slice(1))).toBeNull();
    expect(checkTerm(text("next"), entries)).toBe("limit");
  });

  it("refuses the same text in the same mode, however it is spaced", () => {
    const existing = [text("acme"), regex("a+")];
    expect(checkTerm(text(" acme "), existing)).toBe("duplicate");
    expect(checkTerm(regex("a+"), existing)).toBe("duplicate");
    expect(checkTerm(regex("acme"), existing)).toBeNull();
    expect(checkTerm(text("a+"), existing)).toBeNull();
  });

  it("keeps a pattern under the size limit that is far from it", () => {
    expect(
      checkTerm(regex("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}")),
    ).toBeNull();
    expect(MAX_PROGRAM_SIZE).toBeGreaterThan(100);
  });
});
