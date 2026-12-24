import { describe, expect, it } from "vitest";
import { isLuhnValid } from "./luhn";

describe("isLuhnValid", () => {
  it.each([
    ["4111111111111111", true],
    ["5555555555554444", true],
    ["378282246310005", true],
    ["0", true],
    ["00", true],
    ["4111111111111112", false],
    ["79927398713", true],
    ["79927398710", false],
    ["", false],
    ["4111 1111 1111 1111", false],
    ["abcd", false],
    ["-1", false],
  ])("%j -> %s", (input, expected) => {
    expect(isLuhnValid(input)).toBe(expected);
  });
});
