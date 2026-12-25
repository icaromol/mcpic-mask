import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const models = fileURLToPath(new URL("../../ocr/models/", import.meta.url));
const FILES = [
  "PP-OCRv6_small_det.ort",
  "PP-OCRv6_small_rec.ort",
  "ppocrv6_dict.txt",
];

const listed = new Map(
  [
    ...readFileSync(`${models}NOTICE.txt`, "utf8").matchAll(
      /^([0-9a-f]{64}) {2}(\S+)$/gm,
    ),
  ].map(([, hash, name]) => [name, hash]),
);

describe("the PaddleOCR models", () => {
  it.each(FILES)("%s is the file NOTICE.txt lists", (name) => {
    const hash = createHash("sha256")
      .update(readFileSync(`${models}${name}`))
      .digest("hex");
    expect(listed.get(name)).toBe(hash);
  });
});
