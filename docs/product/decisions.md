# Decisions

Newest first. Each decision says what was decided, why, who decided and what it affects. Product scope decisions are the maintainer's. "Direct from the maintainer" means they answered directly; "default in force" means they did not answer and the stated default applies. No default cuts scope.

## Open questions

None open.

## Decided

### D-021 — The MCP may receive the path of a local image; license is AGPL (2026-12-23)
Direct from the maintainer. Supersedes the "never an image" part of D-006: the mcpic MCP runs on the user's machine, reads the file from a local path, writes the masked copy and returns its path. Nothing is sent over the network by the tool. The license changes from MIT (D-004) to AGPL-3.0-or-later for new versions. Affects SM-044.

### D-020 — Initial JS budget grows provisionally; split the chunk before more cover types
Recorded 2026-12-07 from the orchestrator's plan; the maintainer can change it. The Initial JS limit (brotli) moved 46 kB, 46.8 kB, 47.5 kB (SM-030), 49.7 kB (SM-024), 50.8 kB (SM-031), each time with the measurement in the PR; the final budget belongs to SM-042. Before more cover types (SM-032 to SM-035) the initial chunk is split structurally (lazy `LandingPage`, separate editor chunk, `size-limit` glob adjusted to measure the real first load) instead of raising the limit again. A lazy panel alone does not help, because Vue and vue-i18n move to a shared chunk the `index-*` glob does not count. No scope is cut. Affects SM-032 to SM-035 and SM-042.

### D-019 — OCR assets and CSP
Orchestrator decision under the standing authorization of SHO-86, 2026-12-07. OCR runs in a Web Worker with PaddleOCR (`ppu-paddle-ocr` on `onnxruntime-web`), the PP-OCRv6 small models, the dictionary and the wasm runtime served from the app's own origin (`dist/assets/ocr/`, content-hashed, immutable cache); the worker is always given the files as bytes it fetched itself, and there is no CDN fallback. The only CSP change is `'wasm-unsafe-eval'` in `script-src` (needed to compile the wasm runtime; it does not allow `eval`). The privacy network test stays strict. Affects SM-020, SM-024, SM-025.

### D-018 — Dockerfile and portable Node entry are in v1 (Q-011)
Direct from the maintainer, 2026-12-07 (SHO-86): the Dockerfile enters v1, as in Blur My Image. It serves the same static build; it adds no server logic and no telemetry. Resolves Q-011. Affects SM-046.

### D-017 — URL loading is a direct browser fetch, no proxy (Q-009)
Decided under the maintainer's standing authorization (SHO-86: choose the safest option that keeps "the image never leaves the device"), 2026-12-07. The browser fetches the image itself and only from servers that allow it with CORS; there is no proxy, because a proxy is the one place an image could touch a server and it brings SSRF risk. A URL the server does not allow by CORS shows a clear message that suggests saving the file and loading it. Resolves Q-009. Affects SM-040.

### D-016 — Editor UI/UX mirrors Blur My Image
Direct from the maintainer, 2026-12-04 (SHO-74). The editor workspace uses the same shell, control patterns and visual identity as Blur My Image, with shotmask's own tools: mark regions, undo/redo, solid cover and export. The shell is the header, a left controls sidebar and an image stage; controls are grouped panels, segmented buttons, sliders and a primary action. The tools stay shotmask's own; nothing from Blur My Image's brush/spray/eraser/effect model is copied. The landing page is already SM-049; this covers the screen after an image is loaded. Nothing is cut or postponed. Affects SM-050 and SM-051. Status: implemented and merged to `main` (`820d637`, PR #19); SM-050 and SM-051 are `Done`.

### D-015 — Logo placement and the reserved app icon
Direct from the maintainer, 2026-12-02. The horizontal logo goes in the topbar; the vertical logo goes at the closing of the landing; `shotmask_logo_icon_white.png` is reserved for the PWA/app icon. Affects SM-047, SM-048 and SM-049.

### D-014 — Landing is client-rendered Vue with en + pt-BR i18n
Direct from the maintainer, 2026-12-02. The landing is rendered by Vue components with i18n in en and pt-BR, client-rendered. SEO and prerender stay as a follow-up; they do not cut the request. Affects SM-049.

### D-013 — Build the landing now, at the root of `shotmask.vercel.app`
Direct from the maintainer, 2026-12-02. The landing is built now, at the root of `shotmask.vercel.app`, using the Blur My Image landing page as the template. The public URL already exists, so SM-043 no longer waits for it; what remains of SM-043 is the link from Blur My Image (another repo, needs the maintainer). Affects SM-043 and SM-049.

### D-012 — Export with zero regions needs no confirmation
Direct from the maintainer, 2026-11-29. With zero regions the export runs without a confirmation step; the notice says nothing was covered. There is nothing to confirm when there are no boxes. Affects SM-013.

### D-011 — Manual language switch saved in `localStorage`
Default chosen, 2026-11-29 (the maintainer can change it): when the user switches language by hand, the choice is saved in `localStorage` and restored on the next visit. The Reviewer noted this in SM-004; it is not new scope. Affects SM-004.

### D-010 — JPEG and WebP quality 0.92
Default chosen, 2026-11-29 (the maintainer can change it): JPEG and WebP export at quality 0.92; PNG stays lossless. The Reviewer noted this in SM-013; it is not new scope. Affects SM-013.

### D-009 — Agent files live in the repository
Decided by the maintainer, 2026-11-28. The agent configuration files (instructions and skills for coding agents) are committed to this repository, as in Blur My Image. They are added in a separate task from the product docs.

### D-008 — Link from Blur My Image waits for a public URL
Direct from the maintainer, 2026-11-28. The "Blur is not redaction" section of Blur My Image links to shotmask only when shotmask has a public URL. Affects SM-043.

### D-007 — Repo, Vercel and domain
Direct from the maintainer, 2026-11-28. The repo came after the name. The Vercel project goes in the same team as Blur My Image with the same rules. No domain is bought without the maintainer. Affects SM-003.

### D-006 — MCP is in the plan, as a layer after the web app
Direct from the maintainer, 2026-11-28. MCP: yes, built after the web app works end to end. It only exposes text and rules logic, never an image. It stays in the plan; it is not a cut. Affects SM-044.

### D-005 — Browser only, no server
Direct from the maintainer, 2026-11-28. Detection and cover run only in the browser. No server for OCR.

### D-004 — Name, repo and license
Direct from the maintainer, 2026-11-28. Name: **shotmask**. Repo `icaromol/shotmask`, public, **MIT**.

### D-003 — Cover types
Default in force, 2026-11-28 (no answer from the maintainer): all five covers of the spec (solid box, label bar, replacement text, stripes/hatch, pixelate/blur with warning). New types become new items (SM-035).

### D-002 — OCR languages
Default in force, 2026-11-28 (no answer from the maintainer): English and Portuguese in the first version. More languages are new items, not a cut.

### D-001 — OCR size and loading
Direct from the maintainer, 2026-11-28. OCR on demand, light model first, then measure accuracy. Affects SM-020, SM-025 and the JS budget.
