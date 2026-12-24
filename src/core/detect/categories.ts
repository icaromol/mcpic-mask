import type { SecretCategory } from "./secrets";

export const PERSONAL_CATEGORIES = [
  "email",
  "phone",
  "cpf-cnpj",
  "iban",
  "ip",
] as const;

export type PersonalCategory = (typeof PERSONAL_CATEGORIES)[number];

// "custom" is text the user typed; it has no toggle, the terms themselves are the switch.
export type Category = SecretCategory | PersonalCategory | "custom";

export type TermMode = "text" | "regex";

export interface Term {
  mode: TermMode;
  value: string;
}

export const MAX_TERM_LENGTH = 200;
export const MAX_TERMS = 20;

// What the user switches on and off: every secret category together, and each personal one.
export const TOGGLES: readonly ["secrets", ...typeof PERSONAL_CATEGORIES] = [
  "secrets",
  ...PERSONAL_CATEGORIES,
];

export type Toggle = (typeof TOGGLES)[number];

export function toggleOf(category: Category): Toggle | null {
  if (category === "custom") return null;
  return (PERSONAL_CATEGORIES as readonly string[]).includes(category)
    ? (category as PersonalCategory)
    : "secrets";
}
