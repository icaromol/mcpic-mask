import { shannonEntropy } from "./entropy";
import { isLuhnValid } from "./luhn";
import { overlaps } from "./match";

export type SecretCategory =
  | "api-key"
  | "high-entropy"
  | "password"
  | "jwt"
  | "private-key"
  | "connection-string"
  | "card";

export interface SecretMatch {
  offset: number;
  length: number;
  category: SecretCategory;
  ruleId: string;
}

interface Rule {
  id: string;
  category: SecretCategory;
  pattern: RegExp;
  // Rules with a capture group mark only that group (needs the `d` flag).
  validate?: (value: string) => boolean;
}

const BASE64_ENTROPY = 4.5; // detect-secrets Base64HighEntropyString default limit
const HEX_ENTROPY = 3.0; // detect-secrets HexHighEntropyString default limit

const prefixed = (id: string, pattern: RegExp): Rule => ({
  id,
  category: "api-key",
  pattern,
});

// Case-insensitive for part of a pattern: the `i` flag covers the whole regex, and inline
// modifier groups are a syntax error in older browsers.
const anyCase = (source: string): string =>
  source.replace(/[a-z]/g, (c) => `[${c}${c.toUpperCase()}]`);

const DB_SCHEMES = anyCase(
  String.raw`postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqps?|mssql`,
);

// Order matters: when two matches overlap, the earlier rule wins.
export const rules: readonly Rule[] = [
  {
    // gitleaks: private-key
    id: "private-key",
    category: "private-key",
    pattern:
      /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----(?:[\s\S]*?-----END (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----|(?:\r?\n[ \t]*[A-Za-z0-9+/]{1,76}={0,2}[ \t]*(?=\r?\n|$))*)/g,
  },
  {
    // gitleaks: jwt
    id: "jwt",
    category: "jwt",
    pattern:
      /\bey[a-zA-Z0-9 ]{17,}\. ?ey[a-zA-Z0-9/\\_ -]{17,}\. ?(?:[\w/\\@-]{10,}(?: (?=\S*\d)[\w/\\@-]+)*={0,2})?/g,
  },
  {
    // detect-secrets: BasicAuthDetector, extended to common database schemes
    id: "connection-string",
    category: "connection-string",
    // A space after a dot of the host continues it only before a lower case letter or a digit.
    pattern: new RegExp(
      String.raw`\b(?:${DB_SCHEMES}): ?\/\/ ?[^\s:/@]+: ?[^\s@]+@(?:\[[\da-fA-F:.]+\]|[\w-]+(?:\s*\.(?:(?=\S)|\s+(?![A-Z]))[\w-]+)*)\S*`,
      "g",
    ),
  },
  {
    // A secret-looking name whose value OCR may have garbled anywhere, spaces included.
    id: "secret-line",
    category: "api-key",
    // The name starts and ends at a word edge or a camelCase hump (secretAccessKey, tokenValue).
    pattern: new RegExp(
      String.raw`(?:(?<![a-zA-Z\d])|(?<=[a-z\d])(?=[KST]))(?:${anyCase("key|secret|token")})[sS]?(?:(?![a-zA-Z])|(?<=[a-z])(?=[A-Z]))\w*(?: \w+)?\s*[:=][ \t]*((?:(?![ \t]+(?:#|\/\/))[^\n])*[^\s])`,
      "dg",
    ),
    // A clean single token is left to the token rules.
    validate: (value) =>
      /[^\w+/=-]/.test(value) &&
      value
        .split(/\s+/)
        .some(
          (c) =>
            c.length >= 16 &&
            /[a-z]/i.test(c) &&
            /\d/.test(c) &&
            !/^\/|\/\/|\(|\d{4}-\d\d-\d\d|\d\d:\d\d/.test(c),
        ),
  },
  // gitleaks: aws-access-token
  prefixed("aws-access-key", /\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b/g),
  // gitleaks: github-pat, github-oauth, github-app-token, github-fine-grained-pat
  prefixed("github-token", /\bgh[pousr][_ ][A-Za-z0-9@]{36,}\b/g),
  prefixed("github-fine-grained-pat", /\bgithub_pat_\w{22,}/g),
  // gitleaks: gitlab-pat
  prefixed("gitlab-pat", /\bglpat-[\w-]{20}\b/g),
  // gitleaks: slack-bot-token, slack-user-token; detect-secrets: SlackDetector
  prefixed("slack-token", /\bxox[abeoprs]-[0-9a-zA-Z-]{10,}/g),
  // gitleaks: stripe-access-token; detect-secrets: StripeDetector
  prefixed("stripe-key", /\b[rs]k[_ ](?:live|test)[_ ][0-9a-zA-Z]{24,}/g),
  // gitleaks: gcp-api-key
  prefixed("google-api-key", /\bAIza[\w-]{35}/g),
  // gitleaks: sendgrid-api-token; detect-secrets: SendGridDetector
  prefixed("sendgrid-key", /\bSG\.[\w-]{22}\.[\w-]{43}/g),
  // gitleaks: npm-access-token; detect-secrets: NpmDetector
  prefixed("npm-token", /\bnpm_[A-Za-z0-9]{36}\b/g),
  // gitleaks: twilio-api-key; detect-secrets: TwilioKeyDetector
  prefixed("twilio-key", /\bSK[0-9a-f]{32}\b/g),
  // gitleaks: anthropic-api-key, openai-api-key
  prefixed(
    "anthropic-key",
    /\bsk-ant-(?=[\w -]{20})[\w-]+(?: (?=[\w-]*\d)[\w-]+)*/g,
  ),
  prefixed("openai-key", /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}/g),
  {
    // detect-secrets: KeywordDetector (password), extended with `senha`
    id: "password-line",
    category: "password",
    pattern:
      /(?<![a-z\d])(?:password|passwd|passphrase|pwd|senha)["']?\s*[:=]\s*(?:"([^"\n]+)"|'([^'\n]+)'|([^\s"']+))/dgi,
    validate: (value) =>
      !/^(?:[*•x]+|true|false|yes|no|on|off|null|none)\W*$/i.test(value),
  },
  {
    id: "card-number",
    category: "card",
    pattern: /\b\d(?:[ -]?\d){12,18}\b/g,
    validate: (value) => isLuhnValid(value.replace(/[ -]/g, "")),
  },
  {
    // detect-secrets: Base64HighEntropyString / HexHighEntropyString
    id: "high-entropy",
    category: "high-entropy",
    pattern: /[A-Za-z0-9+/_-]{20,}={0,2}/g,
    validate: highEntropy,
  },
];

function highEntropy(token: string): boolean {
  if (!/[a-zA-Z]/.test(token) || !/\d/.test(token)) return false;
  if (/^[0-9a-fA-F]+$/.test(token)) {
    return token.length >= 32 && shannonEntropy(token) >= HEX_ENTROPY;
  }
  return shannonEntropy(token) >= BASE64_ENTROPY;
}

export function detectSecrets(text: string): SecretMatch[] {
  const found: SecretMatch[] = [];
  for (const rule of rules) {
    for (const m of text.matchAll(rule.pattern)) {
      const range = m.indices?.slice(1).find((r) => r !== undefined) ?? [
        m.index,
        m.index + m[0].length,
      ];
      const [start, end] = range as [number, number];
      if (rule.validate && !rule.validate(text.slice(start, end))) continue;
      const match: SecretMatch = {
        offset: start,
        length: end - start,
        category: rule.category,
        ruleId: rule.id,
      };
      if (!found.some((f) => overlaps(f, match))) found.push(match);
    }
  }
  return found.sort((a, b) => a.offset - b.offset);
}
