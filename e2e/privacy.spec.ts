import { readFileSync } from "node:fs";
import {
  type BrowserContext,
  expect,
  type Page,
  type Request,
  test,
} from "@playwright/test";
import {
  addTerm,
  canvasLabel,
  drawRegion,
  dropPng,
  findSecrets,
  imageHost,
  loadViaPicker,
  loadViaUrl,
  ocrPng,
  pastePng,
  png,
  serveImages,
} from "./support";

interface Seen {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: Buffer | null;
}

// Distinctive, so a hit in a URL or header can only come from the file name.
const NAME = "secret-invoice";
// The stem is a substring of both the input name and `${NAME}-redacted.png`.
const names = [NAME];

// Windows taken across the fixture's pixel data, so a partial or re-chunked
// upload still matches. Offsets are multiples of 3 so the base64 forms line up.
const WINDOW = 48;

function fingerprints(source: Buffer) {
  // Spread over the file, but never past its end, where a window would be empty.
  const offsets = [0.1, 0.35, 0.6, 0.85].map(
    (share) => Math.floor((source.length * share) / 3) * 3,
  );
  return offsets
    .map((offset) => source.subarray(offset, offset + WINDOW))
    .filter((raw) => raw.length === WINDOW)
    .map((raw) => ({
      raw,
      base64: raw.toString("base64"),
      base64url: raw.toString("base64url"),
      hex: raw.toString("hex"),
    }));
}

const original = fingerprints(png);

function findLeak(seen: Seen, marks = original): string | null {
  const url = decodeURIComponent(seen.url);
  const headers = Object.entries(seen.headers)
    .map(([key, value]) => `${key}: ${value}`)
    .join("\n");
  const body = seen.body;
  const places = {
    "the URL": url,
    "the headers": headers,
    "the body": body?.toString("latin1") ?? "",
  };
  for (const [where, text] of Object.entries(places)) {
    if (names.some((name) => text.toLowerCase().includes(name))) {
      return `file name in ${where}`;
    }
    for (const { base64, base64url, hex } of marks) {
      if (text.includes(base64)) return `base64 in ${where}`;
      if (text.includes(base64url)) return `base64url in ${where}`;
      if (text.toLowerCase().includes(hex)) return `hex in ${where}`;
    }
  }
  for (const { raw } of marks) {
    if (body?.includes(raw)) return "raw bytes in the body";
  }
  return null;
}

function record(context: BrowserContext, page: Page) {
  const seen: Seen[] = [];
  const pending: Promise<void>[] = [];
  // The context sees every request: page, dedicated workers and service workers.
  context.on("request", (request: Request) => {
    pending.push(
      request.allHeaders().then((headers) => {
        seen.push({
          method: request.method(),
          url: request.url(),
          headers,
          body: request.postDataBuffer(),
        });
      }),
    );
  });
  const sockets: string[] = [];
  page.on("websocket", (socket) => sockets.push(socket.url()));
  return {
    sockets,
    async settled() {
      await Promise.all(pending);
      return seen;
    },
  };
}

type Log = ReturnType<typeof record>;

async function expectNothingLeft(
  log: Log,
  origin: string,
  extra: Buffer[] = [],
) {
  const seen = await log.settled();
  expect(seen.length).toBeGreaterThan(0);
  const marks = [...original, ...extra.flatMap((bytes) => fingerprints(bytes))];
  for (const request of seen) {
    const where = `${request.method} ${request.url}`;
    expect(request.url.startsWith(`${origin}/`), where).toBe(true);
    expect(["GET", "HEAD"], where).toContain(request.method);
    expect(request.body, where).toBeNull();
    expect(findLeak(request, marks), where).toBeNull();
  }
  expect(log.sockets).toEqual([]);
}

async function exportMarked(page: Page, extra: Buffer[], fileName: string) {
  await expect(page.getByLabel(canvasLabel.en)).toBeVisible();
  await drawRegion(page);
  await page.getByLabel("I reviewed every marked region").check();
  const started = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download image" }).click();
  const download = await started;
  expect(download.suggestedFilename()).toBe(fileName);
  const path = await download.path();
  if (!path) throw new Error("The download has no file path");
  extra.push(readFileSync(path));
}

// What the app may keep in the browser: the language and theme choice, nothing else. No cookies,
// no session data, no database or cache, and nothing the user loaded or typed.
const KEPT_KEYS = ["locale", "theme"];

async function traces(page: Page, context: BrowserContext, secrets: string[]) {
  const problems = (await context.cookies()).map(
    (cookie) => `cookie ${cookie.name}`,
  );
  const stored = await page.evaluate(async () => ({
    cookie: document.cookie,
    local: Object.entries(localStorage),
    session: Object.entries(sessionStorage),
    databases: (await indexedDB.databases()).map((db) => db.name ?? ""),
    caches: await caches.keys(),
  }));
  if (stored.cookie) problems.push("document.cookie is not empty");
  for (const [key, value] of stored.local) {
    if (!KEPT_KEYS.includes(key)) problems.push(`localStorage key ${key}`);
    for (const secret of secrets) {
      if (`${key}=${value}`.toLowerCase().includes(secret)) {
        problems.push(`${secret} in localStorage`);
      }
    }
  }
  if (stored.session.length > 0) problems.push("sessionStorage is not empty");
  for (const name of stored.databases) problems.push(`database ${name}`);
  for (const name of stored.caches) problems.push(`cache ${name}`);
  return problems;
}

const typedSecret = "hunter2";

const paths = {
  file: (page: Page) => loadViaPicker(page, `${NAME}.png`),
  drop: (page: Page) => dropPng(page, `${NAME}.png`),
  paste: (page: Page) => pastePng(page, `${NAME}.png`),
};

for (const [name, load] of Object.entries(paths)) {
  test(`${name}: nothing carrying the image leaves the browser, through export`, async ({
    page,
    context,
  }) => {
    const log = record(context, page);
    await page.goto("/");
    const origin = new URL(page.url()).origin;
    await load(page);

    const exported: Buffer[] = [];
    await exportMarked(page, exported, `${NAME}-redacted.png`);
    // Quiet period for late fetches and timers, then leave the page so pagehide beacons fire.
    await page.waitForTimeout(1000);
    expect(await traces(page, context, [NAME])).toEqual([]);
    await page.goto("about:blank");

    expect(context.serviceWorkers()).toEqual([]);
    await expectNothingLeft(log, origin, exported);
  });
}

// A name apart from NAME: the typed address legitimately carries it, so the leak check
// cannot be looking for it there.
const URL_NAME = "holiday";
const typedUrl = `${imageHost}/photos/${URL_NAME}.png?v=1`;

// What a URL load may send: one plain GET to the typed address, and nothing else that leaves
// the app. Every problem has its own name, so a control can prove the check sees that one.
function urlProblems(seen: Seen[], origin: string, marks = original) {
  const problems: string[] = [];
  let typed = 0;
  for (const request of seen) {
    if (request.url !== typedUrl) {
      if (!request.url.startsWith(`${origin}/`)) {
        problems.push(`request to another address: ${request.url}`);
      }
    } else {
      typed += 1;
      if (request.method !== "GET") problems.push("typed address not a GET");
      for (const name of ["cookie", "referer", "authorization"]) {
        if (name in request.headers) problems.push(`${name} header sent`);
      }
    }
    if (request.body) problems.push("request body");
    const leak = findLeak(request, marks);
    if (leak) problems.push(leak);
  }
  if (typed !== 1) problems.push(`typed address requested ${typed} times`);
  return problems;
}

async function loadByUrl(page: Page, context: BrowserContext) {
  await context.addCookies([
    { name: "session", value: "s3cret", url: imageHost },
  ]);
  await serveImages(context);
  await page.goto("/");
  await loadViaUrl(page, typedUrl);
  await expect(page.getByLabel(canvasLabel.en)).toBeVisible();
}

test("url: the only request that leaves the app is one plain GET to the typed address, through export", async ({
  page,
  context,
}) => {
  const log = record(context, page);
  await loadByUrl(page, context);
  const origin = new URL(page.url()).origin;

  const exported: Buffer[] = [];
  await exportMarked(page, exported, `${URL_NAME}-redacted.png`);
  await page.waitForTimeout(1000);
  await page.goto("about:blank");

  expect(context.serviceWorkers()).toEqual([]);
  const marks = [...original, ...fingerprints(exported[0] ?? png)];
  expect(urlProblems(await log.settled(), origin, marks)).toEqual([]);
  expect(log.sockets).toEqual([]);
});

// Each control makes the one request that deviates in exactly one way, with no URL load around
// it, and must raise exactly the problem it is named for.
const urlControls: Record<string, { send: string; problem: string }> = {
  "a second request to another host": {
    send: `fetch("${imageHost}/photos/${URL_NAME}.png?v=1", { mode: "no-cors" }).then(() => fetch("https://beacon.example.test/", { mode: "no-cors" }))`,
    problem: "request to another address: https://beacon.example.test/",
  },
  "a second request to the typed host": {
    send: `fetch("${typedUrl}", { mode: "no-cors" }).then(() => fetch("${imageHost}/other.png", { mode: "no-cors" }))`,
    problem: `request to another address: ${imageHost}/other.png`,
  },
  "a repeat of the typed address": {
    send: `fetch("${typedUrl}", { mode: "no-cors" }).then(() => fetch("${typedUrl}", { mode: "no-cors" }))`,
    problem: "typed address requested 2 times",
  },
  "a POST to the typed address": {
    send: `fetch("${typedUrl}", { method: "POST", mode: "no-cors" })`,
    problem: "typed address not a GET",
  },
  "a referrer sent to the typed host": {
    send: `fetch("${typedUrl}", { referrer: location.href, referrerPolicy: "unsafe-url", mode: "no-cors" })`,
    problem: "referer header sent",
  },
};

for (const [label, { send, problem }] of Object.entries(urlControls)) {
  test(`the URL check catches ${label}`, async ({ page, context }) => {
    const log = record(context, page);
    await context.addCookies([
      { name: "session", value: "s3cret", url: imageHost },
    ]);
    await serveImages(context);
    await page.goto("/");
    const origin = new URL(page.url()).origin;

    await page.evaluate(`${send}.catch(() => {})`);
    await page.waitForTimeout(500);

    expect(urlProblems(await log.settled(), origin)).toEqual([problem]);
  });
}

// A fulfilled route never reaches the network stack that attaches cookies, so a Cookie header
// cannot be seen here. The fixture answers with a wildcard Access-Control-Allow-Origin, which
// the browser refuses for a request that carries credentials: a loader that sent cookies
// would fail to load in the test above, and this shows the fixture tells the two apart.
test("the URL fixture refuses a credentialed request and accepts one without credentials", async ({
  page,
  context,
}) => {
  await serveImages(context);
  await page.goto("/");
  const outcome = (credentials: string) =>
    page.evaluate(
      (init) =>
        fetch(init.url, { credentials: init.credentials as RequestCredentials })
          .then(() => "loaded")
          .catch(() => "blocked"),
      { url: typedUrl, credentials },
    );
  expect(await outcome("include")).toBe("blocked");
  expect(await outcome("omit")).toBe("loaded");
});

test("running detection sends no image data anywhere: only same-origin GETs of the OCR assets", async ({
  page,
  context,
}) => {
  test.setTimeout(150_000);
  const log = record(context, page);
  await page.goto("/");
  const origin = new URL(page.url()).origin;
  await loadViaPicker(page, `${NAME}.png`, ocrPng);
  // Typed terms are searched on the device; they must not show up in any request either.
  await addTerm(page, typedSecret);
  await addTerm(page, "jane\\.[a-z]+", "Pattern (regex)");
  await expect(page.getByRole("list", { name: "Text to hide" })).toBeVisible();
  await findSecrets(page);
  await page.getByRole("button", { name: "Accept all" }).click();
  await page.waitForTimeout(1000);
  expect(await traces(page, context, [NAME, typedSecret])).toEqual([]);
  await page.goto("about:blank");

  // The OCR files were fetched, so the run really happened; and none of it carried the image.
  const urls = (await log.settled()).map(
    (request) => new URL(request.url).pathname,
  );
  for (const file of [
    /\/assets\/ocr\/ocr-worker-[\w-]+\.js$/,
    /\/assets\/ocr\/[0-9a-f]{10}\/PP-OCRv6_small_det\.ort$/,
    /\/assets\/ocr\/[0-9a-f]{10}\/PP-OCRv6_small_rec\.ort$/,
    /\/assets\/ocr\/[0-9a-f]{10}\/ppocrv6_dict\.txt$/,
    /\/assets\/ocr\/[0-9a-f]{10}\/ort-wasm-simd-threaded\.wasm$/,
  ]) {
    expect(
      urls.some((path) => file.test(path)),
      String(file),
    ).toBe(true);
  }
  expect(context.serviceWorkers()).toEqual([]);
  await expectNothingLeft(log, origin, [ocrPng]);
  for (const request of await log.settled()) {
    const everything = [
      decodeURIComponent(request.url),
      JSON.stringify(request.headers),
      request.body?.toString("latin1") ?? "",
    ]
      .join("\n")
      .toLowerCase();
    expect(everything, request.url).not.toContain(typedSecret);
    expect(everything, request.url).not.toContain("jane");
  }
});

// The language and theme choices are what the app keeps, so the trace check has to accept them
// and still name anything else.
test("the trace check accepts the language and theme and catches anything else", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByLabel("Theme").selectOption("dark");
  await page.getByLabel("Language").selectOption("pt-BR");
  expect(await traces(page, context, [NAME])).toEqual([]);

  await context.addCookies([
    { name: "visit", value: "1", url: new URL(page.url()).origin },
  ]);
  await page.evaluate((name) => {
    localStorage.setItem("recent", name);
    sessionStorage.setItem("k", "v");
    indexedDB.open("history");
  }, NAME);
  await page.evaluate(() => caches.open("images"));
  await expect
    .poll(() => traces(page, context, [NAME]))
    .toEqual(
      expect.arrayContaining([
        "cookie visit",
        "localStorage key recent",
        `${NAME} in localStorage`,
        "sessionStorage is not empty",
        "database history",
        "cache images",
      ]),
    );
});

type Mark = (typeof original)[number];

const sample = original[0];
// Needs a + or / in the base64 form, or the two encodings are the same string.
const urlSafe = original.find((mark) => mark.base64url !== mark.base64);
if (!sample || !urlSafe) {
  throw new Error("The fixture has no window to build the controls from");
}

// Each request leaks one way; the check has to name that way, or it proves nothing.
const controls: Record<
  string,
  { reason: string; mark?: Mark; send: (mark: Mark) => string }
> = {
  "the input file name in the query": {
    reason: "file name in the URL",
    send: () => `fetch("/?name=${NAME}.png")`,
  },
  "the export file name in the query": {
    reason: "file name in the URL",
    send: () => `fetch("/?name=${NAME}-redacted.png")`,
  },
  "the bare file name stem in a header": {
    reason: "file name in the headers",
    send: () => `fetch("/", { headers: { "x-file": "${NAME}" } })`,
  },
  "the export file name in a header": {
    reason: "file name in the headers",
    send: () => `fetch("/", { headers: { "x-file": "${NAME}-redacted.png" } })`,
  },
  "base64 of the image in the query": {
    reason: "base64 in the URL",
    send: ({ base64 }) => `fetch("/?d=${encodeURIComponent(base64)}")`,
  },
  "base64url of the image in the query": {
    reason: "base64url in the URL",
    mark: urlSafe,
    send: ({ base64url }) => `fetch("/?d=${base64url}")`,
  },
  "hex of the image in the query": {
    reason: "hex in the URL",
    send: ({ hex }) => `fetch("/?d=${hex}")`,
  },
  "uppercase hex of the image in the query": {
    reason: "hex in the URL",
    send: ({ hex }) => `fetch("/?d=${hex.toUpperCase()}")`,
  },
  "base64 of the image in a header": {
    reason: "base64 in the headers",
    send: ({ base64 }) => `fetch("/", { headers: { "x-d": "${base64}" } })`,
  },
  "hex of the image in a header": {
    reason: "hex in the headers",
    send: ({ hex }) => `fetch("/", { headers: { "x-d": "${hex}" } })`,
  },
  "raw image bytes in a POST body": {
    reason: "raw bytes in the body",
    send: ({ base64 }) =>
      `fetch("/upload", { method: "POST", body: Uint8Array.from(atob("${base64}"), (c) => c.charCodeAt(0)) })`,
  },
  "base64 of the image in a POST body": {
    reason: "base64 in the body",
    send: ({ base64 }) =>
      `fetch("/upload", { method: "POST", body: "${base64}" })`,
  },
  "base64url of the image in a POST body": {
    reason: "base64url in the body",
    mark: urlSafe,
    send: ({ base64url }) =>
      `fetch("/upload", { method: "POST", body: "${base64url}" })`,
  },
  "hex of the image in a POST body": {
    reason: "hex in the body",
    send: ({ hex }) => `fetch("/upload", { method: "POST", body: "${hex}" })`,
  },
  "uppercase hex of the image in a POST body": {
    reason: "hex in the body",
    send: ({ hex }) =>
      `fetch("/upload", { method: "POST", body: "${hex.toUpperCase()}" })`,
  },
};

for (const [label, control] of Object.entries(controls)) {
  test(`the check catches ${label}`, async ({ page, context }) => {
    const log = record(context, page);
    await page.goto("/");
    await loadViaPicker(page, `${NAME}.png`);
    const origin = new URL(page.url()).origin;

    await page.evaluate(
      `${control.send(control.mark ?? sample)}.catch(() => {})`,
    );

    await expect
      .poll(async () =>
        (await log.settled()).map((request) => findLeak(request)),
      )
      .toContain(control.reason);
    await expect(expectNothingLeft(log, origin)).rejects.toThrow();
  });
}
