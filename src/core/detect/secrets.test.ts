import { describe, expect, it } from "vitest";
import { detectSecrets } from "./secrets";

// Fake values are built from repeated characters and split literals so they
// look obviously fake and do not trip secret scanners.
const rep = (ch: string, n: number) => ch.repeat(n);
const mix = "aB3dE5gH7jK9mN1pQ2sT4vW6yZ8"; // 27 distinct chars

const positives: [string, string, string, string][] = [
  ["aws", `key ${"AK" + "IA"}${rep("A", 16)} end`, "aws-access-key", "api-key"],
  ["github", `${"gh" + "p_"}${rep("a", 36)}`, "github-token", "api-key"],
  [
    "github fine-grained",
    `${"github_" + "pat_"}${rep("a", 40)}`,
    "github-fine-grained-pat",
    "api-key",
  ],
  ["gitlab", `${"glp" + "at-"}${rep("a", 20)}`, "gitlab-pat", "api-key"],
  [
    "slack",
    `${"xo" + "xb-"}${rep("1", 12)}-${rep("a", 12)}`,
    "slack-token",
    "api-key",
  ],
  ["stripe", `${"sk_" + "live_"}${rep("0", 24)}`, "stripe-key", "api-key"],
  ["google", `${"AI" + "za"}${rep("a", 35)}`, "google-api-key", "api-key"],
  [
    "sendgrid",
    `${"SG" + "."}${rep("a", 22)}.${rep("b", 43)}`,
    "sendgrid-key",
    "api-key",
  ],
  ["npm", `${"npm" + "_"}${rep("a", 36)}`, "npm-token", "api-key"],
  ["twilio", `${"S" + "K"}${rep("a", 32)}`, "twilio-key", "api-key"],
  ["anthropic", `${"sk-" + "ant-"}${rep("a", 30)}`, "anthropic-key", "api-key"],
  ["openai", `${"sk-" + "proj-"}${rep("a", 40)}`, "openai-key", "api-key"],
  [
    "jwt",
    `${"ey" + "J"}${rep("a", 20)}.${"ey" + "J"}${rep("b", 20)}.${rep("c", 12)}`,
    "jwt",
    "jwt",
  ],
  [
    "private key",
    "-----BEGIN RSA PRIVATE KEY-----\nAAAA\nBBBB\n-----END RSA PRIVATE KEY-----",
    "private-key",
    "private-key",
  ],
  [
    "private key without end (OCR cut)",
    "-----BEGIN PRIVATE KEY-----\nAAAA",
    "private-key",
    "private-key",
  ],
  [
    "postgres",
    "postgres://user:hunter2@db.example.com:5432/app",
    "connection-string",
    "connection-string",
  ],
  [
    "mongodb+srv",
    "mongodb+srv://user:pw@cluster.example.com/db",
    "connection-string",
    "connection-string",
  ],
  [
    "redis",
    "redis://default:pw@cache.example.com:6379",
    "connection-string",
    "connection-string",
  ],
  ["visa", "card 4111 1111 1111 1111 ok", "card-number", "card"],
  ["amex dashes", "3782-822463-10005", "card-number", "card"],
  ["high entropy", `token ${mix}`, "high-entropy", "high-entropy"],
  [
    "hex",
    `hash ${"0123456789abcdef".repeat(2)}`,
    "high-entropy",
    "high-entropy",
  ],
];

describe("detectSecrets: true positives", () => {
  it.each(positives)("%s", (_name, text, ruleId, category) => {
    const matches = detectSecrets(text);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.ruleId).toBe(ruleId);
    expect(matches[0]?.category).toBe(category);
  });

  it("reports offset and length of the matched span", () => {
    const text = `x ${"gh" + "p_"}${rep("a", 36)} y`;
    expect(detectSecrets(text)).toEqual([
      { offset: 2, length: 40, category: "api-key", ruleId: "github-token" },
    ]);
  });
});

describe("detectSecrets: password lines", () => {
  it.each([
    ["password=hunter2", "hunter2"],
    ["Password: hunter2", "hunter2"],
    ["senha: minhaSenha", "minhaSenha"],
    ["SENHA = abc123", "abc123"],
    [`pwd="quoted"`, "quoted"],
    ["db.password: s3cr3t", "s3cr3t"],
    ["DB_SENHA=Abc#77", "Abc#77"],
    ["DB_PASSWORD=abc123", "abc123"],
    ["ADMIN_PWD: abc123", "abc123"],
    ["DB SENHA=abc123", "abc123"],
    ["MY_APP_PASSWD = 'abc 123'", "abc 123"],
    [`{"password": "abc123"}`, "abc123"],
    [`  "senha":"abc123",`, "abc123"],
    [`"db_password": "abc 123"`, "abc 123"],
    [`'passwd': 'abc123'`, "abc123"],
    [`"password" : abc123`, "abc123"],
  ])("%s marks only the value", (text, value) => {
    const [m, ...rest] = detectSecrets(text);
    expect(rest).toHaveLength(0);
    expect(m?.ruleId).toBe("password-line");
    expect(text.slice(m?.offset, (m?.offset ?? 0) + (m?.length ?? 0))).toBe(
      value,
    );
  });

  it.each([
    "password reset email sent",
    "password=",
    "password: ********",
    "senha = xxxx",
    "passwords are hard",
    "DB_PASSWORD is rotated monthly",
    "the DB_SENHA field",
    "mypassword=abc123",
    "dbsenha: abc123",
    "DB_PASSWORD_HASH=abc123",
    `"password_hash": "abc123"`,
    `"mypassword": "abc123"`,
    `"password": ""`,
  ])("ignores %j", (text) => {
    expect(detectSecrets(text)).toEqual([]);
  });
});

describe("detectSecrets: look-alike negatives", () => {
  const negatives: [string, string][] = [
    ["aws prefix too short", `${"AK" + "IA"}${rep("A", 10)}`],
    ["aws lowercase", `${"ak" + "ia"}${rep("a", 16)}`],
    ["github prefix too short", `${"gh" + "p_"}${rep("a", 10)}`],
    ["github fine-grained too short", `${"github_" + "pat_"}${rep("a", 10)}`],
    ["gitlab prefix swapped", `${"glx" + "at-"}${rep("a", 20)}`],
    ["google prefix swapped", `${"BI" + "za"}${rep("a", 35)}`],
    ["google too short", `${"AI" + "za"}${rep("a", 10)}`],
    ["sendgrid bad separator", `${"SG" + "-"}${rep("a", 22)}.${rep("b", 43)}`],
    ["npm prefix swapped", `${"npn" + "_"}${rep("a", 36)}`],
    ["twilio uppercase hex", `${"S" + "K"}${rep("A", 32)}`],
    ["anthropic too short", `${"sk-" + "ant-"}${rep("a", 10)}`],
    ["stripe publishable key", `${"pk_" + "live_"}${rep("0", 24)}`],
    ["slack word", "xoxo hugs and kisses"],
    ["sk dash word", "sk-learn is a library"],
    ["jwt header only", `${"ey" + "J"}${rep("a", 20)}`],
    [
      "public key block",
      "-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----",
    ],
    ["url without credentials", "postgres://db.example.com:5432/app"],
    ["https url with credentials", "https://user:pw@example.com"],
    ["card failing Luhn", "4111 1111 1111 1112"],
    ["too short for a card", "4111 1111 1111"],
    ["phone number", "+55 11 91234-5678"],
    ["long plain word", "internationalization"],
    ["long repeated chars", rep("a1", 20)],
    ["file path", "/usr/local/share/applications"],
    ["hex shorter than 32", "deadbeef0123456789ab"],
    ["low entropy hex", rep("0a", 20)],
    ["uuid", "123e4567-e89b-12d3-a456-426614174000"],
  ];

  it.each(negatives)("%s", (_name, text) => {
    expect(detectSecrets(text)).toEqual([]);
  });
});

describe("detectSecrets: entropy edge cases", () => {
  it("rejects 22 distinct characters (4.46 bits, below 4.5)", () => {
    expect(detectSecrets(mix.slice(0, 22))).toEqual([]);
  });

  it("accepts 23 distinct characters (4.52 bits)", () => {
    expect(detectSecrets(mix.slice(0, 23))).toHaveLength(1);
  });

  it("rejects tokens without a digit", () => {
    expect(detectSecrets("aBcDeFgHiJkLmNoPqRsTuVwXyZ")).toEqual([]);
  });

  it("accepts a 32-character hex string and rejects 31", () => {
    const hex = "9f86d081884c7d659a2feaa0c55ad015";
    expect(detectSecrets(hex)).toHaveLength(1);
    expect(detectSecrets(hex.slice(0, 31))).toEqual([]);
  });
});

describe("detectSecrets: regressions", () => {
  it("finds a hex secret glued to its key with =", () => {
    const text = "api_key=0123456789abcdef0123456789abcdef01234567";
    expect(detectSecrets(text)).toEqual([
      {
        offset: 8,
        length: 40,
        category: "high-entropy",
        ruleId: "high-entropy",
      },
    ]);
  });

  it("limits a truncated private key block so later rules still fire", () => {
    const text = `-----BEGIN PRIVATE KEY-----\nAAAA\n${"gh" + "p_"}${rep("a", 36)}`;
    expect(detectSecrets(text).map((m) => m.ruleId)).toEqual([
      "private-key",
      "github-token",
    ]);
  });

  it("captures a quoted password with spaces", () => {
    const text = `password: "multi word pass"`;
    const [m, ...rest] = detectSecrets(text);
    expect(rest).toHaveLength(0);
    expect(m?.ruleId).toBe("password-line");
    expect(text.slice(m?.offset, (m?.offset ?? 0) + (m?.length ?? 0))).toBe(
      "multi word pass",
    );
  });
});

describe("detectSecrets: card edge cases", () => {
  it("accepts 13 and 19 digit numbers that pass Luhn", () => {
    expect(detectSecrets("4222222222222")).toHaveLength(1);
    expect(detectSecrets("6759649826438453")).toHaveLength(1);
    expect(detectSecrets("4000000000000000006")).toHaveLength(1);
  });

  it("rejects 12 digits even when Luhn passes", () => {
    expect(detectSecrets("000000000000")).toEqual([]);
  });
});

describe("detectSecrets: overlaps and ordering", () => {
  it("keeps one match when rules overlap, preferring the specific rule", () => {
    const token = `${"gh" + "p_"}${rep("a", 36)}`;
    const matches = detectSecrets(`password=${token}`);
    expect(matches).toHaveLength(1);
    expect(matches[0]?.ruleId).toBe("github-token");
  });

  it("returns several matches sorted by offset", () => {
    const text = `4111111111111111 and ${"npm" + "_"}${rep("a", 36)}`;
    expect(detectSecrets(text).map((m) => m.ruleId)).toEqual([
      "card-number",
      "npm-token",
    ]);
  });

  it("returns nothing for empty text", () => {
    expect(detectSecrets("")).toEqual([]);
  });
});

describe("detectSecrets: OCR noise", () => {
  const covered = (text: string) =>
    detectSecrets(text).map((m) => text.slice(m.offset, m.offset + m.length));

  it("reads a space where a token has an underscore", () => {
    const token = `${"sk" + " test "}${mix}`;
    expect(covered(`STRIPE KEY=${token}`)).toEqual([token]);
    expect(covered(token)).toEqual([token]);
  });

  it("covers a whole connection string split by spaces", () => {
    const url = `${"mongodb" + ": //"}app: ${rep("a", 6)}1${rep("b", 5)}@db8 . example. com:5432/main`;
    expect(covered(`DATABASE URL=${url}`)).toEqual([url]);
  });

  it("covers a JWT with spaces around dots and inside segments", () => {
    const jwt = `${"ey" + "J"}${rep("a", 10)} ${rep("b", 10)}. ${"ey" + "J"}${rep("c", 10)} ${rep("d", 10)}.${rep("e", 6)}@${rep("f", 6)}1`;
    expect(covered(`Bearer ${jwt}" https://x.test`)).toEqual([jwt]);
  });

  it("covers an sk-ant key with a space inside", () => {
    const key = `${"sk-" + "ant-"}${rep("a", 14)}1 ${rep("b", 20)}2`;
    expect(covered(`key ${key} end`)).toEqual([key]);
  });

  it("covers a token with a stray character by its variable name", () => {
    const value = `${"gh" + "p_"}${rep("a", 12)}@${rep("b", 20)}1`;
    expect(covered(`GITHUB_TOKEN=${value}`)).toEqual([value]);
    const garbled = `${"5" + "G. 6] -"}${mix}. ${mix}`;
    expect(covered(`SENDGRID API KEY=${garbled}`)).toEqual([garbled]);
  });

  it("accepts O and 0 confusion in an AWS key id", () => {
    const id = `${"AK" + "IA"}${rep("A", 8)}0${rep("B", 7)}`;
    expect(covered(id)).toEqual([id]);
  });

  it("covers a connection string whose host is a bracketed IPv6 address", () => {
    for (const host of [
      "[::1]:6379",
      "[2001:db8::1]:5432/main",
      "[fe80::1]/db",
    ]) {
      const url = `${"postgres" + "://"}app:${rep("a", 6)}1@${host}`;
      expect(covered(`DATABASE_URL=${url} now`)).toEqual([url]);
    }
  });

  it("stops a connection string at the sentence that follows it", () => {
    const url = `${"redis" + "://"}app:${rep("a", 6)}1@cache.example.com`;
    expect(covered(`see ${url}. Then restart`)).toEqual([`${url}.`]);
  });

  it("stops the value of a secret line at a trailing comment", () => {
    const value = `${"gh" + "p_"}${rep("a", 12)}@${rep("b", 20)}1`;
    expect(covered(`API_TOKEN=${value} # rotate monthly`)).toEqual([value]);
    expect(covered(`SECRET_KEY: ${value} // used by billing`)).toEqual([value]);
  });

  it("leaves timestamps, tokenizer names and boolean settings alone", () => {
    for (const text of [
      "cache_key: 2024-05-01T10:22:31Z",
      "cache_key=report-2024-05-01T10:22:31.512+00:00",
      "tokenizer: bert-base-uncased-v2.1.0",
      'tokenizer = "cl100k_base.tiktoken-v2"',
      "keyboard: layout-us-intl-v2.1.0.final",
      "reset_password: true",
      "must_reset_password=false",
      '"password": "no",',
      "password: off",
    ]) {
      expect(covered(text), text).toEqual([]);
    }
  });

  it("still marks a password that merely starts like a boolean", () => {
    expect(covered("password: true1pass")).toEqual(["true1pass"]);
    expect(covered("password: nonesuch")).toEqual(["nonesuch"]);
  });

  it("covers a value in pieces behind a camelCase name", () => {
    const value = `${mix.slice(0, 16)}/${mix.slice(0, 6)} ${mix} ${mix.slice(0, 8)}`;
    for (const name of [
      "secretAccessKey",
      "tokenValue",
      "awsSecretAccessKey",
      "AWSSecretKey",
      "tokensValue",
      "apiKey",
    ]) {
      expect(covered(`${name}: ${value}`), name).toEqual([value]);
    }
  });

  it("does not read a keyword inside another word", () => {
    const value = `${mix.slice(0, 16)}! ${mix.slice(0, 8)}`;
    for (const name of ["TOKENIZER", "Tokenizer", "keyboardLayout", "MONKEY"]) {
      expect(covered(`${name}: ${value}`), name).toEqual([]);
    }
  });

  it("matches a connection string scheme in any case", () => {
    const url = `${"PostgreSQL" + "://"}app:${rep("a", 6)}1@[FE80::1]/db`;
    expect(covered(`see ${url} now`)).toEqual([url]);
  });

  it("leaves URLs without a password, prose and identifiers alone", () => {
    for (const text of [
      "APP URL=https://shop.example. com",
      "postgres://localhost:5432/main",
      "token: expires in 5 minutes",
      "key: press enter to continue",
      "token_url: https://auth.example.com/oauth2/token",
      "const apiKey = getUserAccountSettingsHandler",
      "secret = getUserAccountSettingsHandler2(config)",
      "monkey=abcdefghijklmnop1234 and the Bearer scheme",
    ]) {
      expect(covered(text), text).toEqual([]);
    }
  });
});
