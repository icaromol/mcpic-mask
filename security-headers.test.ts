import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pageHeaders } from "./security-headers";

interface VercelConfig {
  headers: { source: string; headers: { key: string; value: string }[] }[];
}

const vercel = JSON.parse(
  readFileSync(new URL("./vercel.json", import.meta.url), "utf8"),
) as VercelConfig;

describe("vercel.json", () => {
  it("sends exactly the shared page headers on every path", () => {
    const expected = Object.entries(pageHeaders).map(([key, value]) => ({
      key,
      value,
    }));
    expect(vercel.headers[0]).toEqual({ source: "/(.*)", headers: expected });
  });

  it("caches the content-hashed build assets as immutable", () => {
    expect(vercel.headers.slice(1)).toEqual([
      {
        source: "/assets/(.*)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ]);
  });
});

describe("page CSP", () => {
  const csp = pageHeaders["Content-Security-Policy"] ?? "";

  it("never allows eval, inline script, wildcards or plain http", () => {
    expect(csp).not.toMatch(/'unsafe-|http:|\*/);
  });

  it("allows remote origins only in connect-src, for loading an image by URL", () => {
    const withHttps = csp
      .split("; ")
      .filter((directive) => directive.includes("https:"));
    expect(withHttps).toEqual(["connect-src 'self' https:"]);
  });

  it("allows WebAssembly compilation for the OCR runtime, in script-src only", () => {
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(csp.match(/wasm-unsafe-eval/g)).toHaveLength(1);
  });

  it("keeps scripts, workers and fetches on the app's own origin", () => {
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("connect-src 'self' https:");
  });

  it("denies framing, plugins, form posts and base changes", () => {
    for (const directive of [
      "default-src 'none'",
      "frame-ancestors 'none'",
      "object-src 'none'",
      "form-action 'none'",
      "base-uri 'none'",
    ]) {
      expect(csp).toContain(directive);
    }
  });
});
