import { describe, expect, it } from "vitest";
import { shannonEntropy } from "./entropy";

describe("shannonEntropy", () => {
  it("is 0 for empty and single-symbol strings", () => {
    expect(shannonEntropy("")).toBe(0);
    expect(shannonEntropy("aaaaaaaa")).toBe(0);
  });

  it("is 1 bit for two equally likely symbols", () => {
    expect(shannonEntropy("abab")).toBeCloseTo(1);
  });

  it("is log2(n) for n distinct symbols", () => {
    expect(shannonEntropy("abcdefgh")).toBeCloseTo(3);
  });

  it("counts code points, not UTF-16 units", () => {
    expect(shannonEntropy("😀😀😁😁")).toBeCloseTo(1);
  });
});
