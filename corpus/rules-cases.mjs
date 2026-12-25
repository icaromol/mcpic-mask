// The texts of the rules gate. Every value is FAKE and built from parts, so that secret
// scanners do not flag this file.
import { buildCases, renderCase } from "./cases.ts";

const pw = ["hunter2", "pass"].join("");
const cred = `app:${pw}`;
const token = ["Zk8", "qP2mWv9", "Lx4TnB7r", "Yc3HdF6s"].join("");
const mail = ["maria", "souza"].join(".");

const plain = (html) =>
  html
    .slice(html.indexOf('<div id="shot">'), html.lastIndexOf("</div></body>"))
    .replace(/<\/(?:pre|p|h1|div)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

const hosts = [
  "[::1]:6379",
  "[2001:db8::1]:5432/main",
  "[fe80::1ff:fe23:4567:890a]/db",
  "db.example.com:5432/main",
  "10.0.0.7/main",
  "localhost:5432/main?sslmode=require",
];
const schemes = [
  "postgres",
  "postgresql",
  "mysql",
  "mongodb+srv",
  "redis",
  "amqps",
];

// What the rules of the base commit matched in these must still be covered.
export const kept = [
  ...schemes.flatMap((scheme) =>
    hosts.map((host) => `DATABASE_URL=${scheme}://${cred}@${host}`),
  ),
  ...hosts.map((host) => `connecting to redis://${cred}@${host} now`),
  `password: ${pw}`,
  `PASSWORD="${pw} with spaces"`,
  `db.pwd = '${pw}'`,
  `DB_PASSWORD=${pw}`,
  `senha: ${pw}`,
  `API_KEY=${token}`,
  `client_secret: ${token}`,
  `token = ${token}`,
  ["Authorization:", ["Bear", "er"].join(""), token].join(" "),
  `${"gh" + "p_"}${token}${token.slice(0, 8)}`,
  `export AWS_ACCESS_KEY_ID=${"AK" + "IA"}ABCDEFGH23456723`,
  `reach ${mail}@example.com or +55 (11) 91234-5678`,
  "host 2001:db8:abcd::12f and 203.0.113.9",
  ...buildCases().map((c) => plain(renderCase(c).html)),
];

// `avoid` is text no box may touch; without it the line must get no box at all.
export const forbidden = [
  { text: "cache_key: 2024-05-01T10:22:31Z" },
  { text: "cache_key=report-2024-05-01T10:22:31.512+00:00" },
  { text: "tokenizer: bert-base-uncased-v2.1.0" },
  { text: 'tokenizer = "cl100k_base.tiktoken-v2"' },
  { text: "reset_password: true" },
  { text: "must_reset_password=false" },
  {
    text: `see postgres://${cred}@db.example.com. Then restart`,
    avoid: "Then",
  },
  {
    text: `use mongodb://${cred}@db8.example.com/main. Restart it`,
    avoid: "Restart",
  },
  { text: `API_TOKEN=${token} # rotate monthly`, avoid: "rotate monthly" },
  { text: `SECRET_KEY: ${token} // used by billing`, avoid: "used by billing" },
];

// Each `cover` must be fully inside a match.
export const required = [
  { text: `{"password": "${pw}"}`, cover: pw },
  { text: `  "senha":"${pw}",`, cover: pw },
  { text: `"db_password": "${pw}"`, cover: pw },
  { text: `'passwd': '${pw}'`, cover: pw },
  { text: `${mail} @example.com`, cover: `${mail} @example.com` },
  { text: `${mail}@example .com`, cover: `${mail}@example .com` },
  { text: `mail: ${mail} @example .com today`, cover: `${mail} @example .com` },
];
