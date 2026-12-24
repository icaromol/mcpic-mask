# Status

Updated: 2026-12-07

## Milestone: v1 (everything in the README)

SM-001, SM-002, SM-003, SM-004, SM-010, SM-011, SM-012, SM-013, SM-014, SM-020, SM-021, SM-024, SM-030, SM-031, SM-043, SM-047, SM-048, SM-049, SM-050 and SM-051 done (20 of 33). The repo is public under AGPL-3.0-or-later with `LICENSE`. These docs and the README are the first content.

## Now

SM-044: OCR and covers run in Node, and the package exports the `mask_redact` tool at `@mcpic/mask/mcp`, installable from Git. Waiting for review; the single mcpic server does not load it yet.

Layer 0 is done and on `main` (SM-001 `a8d8fca`, SM-002 `6096d0b`, SM-003 `cc729bb`, SM-004 `c42b23c`; CI, release-please and Dependabot passed; the `main` ruleset is applied and active). `shotmask.vercel.app` serves the shell in production with the 8 security headers.

Layer 1 and SM-021:

- SM-010 (image input) is `Done`: PR #4 merged to `main` (`dee0c8b`).
- SM-021 (rules module) is `Done`: PR #6 merged to `main` (`2d0002b`), released in `v0.2.0` (`c8a9b59`); the Reviewer approved it in BLU-350.
- SM-011 (operations list) is `Done`: PR #7 merged to `main` (`55c9016`), released in `v0.3.0` (`4da8fa5`). The Reviewer's non-blocking notes from the review are in the backlog.
- SM-012 (solid-box cover into the pixels) is `Done`: PR #11 merged to `main` (`de2c25f`), released in `v0.4.0` (`7cb8a42`).
- SM-013 (export) is `Done`: merged on the SM-012 branch (`9898d8d`, PR #13) and reached `main` in PR #11 (`de2c25f`), released in `v0.4.0` (`7cb8a42`).
- SM-014 (e2e, a11y and network test) is `Done`: PR #22 (`c5dcac6`) added keyboard region marking (`[`/`]` to select, arrows to move, Alt+arrows to resize, Shift for a coarse step, undo coalescing) and the tests that prove it, and the network test now covers file name, base64, base64url and hex in URLs, headers and bodies, with 15 control cases. The two gaps from PR #19 are closed; the push trigger for every branch was dropped (CI runs on pull requests and on `main`).
- SM-020 (OCR worker on demand) is `Done`: PR #23 (`e6bcb21`). SM-024 wires it into the UI.
- SM-030 (solid-box colours) is `Done`: PR #26 (`f8ab67b`).
- SM-024 (detection review UI) is `Done`: PR #27 (`928c551`). Not done, nice-to-have: undoing an accept does not restore the proposal.
- SM-031 (label bar) is `Done`: PR #29 (`9598b78`).
- Initial JS budget (brotli, provisional; the final budget belongs to SM-042): 46 kB, 46.8 kB, 47.5 kB, 49.7 kB, 50.8 kB. Plan: split the initial chunk structurally (lazy `LandingPage`, separate editor chunk, `size-limit` glob adjusted) before adding more cover types.

PR #19 (`feat/sm-050-editor-shell`, `820d637`) is merged to `main`, CI green. It covers SM-050 (editor workspace shell) and SM-051 (e2e for the shell); both are `Done`. It also adds the a11y, keyboard and privacy e2e specs on `main`.

PR #17 `release 0.5.0` is merged to `main` in `f2e0ba6`; the release covers the SM-049 landing refinement from PR #16 (`e49045a`).

PR #16 (`feat/sm-075-landing`, `e49045a`) is merged to `main`; it refines the SM-049 landing (copy, sections and design aligned with Blur My Image). SM-049 stays `Done`.

PR #10 `release 0.4.0` is merged to `main` in `7cb8a42` and covers SM-012 and SM-013.

PR #8 `release 0.3.0` is merged to `main` in `4da8fa5`. The release covers SM-011 (`55c9016`, PR #7).

PR #5 `release 0.2.0` is merged to `main` in `c8a9b59`, and the tag `v0.2.0` was created on it. The release covers SM-010 (`dee0c8b`) and SM-021 (`2d0002b`, PR #6).

PR #3 (`docs/zero-region-reference`, `a6741d5`) is merged to `main`.

SM-047 (favicon set), SM-048 (brand system and app topbar) and SM-049 (landing page) are `Done`: PR #9 merged to `main` (`df29b15`). Nothing was cut or postponed.

SM-050 (editor workspace shell) and SM-051 (e2e for the shell) are `Done`: merged to `main` in `820d637` (PR #19), from the maintainer's decision on 2026-12-04 (D-016, SHO-74). Nothing was cut or postponed. SM-030 (solid-box colours and per-region cover) is refined from `Idea` to `Ready` because SM-011 is `Done`; its acceptance criteria come from the README and no scope was added.

SM-043 is `Done`: the Blur My Image repo merged the link from its "Blur is not redaction" section to `https://shotmask.vercel.app/` in `en` and `pt-BR` (`255cece`, PR #69, BLU-644). Q-009 and Q-011 are decided (D-017, D-018). See [decisions.md](decisions.md).

## Log

- 2026-12-07: Synced the docs with `main` at `9598b78`. SM-030 (PR #26, `f8ab67b`), SM-024 (PR #27, `928c551`) and SM-031 (PR #29, `9598b78`) moved to `Done`. The count is now 20 of 33: a recount of the backlog table gives 33 items (the earlier 32 missed one), 17 were `Done` before these three. SM-023 stays `Idea` (not merged). Recorded the SM-024 nice-to-have not done and the Initial JS budget trend with the plan to split the chunk (D-020). Nothing cut or postponed.
- 2026-12-07: SM-014 (PR #22, `c5dcac6`) and SM-020 (PR #23, `e6bcb21`) moved to `Done`; both passed an independent review that found real bugs (undo coalescing swallowing an entry, OCR abort race creating a second worker), fixed before merge. SM-024 and SM-030 started. Count is now 17 of 32. Nothing cut or postponed.
- 2026-12-07: SM-043 moved to `Done`: the link is merged in the Blur My Image repo (`255cece`, PR #69). PR #20 `release 0.6.0` merged to `main` (`ebeb625`), covering SM-050 and SM-051. Count is now 15 of 32. Nothing cut or postponed.
- 2026-12-07: Reconciled the docs with `main` at `820d637` after PR #19. SM-050 and SM-051 moved to `Done` (PR #19, `820d637`). SM-014 stays `In progress`: the PR adds the a11y, keyboard and privacy specs, and the network test (file, drop, paste), the axe checks and the load/mark/cover/export path pass; the keyboard-only path still does not mark and CI still pushes only `main`. The unmerged `feat/sm-014-tests` worktree is listed with what it holds. D-016 marked implemented. PR #17 (`release 0.5.0`, `f2e0ba6`) recorded as merged. SM-030 refined to `Ready` (SM-011 is `Done`) with README-based criteria; nothing added or cut. Count is now 14 of 32.
- 2026-12-07: Synced the docs with `main` at `593b7dd`. Re-checked SM-012: it is `Done`, not `Review` — PR #11 is merged to `main` (`de2c25f`) and released in `v0.4.0` (`7cb8a42`); the old "pushed branch, no PR yet" note is obsolete. SM-013 stays `Done` (merged on the SM-012 branch in `9898d8d`, PR #13, reached `main` in PR #11). SM-014 stays `In progress` (uncommitted work in `feat/sm-014-tests`, no PR). Recorded PR #16 (`e49045a`): landing refinement for SM-049, released in `v0.5.0` (PR #17 open, not merged). Nothing cut or postponed.
- 2026-12-04: Synced the docs with `main` at `7cb8a42` (release 0.4.0, PR #10). SM-012 moved to `Done` (PR #11, `de2c25f`) and SM-013 moved to `Done` (merged on the SM-012 branch in `9898d8d`, PR #13, reached `main` in PR #11). SM-047, SM-048 and SM-049 moved to `Done` (PR #9, `df29b15`). SM-014 moved to `In progress` (uncommitted work in `feat/sm-014-tests`, no PR). Added SM-050 (editor workspace shell) and SM-051 (e2e for the shell) as `Ready` from the maintainer's decision in SHO-74; D-016 recorded. Nothing cut or postponed. Count is now 12 of 32.
- 2026-12-02: Added SM-047 (favicon set), SM-048 (brand system and app topbar) and SM-049 (landing page) as `Ready`, from the scope the maintainer approved for SHO-54; nothing cut or postponed. SM-043 updated: the public URL exists and the landing is SM-049; it stays `Blocked` only on the Blur My Image link (other repo, needs the maintainer). D-013, D-014 and D-015 recorded. Count is now 7 of 30.
- 2026-11-30: SM-011 moved to `Done` (PR #7 merged to `main` in `55c9016`; released in `v0.3.0` `4da8fa5`, PR #8). SM-012 moved to `Review` (`feat/sm-012-solid-cover` `f3ac4ad`, pushed to `origin`, no PR yet; Verify, test, build and e2e passed, going to the Reviewer). Count is now 7 of 27.
- 2026-11-29: SM-021 moved to `Done` (PR #6 merged to `main`, `2d0002b`; released in `v0.2.0` `c8a9b59`). PR #5 `release 0.2.0` recorded as merged in `c8a9b59` with the tag `v0.2.0` created; the earlier "open/BLOCKED" note is obsolete. SM-011 stays `Review` (PR #7 open, not merged). Count is now 6 of 27.
- 2026-11-29: SM-010 moved to `Done` (PR #4 merged to `main`, `dee0c8b`). SM-021 moved to `Review` (`feat/detect` `ee625cc`, PR #6 CLEAN, Reviewer approved in BLU-350). SM-011 moved to `Review` (`feat/operations` `c2a4238`, PR #7 CLEAN); the "starts after the SM-021 commit" condition is removed. Recorded PR #5 `release 0.2.0` as a release note (BLOCKED on the ruleset because the required checks do not run on a `GITHUB_TOKEN` PR). SM-011 Reviewer notes added to the backlog for the next pass. Count is now 5 of 27.
- 2026-11-29: SM-010 moved to `Review` (PR #4, `feat/image-input` `0c7e75c`, not merged; CI green). SM-021 moved to `In progress` (`src/detect/`, untracked, with the Reviewer). SM-011 stays `Ready` and starts after the SM-021 commit so files do not mix. Ordering only; nothing cut.
- 2026-11-29: SM-001, SM-003 and SM-004 moved to `Done`. SM-003 (headers and CSP) and SM-004 (i18n) are on `main` (`cc729bb`, `c42b23c`) with CI green, and the 8 security headers were confirmed in production on `shotmask.vercel.app`. SM-001 closes because the `main` ruleset is applied and active. Count is now 4 of 27.
- 2026-11-29: The maintainer decided that export with zero regions runs without a confirmation step, with the "nothing was covered" notice. Recorded as D-012; SM-013 criterion updated.
- 2026-11-29: Reviewer retake. Fixed the glued SM-002 row on SM-003, SM-004 and SM-021; removed the obsolete `--passWithNoTests` note and SM-014 criterion; SM-013 confirmation now cites README line 20 and the zero-region case is D-012; D-010 (quality 0.92) and D-011 (`localStorage` language) recorded as defaults the maintainer can change.
- 2026-11-29: SM-001 and SM-002 marked from `main`. Reviewer notes recorded in the backlog. SM-010 to SM-014 and SM-021 groomed to `Ready`; no open questions, no scope change.

## Rule

Layer order is build order, not scope. Nothing is cut or postponed without the maintainer's direct yes.
