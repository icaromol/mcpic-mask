# Backlog

Single source of truth for work items. Layers set the **build order, not scope**: everything in the README enters v1. Statuses: `Idea`, `Ready`, `In progress`, `Review` (committed on a branch), `Done` (merged to `main`), `Blocked`. Decisions in [decisions.md](decisions.md), state in [status.md](status.md).

Last synced: 2026-12-07 (after PR #29).

## Layer 0: repo and foundation

| ID | Item | Lane | Status | Depends on |
| --- | --- | --- | --- | --- |
| SM-001 | Repo, LICENSE, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY, issue and PR templates, Conventional Commits check, release-please, Dependabot: all on `main` (`a8d8fca`; CI, release-please and Dependabot passed). Ruleset on `main` applied and active (2026-11-29) | git + quality | Done | |
| SM-002 | Skeleton: Vite + Vue + TS strict + Biome + pnpm (clean frozen install) + `size-limit` + CI. On `main` (`6096d0b`), CI green | quality | Done | SM-001 |
| SM-003 | Vercel project in the Blur My Image team: Git integration, Ignored Build Step, fork protection, headers and CSP. No domain purchase. Project `shotmask` (`shotmask.vercel.app`, Git integration on `main`, Ignored Build Step `test ! -f package.json`, fork protection on, no domain). Headers and CSP on `main` (`cc729bb`), CI green, the 8 headers confirmed in production | server | Done | SM-002 |
| SM-004 | i18n en and pt-BR from the start. On `main` (`c42b23c`), CI green | ui | Done | SM-002 |

## Layer 1: minimal end to end (no OCR)

Load an image, mark a rectangle by hand, solid-box cover, export PNG.

| ID | Item | Lane | Status | Depends on |
| --- | --- | --- | --- | --- |
| SM-010 | Input: file, drag and drop, paste. Merged to `main` (`dee0c8b`), PR #4 merged | ui | Done | SM-002, SM-004 |
| SM-011 | Operations list (region + cover), undo/redo. Merged to `main` (`55c9016`, PR #7), released in `v0.3.0` (`4da8fa5`) | ui | Done | SM-010 |
| SM-012 | Solid-box cover written into the pixels. Merged to `main` (`de2c25f`, PR #11), released in `v0.4.0` (`7cb8a42`) | ui | Done | SM-011 |
| SM-013 | Export PNG/JPG/WebP, no EXIF. Merged on the SM-012 branch (`9898d8d`, PR #13), reached `main` in PR #11 (`de2c25f`), released in `v0.4.0` (`7cb8a42`) | ui | Done | SM-012 |
| SM-014 | e2e, a11y and network test (nothing leaves the browser). Merged to `main` (`c5dcac6`, PR #22) on top of PR #19 (`820d637`): load/mark/cover/export, axe in `en`/`pt-BR`, the network test for file, drop and paste (with 15 control cases proving the detector can fail), and a keyboard-only path that marks, moves, resizes, deletes and undoes regions. CI runs on every pull request and on `main` | quality | Done | SM-013 |

## Layer 2: detection

| ID | Item | Lane | Status | Depends on |
| --- | --- | --- | --- | --- |
| SM-020 | OCR in a worker, loaded on demand, outside the initial budget; light model first (D-001, D-002). The model file is served from the app's own domain, no third-party CDN. Merged to `main` (`e6bcb21`, PR #23): the OCR in a worker (now PaddleOCR PP-OCRv6 small on `onnxruntime-web`, self-hosted), `wasm-unsafe-eval` added to `script-src`, abort-safe serialised engine, e2e on the production bundle plus a harness page. Wired into the UI by SM-024 (PR #27) | ui | Done | Layer 1 |
| SM-021 | Pure rules module: secrets, tokens, keys, Luhn, entropy, `password=` / `senha:`. Merged to `main` (`2d0002b`, PR #6), released in `v0.2.0` (`c8a9b59`); the Reviewer approved it in BLU-350 | ui | Done | SM-002 |
| SM-022 | User-typed text to hide (words, phrases, regex) | ui | Idea | SM-020 |
| SM-023 | Personal data (e-mail, phone, CPF/CNPJ, IBAN, IP), toggle per category | ui | Idea | SM-021 |
| SM-024 | Review: show boxes, accept, remove, add by hand. Also wires OCR and the SM-021 rules into the UI (run, progress, cancel, error) and adds the `dist/assets/ocr/engine-*.js` size budget and the worker-dispose follow-up from the SM-020 review. Merged to `main` (`928c551`, PR #27): a Detection panel runs OCR and the rules on demand (progress, cancel, error), shows the proposals as pending boxes outside the operations list, accept or dismiss one or all, add by hand as before; export is blocked while a run is in progress and while proposals are pending; the OCR worker is terminated after 60 s idle; `dist/assets/ocr/engine-*.js` budget added (8 kB). Not done (nice-to-have): undoing an accept does not restore the proposal | ui | Done | SM-020 |
| SM-025 | Test corpus with fake secrets and accuracy measurement | quality | Idea | SM-020 |

## Layer 3: cover types (can run alongside Layer 2 once SM-011 exists)

| ID | Item | Lane | Status | Depends on |
| --- | --- | --- | --- | --- |
| SM-030 | Solid-box colours; cover per region or for all. Merged to `main` (`f8ab67b`, PR #26): `CoverPanel` with Black, White and Custom colour, a per-region choice and "Apply to all regions" as one undo step; render and export unchanged | ui | Done | SM-011 |
| SM-031 | Label bar (free label). Merged to `main` (`9598b78`, PR #29): `Cover` is a union of `solid` and `label`, the text is written into the pixels over an opaque bar at original resolution, same render for preview and export; accepted detection proposals use the cover set in the panel | ui | Done | SM-030 |
| SM-032 | Replacement text of the same size | ui | Idea | SM-030 |
| SM-033 | Stripes / hatch | ui | Idea | SM-030 |
| SM-034 | Pixelate and blur with a "not redaction" warning (reuse the Blur My Image effects) | ui | Idea | SM-030 |
| SM-035 | New cover types the maintainer asks for (D-003) | ui | Idea | SM-030 |

## Layer 4: polish and distribution

| ID | Item | Lane | Status | Depends on |
| --- | --- | --- | --- | --- |
| SM-040 | URL input: direct browser fetch with CORS, no proxy (D-017) | server | Idea | Layer 1 |
| SM-041 | "Review before sharing" notice and tested privacy text | ui + marketing | Idea | SM-024 |
| SM-042 | Light/dark theme, keyboard shortcuts with focus, final JS budget | ui | Idea | Layer 3 |
| SM-043 | Link from Blur My Image's "Blur is not redaction" section to shotmask. Merged in the Blur My Image repo (`255cece`, PR #69, BLU-644): the section links to `https://shotmask.vercel.app/` in `en` and `pt-BR` (D-008, D-013) | marketing | Done | SM-003, SM-049 |
| SM-044 | MCP that takes a local image path (D-021), part of the single mcpic MCP | server | Idea | Layers 1 to 3 working end to end |
| SM-045 | Analytics only on the hosted site, with true text | server + ui | Idea | SM-003 |
| SM-046 | Dockerfile and portable Node entry. In v1 (D-018) | server | Idea | SM-003 |
| SM-047 | Favicon set: copy the 7 files from `smask_logos/favicon/` into `public/` and declare the 6 head elements once in `index.html` (D-013). Merged to `main` (`df29b15`, PR #9) | ui | Done | SM-002 |
| SM-048 | Brand system and app topbar: palette tokens from the kit, `system-ui`/`ui-monospace` fonts, spacing, light/dark theme (`theme-init.js` + persisted `ThemeSelect`), light/dark horizontal logo in the topbar with accessible name "shotmask", GitHub link (D-013, D-015). Merged to `main` (`df29b15`, PR #9) | ui | Done | SM-002 |
| SM-049 | Landing page at the root of `shotmask.vercel.app`, built from the Blur My Image LP as a template: the app embedded in the hero, the LP sections adapted to shotmask (at a glance, how it works, covers, privacy, "Blur is not redaction", FAQ, closing, footer), vertical logo at the closing, copy in en and pt-BR (D-013, D-014, D-015). Merged to `main` (`df29b15`, PR #9); refined in PR #16 (`e49045a`), copy, sections and design aligned with Blur My Image, released in `v0.5.0` (PR #17 merged in `f2e0ba6`) | ui + marketing | Done | SM-047, SM-048, SM-010 |
| SM-050 | Editor workspace shell and control panels mirroring Blur My Image: when an image is loaded, a two-column layout (300px controls sidebar + image stage) at 900px and above, stage-first single column below; `EditorHeader` kept as the topbar; controls grouped as Blur My Image-style `fieldset.group` panels (Image, Regions, Cover, Export); full-viewport drag overlay; shared control utilities ported from the Blur My Image stylesheet; copy in en and pt-BR; no unbuilt tool announced (D-016). Merged to `main` (`820d637`, PR #19), CI green | ui | Done | SM-012, SM-013, SM-048, SM-049 |
| SM-051 | e2e for the editor workspace shell: asserts the two-column layout on desktop and the stage-first order on mobile, and that the load, mark, export and privacy paths still pass after the restyle. Merged to `main` (`820d637`, PR #19), CI green | quality | Done | SM-050 |

## Acceptance criteria (Ready and Review items)

Source: README. Each item also meets the Definition of Done (`pnpm check` and `pnpm test` pass, strings in `en` and `pt-BR`, `status.md` entry).

### SM-010 Input (M)
As a user I want to load an image by file picker, drag and drop or paste so that I can start without an account.
- [ ] File picker, drop on the page and `Ctrl/Cmd+V` each load an image into one `ImageBitmap`.
- [ ] Accepts what the browser decodes: PNG, JPEG, WebP, GIF (first frame), AVIF, BMP. A non-image or undecodable file shows a clear error in both locales and leaves the app usable.
- [ ] Image larger than `MAX_TEXTURE_SIZE` shows a warning (README, "How it works").
- [ ] Nothing is uploaded or stored on a server; the original file name is kept for export.
- [ ] URL input is not part of this item (SM-040).
- [ ] Keyboard-operable picker; drop zone has an accessible name.
- [ ] Unit tests for the loader; the loaded image is visible on screen.

### SM-011 Operations list and undo/redo (M)
As a user I want to mark regions and undo mistakes so that I control what is covered.
- [ ] State is the original image plus a list of operations (region + cover), nothing else (README, "How it works").
- [ ] Draw a rectangle by hand; select, move, resize and delete a region.
- [ ] Undo and redo for add, move, resize and delete, with `Ctrl/Cmd+Z` and `Ctrl/Cmd+Shift+Z` plus visible buttons.
- [ ] Regions use image pixel coordinates, independent of zoom or screen size.
- [ ] Pure operations module with unit tests; Playwright path for draw and undo.

### SM-012 Solid-box cover into the pixels (M)
As a user I want a solid box that really removes the original pixels so that the secret is unrecoverable.
- [ ] Default cover is solid box; black, white or a chosen colour, fully opaque.
- [ ] Render overwrites the region pixels on a canvas at original resolution, no layer kept.
- [ ] Test reads pixels back and confirms every pixel in the region equals the cover colour, with no trace of the original.
- [ ] The preview uses the same render as export.

### SM-013 Export (M)
As a user I want to download the result as PNG, JPG or WebP so that I can share it.
- [ ] Export at original resolution as PNG, JPG/JPEG or WebP, named `<name>-redacted.<ext>`.
- [ ] Output has no EXIF or other metadata (test inspects the bytes).
- [ ] JPEG and WebP quality 0.92 by default (D-010); PNG lossless. Adjustable later without scope change.
- [ ] Export is enabled only after the user confirms the marked regions. The confirmation comes from README line 20, "You review and confirm every box before export"; the full review UI is SM-024, here a confirm step on manual marks.
- [ ] Zero regions: export runs without a confirmation step and the notice says nothing was covered (D-012).

### SM-014 e2e, a11y and network test (M)
As the maintainer I want tests that prove the privacy claims so that the README only says what is tested.
- [ ] Playwright runs load, mark, cover, export on a fixture image in CI.
- [ ] Network test: no request carries the image or its bytes, for file, drop and paste (URL loading excluded).
- [ ] axe-core check with no serious or critical violations on the main screen, in `en` and `pt-BR`.
- [ ] Keyboard-only path through load, mark and export.
- [ ] Runs in CI on every pull request and on every push to `main`. A push trigger on every branch only runs the same checks twice per pull request commit, so it is not used.

### SM-021 Rules module (M)
As a user I want secrets recognised in OCR text so that they are marked for me.
- [ ] Pure module, no DOM, text in and matches out (offset, length, category, rule id).
- [ ] Rules: known-prefix API keys and tokens, high-entropy strings, `password=` / `senha:` lines, JWTs, private key blocks, connection strings, card numbers checked with Luhn.
- [ ] Rule set informed by gitleaks and detect-secrets patterns; the source of each pattern is noted in the module.
- [ ] Table-driven tests with fake secrets, true positives and look-alike negatives per rule; Luhn and entropy tested on edge cases.
- [ ] Personal-data rules (SM-023) are not part of this item.

### SM-030 Solid-box colours and per-region cover (M)
As a user I want to choose the solid box colour and set it per region or for all so that the cover fits the image.
- [ ] The solid box offers black, white and a chosen colour (README, "Add the cover"), fully opaque.
- [ ] The cover is set for one region or for all regions at once (README, "chosen per region or for all of them").
- [ ] Render still overwrites the region pixels at original resolution with no layer kept (SM-012), and the preview uses the same render as export.
- [ ] A pixel test reads the region back and confirms every pixel equals the chosen colour.
- [ ] The colour choice and the per-region/all control are keyboard-operable and have accessible names.
- [ ] Every new string is in `en` and `pt-BR`.
- [ ] `pnpm check`, `pnpm test`, `pnpm build` and `pnpm test:e2e` green.

### SM-047 Favicon set (S)
As a user I want the shotmask icon in the browser tab and on my home screen so that the app looks finished and identifiable.
- [ ] The 7 files from `smask_logos/favicon/` are in `public/`: `favicon.ico`, `favicon.svg`, `favicon-96x96.png`, `apple-touch-icon.png`, `web-app-manifest-192x192.png`, `web-app-manifest-512x512.png`, `site.webmanifest`.
- [ ] The 6 head elements are declared exactly once in `index.html`: the 4 icon links (svg, ico, apple-touch, 96x96), the apple title meta and the manifest link.
- [ ] `pnpm build` produces `dist/` with the 7 files at the root.
- [ ] `pnpm preview` serves `/favicon.svg`, `/favicon.ico` and `/site.webmanifest` with HTTP 200.
- [ ] No `Zone.Identifier` file appears in `git status`.

### SM-048 Brand system and app topbar (M)
As a user I want a consistent shotmask look in light and dark so that the app feels like the brand and stays readable.
- [ ] Palette tokens from the kit ported from the Blur My Image LP; fonts `system-ui` and `ui-monospace`; the same spacing scale.
- [ ] Light/dark theme with `theme-init.js` (applied before first paint) and a `ThemeSelect` whose choice persists across visits.
- [ ] Horizontal logo, light and dark variants, in the topbar, with the accessible name "shotmask"; a GitHub link next to it.
- [ ] `e2e/shell.spec.ts` passes.
- [ ] Logo assets are optimized and content-hashed.
- [ ] `pnpm check`, `pnpm test`, `pnpm build` and `pnpm test:e2e` green.

### SM-049 Landing page at the root (M)
As a visitor I want to understand shotmask and try it on the landing page so that I can see what it does before I use it.
- [ ] `/` renders in en and pt-BR.
- [ ] The topbar shows the logo.
- [ ] The app works in the hero: file, drop and paste plus preview.
- [ ] No unimplemented feature is announced as ready; it carries an "In development" / "Em desenvolvimento" label.
- [ ] An e2e test covers the landing.
- [ ] `pnpm check`, `pnpm test`, `pnpm build` and `pnpm test:e2e` green.

### SM-050 Editor workspace shell and control panels (M)
As a user I want the editor to look and work like Blur My Image so that shotmask feels like the same product family with its own tools.
- [ ] With an image loaded, `min-width: 900px` renders two columns: a 300px `aside.controls` on the left and `main.stage` on the right.
- [ ] Below 900px the layout is one column with the stage first and the controls after.
- [ ] With no image the current `LandingPage` stays; the editor shell renders only after an image is loaded.
- [ ] `EditorHeader` stays the topbar (logo, theme, language, GitHub); no regression of SM-048.
- [ ] Controls are `fieldset.group` panels: Image (`ImageInput` in compact mode), Regions (undo, redo, delete selected, region count, hint), Cover (the solid box shown as the current cover in a short line, no fake controls), Export (format select, confirmation checkbox, primary download button; reuse `ExportPanel` logic).
- [ ] Full-viewport drag overlay with i18n text while a file is dragged.
- [ ] Shared control utilities ported from the Blur My Image stylesheet: `.group`, `.group legend`, `.row`, `.grow`, `.segmented`, `.segmented .selected` / `[aria-pressed="true"]`, `.slider`, `button.primary`; the old `.editor` / `.operations` / `.toolbar` centering rules removed; the `--line` token and the 44px mobile touch target kept.
- [ ] Every new string is in `en` and `pt-BR`; existing `operations.*`, `export.*` and `input.*` keys are reused where they exist.
- [ ] No unbuilt tool or cover is announced as ready (SM-030..SM-035, SM-040 and SM-020..SM-025 stay out).
- [ ] `pnpm check`, `pnpm test`, `pnpm build` and `pnpm test:e2e` green.

### SM-051 e2e for the editor workspace shell (S)
As the maintainer I want e2e tests for the new shell so that the layout and the existing paths stay proven after the restyle.
- [ ] e2e asserts the two-column layout on desktop (900px and above).
- [ ] e2e asserts the stage-first order on mobile (below 900px).
- [ ] The load, mark, export and privacy paths still pass after the restyle.
- [ ] Runs in CI on every pull request and on every push to `main`. A push trigger on every branch only runs the same checks twice per pull request commit, so it is not used.

## Release note

- PR #26 (`f8ab67b`, SM-030), PR #27 (`928c551`, SM-024) and PR #29 (`9598b78`, SM-031) are merged to `main`; all three move to `Done`. PR #24 `release 0.7.0` (`e97a2b2`) is merged and covers SM-014 and SM-020.
- PR #20 `release 0.6.0` is merged to `main` (`ebeb625`); the release covers SM-050 and SM-051 from PR #19.
- PR #19 (`feat/sm-050-editor-shell`, `820d637`) is merged to `main`, CI green. It covers SM-050 (editor workspace shell) and SM-051 (e2e for the shell); both move to `Done`. It also adds `e2e/a11y.spec.ts`, `e2e/keyboard.spec.ts` and `e2e/privacy.spec.ts`; SM-014 stays `In progress` because keyboard-only marking and the every-push CI trigger are not on `main` (see the SM-014 gaps).
- PR #17 `release 0.5.0` is merged to `main` in `f2e0ba6`; the release covers the SM-049 landing refinement from PR #16 (`e49045a`).
- PR #16 (`feat/sm-075-landing`) is merged to `main` in `e49045a`; it refines the SM-049 landing (copy, sections and design aligned with Blur My Image). SM-049 stays `Done`.
- PR #10 `release 0.4.0` is merged to `main` in `7cb8a42`. The release covers SM-012 and SM-013: SM-012 merged in `de2c25f` (PR #11), and SM-013 merged on the SM-012 branch in `9898d8d` (PR #13) and reached `main` in PR #11. Both move to `Done`.
- PR #9 (`df29b15`) is merged to `main`. It covers SM-047, SM-048 and SM-049; all three move to `Done`.
- PR #8 `release 0.3.0` is merged to `main` in `4da8fa5`. The release covers SM-011 (`55c9016`, PR #7); SM-011 moves to `Done`.
- PR #5 `release 0.2.0` is merged to `main` in `c8a9b59`, and the tag `v0.2.0` was created on it. The release covers SM-010 (`dee0c8b`) and SM-021 (`2d0002b`, PR #6). No item changes beyond SM-021 to `Done`.

## Notes from review (no new scope)

From the reviewer. These are observations to settle in the items named, not new items.

- SM-011 (Reviewer in BLU-357, non-blocking, for the next pass on the item):
  - A region can shrink to 0×0 on resize and become unreachable; add a minimum size (`MIN_REGION_SIZE`) or a clamp.
  - The handle hit tolerance scales with the display and `hitTestHandle` returns `nw` first on a large image.
  - A click on a handle without dragging records a micro-resize in the history.
  - `@pointercancel` commits the cancelled gesture.

- `size-limit` budgets are provisional, not decided. The final JS budget is set in SM-042. Initial JS (brotli) has grown with each feature: 46 kB, then 46.8 kB, 47.5 kB (SM-030, PR #26), 49.7 kB (SM-024, PR #27) and 50.8 kB (SM-031, PR #29); All JS stays at 195 kB (about 57 kB used). Splitting the panel with `defineAsyncComponent` alone does not help: Vue and vue-i18n move to a shared chunk that the `index-*` glob does not count. Plan: before more cover types are added (SM-032 to SM-035), split the initial chunk structurally (lazy `LandingPage` and a separate editor chunk, with the `size-limit` glob adjusted so it measures the real first load) instead of raising the limit again.
- SM-024 nice-to-have not done: undoing an accept does not restore the proposal to the pending list.
- `engines.node` is `>=24` while CI runs Node 26. Align them when the Node version is next touched.
- `pnpm audit` in CI can turn `main` red on an upstream advisory. Decide whether it blocks or only warns; no change until then.
- `CONTRIBUTING.md:5` still says "spec stage"; update the wording once SM-010 is on `main`.
