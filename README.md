# shotmask

**Website:** [mask.mcpic.app](https://mask.mcpic.app)

<p><a href="https://github.com/icaromol/mcpic"><img src="https://raw.githubusercontent.com/icaromol/mcpic/main/brand/icon-48.png" alt="mcpic" width="20" height="20"></a> Part of <a href="https://github.com/icaromol/mcpic">mcpic</a>, free image tools for AI agents.</p>

[mcpic](https://github.com/icaromol/mcpic) is a set of free image tools for AI agents, served by one MCP server, `@mcpic/mcp`. Each engine has its own package. This one, `@mcpic/mask`, provides `redact`; the others are `blur`, `vectorize` (from the svgify engine) and `logokit`. These names take effect with the next releases: the published server still lists the previous names.

Hide secrets in screenshots. Load an image, let shotmask find the passwords, keys and text you want hidden, cover them, download the result. Free, no account, no watermark. Your image stays on your device. Loading by URL is fetched by your browser straight from the image's own server (see Privacy).

> **Review before you share.** mask can miss text and cover the wrong place, and no tool finds everything. You have to review the whole image yourself before you share it.
>
> The web app works in the browser. Built: loading by file, drag and drop, paste and URL; OCR and rules detection with review of every box; your own words and patterns; solid, label, hatch, replacement text, pixelate and blur covers; export to PNG, JPG and WebP. The MCP tool is in the package (see [MCP tool](#mcp-tool)). Not built: any visit counting. The plan is in [docs/product/backlog.md](docs/product/backlog.md), the decisions in [docs/product/decisions.md](docs/product/decisions.md).

shotmask is a sister project of [Blur My Image](https://github.com/icaromol/blur-my-image-online-and-free). Blurring is not redaction: blurred or pixelated text can often be recovered. shotmask exists to do the job properly, with covers that remove the original pixels.

## What it does

One job, four steps.

**1. Load an image**, the same four ways as Blur My Image: file picker, drag and drop, paste (`Ctrl/Cmd+V`) and URL. A URL must start with `https://`; your browser fetches it directly from the image's own server (no proxy), so it works only when that server allows it with CORS. Otherwise save the file and load it with the picker, drop or paste. Loads are limited to 20 seconds and 50 MB. Accepted formats are whatever your browser can decode: PNG, JPEG, WebP, GIF (first frame), AVIF and BMP.

**2. Find what to hide.** The app reads the text in the image (OCR) and marks:

- **Passwords and secrets**: API keys and tokens with known prefixes, high-entropy strings, `password=` / `senha:` lines, JWTs, private keys, connection strings, card numbers (checked with Luhn).
- **Text you want hidden**: type or paste words, phrases or patterns (regex); the app finds every occurrence in the image.
- **Other common personal data**: e-mail addresses, phone numbers, CPF/CNPJ (check digits validated), IBAN, IP addresses. Each category switches on and off.
- **Manual marks**: draw a rectangle where the OCR missed something, or remove a mark that should not be there. You review and confirm every box before export.

**3. Add the cover.** Each marked region gets a cover, chosen per region or for all of them.

| Cover | What it is | Note |
| --- | --- | --- |
| **Solid box** (black, white or a colour) | Opaque rectangle on top | Default. Real redaction: the original pixels are gone |
| **Label bar** | Solid box with a label ("REDACTED", "PASSWORD", free text) | Text is fitted to one line in the box, black or white for contrast; a box too small to read gets the bar without text |
| **Replacement text** | Erases and writes fake text fitted to the box (`••••••••`, `hunter2`) | The box is overwritten first, then the text is drawn over it at a size taken from the region height and shrunk to fit its width; a box too small to read gets the opaque box without text |
| **Stripes / hatch** | Opaque diagonal stripes in the chosen colour and black or white | Every pixel is overwritten; cosmetic only, as safe as the box |
| **Pixelate / blur** | The Blur My Image effects | **Not redaction**: the app warns, and it is never the default. Pixelate averages blocks and blur is a gaussian-like blur (three box passes); both use only the region's own pixels at original resolution, with one strength per region (5 to 100% of the region's shorter side) |

More cover types become new backlog items; none of the five above is dropped.

**4. Export** at the original resolution as PNG, JPG/JPEG or WebP, named `<name>-redacted.<ext>`. The cover is written **into the pixels** (the region is overwritten before encoding), never kept as a layer. No EXIF.

## Privacy

- **Everything runs in your browser.** OCR and the detection rules run on your device (WebAssembly). Once an image is loaded, by file, drag and drop, paste or URL, it is never uploaded and nothing is stored on a server.
- **Loading by URL is a direct fetch.** Your browser requests the image from the image's own server, with no cookies and no referrer, and follows a redirect from that server if it sends one (the final address must be `https:`). There is no proxy and no shotmask server involved. That server sees the request: the URL, this site's origin and your IP address, like any link you open. Use a file for anything whose address is private. The app says this next to the field.
- **What this changes in the CSP.** URL loading needs `connect-src 'self' https:`, so the CSP no longer stops a script in the app's own bundle from sending data to an https server. The privacy end-to-end test is the guard: it fails on any request that carries the image, and on any request in a URL load other than the one GET to the typed address (and its redirects).
- No analytics cookies: the app sets no cookies at all and keeps only your language and theme choice in `localStorage`, never the image, its name or the words you type to hide (an end-to-end test checks it). If visits are counted on the hosted site, the text will say exactly what is counted; the image and what you did with it will not be part of it.
- **Honest claims.** The app only states what is tested. The network check (no request carries the image; for URL loading, the only request is the single GET of the typed address and its redirects) is an end-to-end test, `e2e/privacy.spec.ts`, and it also covers a detection run and the cookie and storage claim.
- **Detection is not a guarantee.** OCR makes mistakes. The app shows every box for review, puts a "Review before you share" notice next to the download button (the notice itself asks for no extra click), and never says "100% safe" or promises a guarantee; a test checks the texts in both languages.

## How it works

```
image ──► ImageBitmap ──► OCR (WASM, in a worker) ──► text boxes
                                  │
                       rules + your list ──► marked regions ──► manual review
                                                                      │
                      cover drawn on canvas (pixels overwritten) ◄────┘ ──► encoder ──► download
```

- Same model as Blur My Image: the original image plus a list of operations (region + cover), rendered once at export.
- **OCR is loaded on demand**, only after you give an image and ask for detection, with a progress bar of the bytes downloaded, outside the initial bundle and the initial JS budget. Nothing of it is requested, preloaded or prefetched before that. It is [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) PP-OCRv6 small, run by `ppu-paddle-ocr` on `onnxruntime-web` (WebAssembly) in a Web Worker. The two models, the dictionary and the wasm are about 46 MB the first time (the wasm is compressed in transit), and the browser keeps them as immutable files. They are served from the same domain as the app under `/assets/ocr/`, with their licences and notices beside them, never from a third-party CDN.
- **One model for every language it reads:** there is no language to pick. Node and the browser use the same models and the same text normalization.
- Detection rules live in a pure, tested module (regex, entropy, Luhn, CPF/CNPJ check digits), informed by mature secret scanners (gitleaks, detect-secrets) instead of rewriting what a library already has.
- Large images follow the same canvas and `MAX_TEXTURE_SIZE` limit rule, with a warning.
- Interface languages: English and Brazilian Portuguese from the start.

## Run with Docker

Self-host the same static build the hosted site serves. The image is the Vite build behind an unprivileged nginx (non-root user, port 8080). It only serves static files: its nginx config has no proxy, upstream or other server logic (a test checks that); the OCR models are served from `/assets/ocr/` inside the image.

```sh
docker build -t shotmask .
docker run --rm -p 8080:8080 shotmask
```

Then open `http://localhost:8080`. The container sends the same security headers as the hosted site, including the strict CSP, generated at build time from `security-headers.ts`. It speaks plain HTTP. Outside localhost, put it behind your own HTTPS reverse proxy: browsers only allow some features, such as pasting from the clipboard, in a secure context.

## Out of scope

shotmask deals only with protecting confidential information in images. It is not a general image editor, and it does not edit or upload to anything.

## MCP tool

`@mcpic/mask/mcp` exports the `redact` tool definition for the mcpic MCP server. The tool hides, censors or masks secrets in a local screenshot. It takes the absolute path of a local image, runs OCR and the same detection rules in Node, covers what it finds in the pixels and writes a new file, `<name>-redacted` next to the image or `output_path`. It never overwrites a file unless asked, writes nothing when it finds nothing, and answers with categories and positions, not the text. The OCR language data ships in the package, so nothing is sent over the network.

## React editor

`@mcpic/mask/react` exports `MaskEditor`, the editor of the web app without the site's header and landing page, to drop into a page or an iframe. `react` and `react-dom` (19) are peer dependencies; the package's own dependencies stay external, so your bundler supplies them.

```tsx
import { MaskEditor } from "@mcpic/mask/react";
import "@mcpic/mask/react/style.css";

<MaskEditor ocrBase="/ocr" />;
```

All props are optional: `header` (nothing by default), `landing` (a function that receives `onLoad` and returns the screen shown until an image is loaded; the default is the image input) and `ocrBase` (the URL where you serve the OCR files, absolute or relative to the page; `/ocr` by default; each editor reads from its own), plus `locale` and `linkErrorMessage`, below. The stylesheet only styles what is inside the `.mask-editor` element, and it carries its own colours and font. Add the `dark` class to `<html>` for the dark look.

With more than one editor on a page, a paste, a drop and the undo, redo and delete shortcuts act on the editor they happen in. On the blank page (`body`) they count only when there is a single editor, and on your own content they are left to you.

Two props set the text of one editor, so two editors on a page can differ:

- `locale`: `"en"` or `"pt-BR"`. It sets `lang` on that editor and leaves the page's `lang` and title and the saved choice alone. The English text shows until the Portuguese file loads, and stays if it can't. Without it the editor follows the page's language, which in a host page is English.
- `linkErrorMessage`: shown instead of the message for a link the browser can't fetch (a blocked server, CORS or no network), for example to tell people to download the file and open it. It is used as given in every language. The other link errors keep their own messages.

```tsx
<MaskEditor locale="pt-BR" linkErrorMessage="Baixe o arquivo e abra ele aqui." />
```

The OCR models and the wasm runtime are too big to ship inside the component, so you serve them yourself, from the same origin as the page, at the `ocrBase` URL. Copy these four files there:

- `PP-OCRv6_small_det.ort`, `PP-OCRv6_small_rec.ort` and `ppocrv6_dict.txt` from `node_modules/@mcpic/mask/dist-core/ocr/models/`;
- `ort-wasm-simd-threaded.wasm` from onnxruntime-web, which the package depends on under the name `onnxruntime-node`. It is not always at the root of your `node_modules` (pnpm keeps it out), so ask Node for its path, from your project folder:

  ```sh
  node -p "require('node:module').createRequire(require.resolve('@mcpic/mask/react')).resolve('onnxruntime-node/ort-wasm-simd-threaded.wasm')"
  ```

The OCR runs in a worker that the package ships as its own file, found through `new URL(..., import.meta.url)`, so your bundler has to keep that file next to the code that asks for it. The page needs a CSP at least this open: `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self'`, `style-src 'self'`, `img-src 'self' blob: data:`, `connect-src 'self' https:` and `font-src 'self'`. `connect-src https:` is for loading an image by URL: the browser asks the image's own server directly, with no proxy, so it works only when that server allows it with CORS.

### Size of the app

The React UI replaced the Vue one, and React's runtime is most of the difference. Brotli sizes of what `pnpm size` measures, before (Vue) and after (React), with the limit now in `package.json`:

| Budget | Before (Vue) | After (React) | Limit |
| --- | --- | --- | --- |
| Landing first load JS, en | 47.78 kB | 69.79 kB | 70 kB |
| Landing first load JS, pt-BR | 53.67 kB | 75.5 kB | 76 kB |
| Editor first load JS, pt-BR | 65.1 kB | 85.88 kB | 86.5 kB |
| Detection code (on demand) | 3.6 kB | 3.63 kB | 3.7 kB |
| URL address field (on demand) | 1.56 kB | 1.42 kB | 1.8 kB |
| Term matching, RE2 (on demand) | 40.61 kB | 40.61 kB | 41 kB |
| All JS | 110.87 kB | 131.54 kB | 195 kB |
| OCR client (on demand) | 0.77 kB | 0.81 kB | 0.87 kB |
| OCR worker (on demand) | 53.37 kB | 53.37 kB | 56 kB |
| OCR wasm runtime (on demand) | 2.45 MB | 2.45 MB | 2.58 MB |

Later editor bug fixes took the editor first load to 86.16 kB and the OCR client to 0.84 kB, so those two limits were raised.

## License

[AGPL-3.0-or-later](LICENSE)
