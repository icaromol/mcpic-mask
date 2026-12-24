import { describe, expect, it } from "vitest";
import type { OcrResult, OcrWord } from "../ocr/types";
import { type Term, TOGGLES } from "./categories";
import { detect, foundInText } from "./find";
import { detectSecrets } from "./secrets";
import { detectTerms } from "./terms";

function line(words: [string, number, number][], y: number): OcrResult {
  let offset = 0;
  const made: OcrWord[] = words.map(([text, x, width]) => {
    const word = {
      text,
      confidence: 90,
      offset,
      bbox: { x, y, width, height: 20 },
    };
    offset += text.length + 1;
    return word;
  });
  const text = words.map(([word]) => word).join(" ");
  return {
    text,
    words: made,
    lines: [
      {
        text,
        offset: 0,
        bbox: made[0]?.bbox ?? { x: 0, y, width: 0, height: 0 },
        words: made,
      },
    ],
  };
}

describe("foundInText", () => {
  const bounds = { width: 400, height: 100 };

  it("maps a password line to a padded box with its category", () => {
    const result = line(
      [
        ["login", 10, 50],
        ["password=hunter2", 70, 200],
      ],
      30,
    );
    expect(foundInText(result, bounds, TOGGLES)).toEqual([
      { category: "password", box: { x: 67, y: 27, width: 206, height: 26 } },
    ]);
  });

  it("keeps the padded box inside the image", () => {
    const result = line([["password=hunter2", 2, 396]], 1);
    const [found] = foundInText(result, bounds, TOGGLES);
    expect(found?.box).toEqual({ x: 0, y: 0, width: 400, height: 24 });
  });

  it("maps a typed word to a padded box with the custom category", () => {
    const result = line(
      [
        ["login", 10, 50],
        ["Acme", 70, 80],
      ],
      30,
    );
    expect(
      foundInText(
        result,
        bounds,
        [],
        detectTerms(result.text, [{ mode: "text", value: "acme" }]),
      ),
    ).toEqual([
      { category: "custom", box: { x: 67, y: 27, width: 86, height: 26 } },
    ]);
  });

  it("finds nothing in ordinary text", () => {
    expect(
      foundInText(
        line(
          [
            ["hello", 0, 40],
            ["world", 50, 40],
          ],
          10,
        ),
        bounds,
        TOGGLES,
      ),
    ).toEqual([]);
  });
});

describe("detect", () => {
  const kinds = (
    text: string,
    enabled: Parameters<typeof detect>[1],
    terms: Term[] = [],
  ) => detect(text, enabled, detectTerms(text, terms)).map((m) => m.category);

  it("runs only the enabled rule sets", () => {
    const text = "password=hunter2 jane@example.com 192.168.0.1";
    expect(kinds(text, TOGGLES)).toEqual(["password", "email", "ip"]);
    expect(kinds(text, ["secrets"])).toEqual(["password"]);
    expect(kinds(text, ["email", "ip"])).toEqual(["email", "ip"]);
    expect(kinds(text, [])).toEqual([]);
  });

  it("keeps a specific secret over the personal data inside it", () => {
    const text = "postgres://user:pw@db.example.com:5432/app";
    expect(detect(text, TOGGLES)).toEqual([
      {
        offset: 0,
        length: text.length,
        category: "connection-string",
        ruleId: "connection-string",
      },
    ]);
  });

  it("keeps personal data over the generic rules", () => {
    // A valid CNPJ that is also a Luhn-valid 14-digit run, so the card rule flags it as well.
    const cnpj = "00010005000103";
    expect(detectSecrets(cnpj).map((m) => m.category)).toEqual(["card"]);
    expect(kinds(cnpj, TOGGLES)).toEqual(["cpf-cnpj"]);
    expect(kinds(cnpj, ["secrets"])).toEqual(["card"]);
    expect(kinds("aB3dE5gH7jK9mN1pQ2sT4vW6yZ8@example.com", TOGGLES)).toEqual([
      "email",
    ]);
  });

  it("still finds the generic rules when the personal ones are off", () => {
    expect(
      kinds("aB3dE5gH7jK9mN1pQ2sT4vW6yZ8@example.com", ["secrets"]),
    ).toEqual(["high-entropy"]);
  });

  describe("typed terms", () => {
    const text = (value: string) => ({ mode: "text" as const, value });

    it("run without any rule set switched on", () => {
      expect(kinds("hello acme", [], [text("acme")])).toEqual(["custom"]);
    });

    it("are found next to the rule matches", () => {
      expect(kinds("password=hunter2 acme", TOGGLES, [text("acme")])).toEqual([
        "password",
        "custom",
      ]);
    });

    it("are dropped when a rule match already covers them", () => {
      const email = "jane@example.com";
      expect(kinds(email, TOGGLES, [text("example.com")])).toEqual(["email"]);
      expect(kinds(email, [], [text("example.com")])).toEqual(["custom"]);
    });

    it("do not hide part of a rule match they only overlap", () => {
      expect(kinds("password=hunter2", TOGGLES, [text("pass")])).toEqual([
        "custom",
        "password",
      ]);
    });

    it("keep the longer of two terms where one holds the other", () => {
      expect(
        detect(
          "john smith",
          [],
          detectTerms("john smith", [text("john"), text("john smith")]),
        ),
      ).toEqual([
        { offset: 0, length: 10, category: "custom", ruleId: "custom-text" },
      ]);
    });
  });
});
