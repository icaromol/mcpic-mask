import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { pageHeaders } from "../security-headers";
import { renderHeadersConf } from "./headers-conf";

const nginx = readFileSync(new URL("./nginx.conf", import.meta.url), "utf8");

describe("nginx headers snippet", () => {
  const conf = renderHeadersConf();

  it("sends exactly the shared page headers, on every response", () => {
    const expected = Object.entries(pageHeaders).map(
      ([name, value]) => `add_header ${name} "${value}" always;`,
    );
    expect(conf.trimEnd().split("\n")).toEqual(expected);
  });

  it("keeps the strict CSP with WebAssembly compilation", () => {
    expect(conf).toContain("script-src 'self' 'wasm-unsafe-eval';");
  });

  it("refuses a value nginx would read as an escape or a variable", () => {
    expect(() => renderHeadersConf({ "X-Test": 'a "b"' })).toThrow();
    expect(() => renderHeadersConf({ "X-Test": "$host" })).toThrow();
  });
});

describe("docker/nginx.conf", () => {
  it("includes the generated headers in every block that adds headers", () => {
    const blocks = nginx.split(/^ {2}location /m);
    const server = blocks.shift() ?? "";
    expect(server).toContain("include /etc/nginx/shotmask-headers.conf;");
    for (const block of blocks.filter((b) => b.includes("add_header"))) {
      expect(block).toContain("include /etc/nginx/shotmask-headers.conf;");
    }
  });

  it("does not hand-write any page header", () => {
    for (const name of Object.keys(pageHeaders)) {
      expect(nginx).not.toContain(`add_header ${name} `);
    }
  });

  it("caches everything under /assets/, the OCR files included, as immutable", () => {
    const block = nginx.split(/^ {2}location \/assets\/ /m)[1] ?? "";
    expect(block).toContain(
      'add_header Cache-Control "public, max-age=31536000, immutable";',
    );
  });

  it("compresses the OCR wasm in transit", () => {
    expect(nginx).toMatch(/gzip_types[^;]*application\/wasm/);
  });
});

describe("the container's claim that it only serves static files", () => {
  it("has no proxy, upstream, resolver or mirror in nginx.conf: it only serves files", () => {
    const directives = nginx
      .split("\n")
      .map((line) => line.replace(/#.*/, "").trim())
      .filter(Boolean);
    const forbidden =
      /^(proxy_pass|fastcgi_pass|uwsgi_pass|scgi_pass|grpc_pass|upstream|resolver|mirror|subrequest_output_buffer_size|auth_request|js_)/;
    expect(directives.filter((line) => forbidden.test(line))).toEqual([]);
  });
});
