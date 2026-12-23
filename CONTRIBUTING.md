# Contributing

Thanks for helping. This project has one maintainer, so a small, focused pull request that fits the scope below gets reviewed fastest. By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

**Status:** the project is at the spec stage. The [README](README.md) describes v1, and the [backlog](docs/product/backlog.md) says what is built and what is planned. The app is not built yet; the repository has the project skeleton.

## Scope and privacy

**One job.** The app loads an image, finds the text you want hidden, covers it and exports the result. A change belongs here if it makes one of those steps better. General image editing, accounts, cloud storage and uploading to any service are out of scope (see the README's [Out of scope](README.md#out-of-scope)).

**Privacy is not negotiable.** Once loaded from a file, drag and drop or paste, the image never goes to the network. The one exception is loading by URL, where the image is fetched from its address (see the README's [Privacy](README.md#privacy) section). It is decoded, read (OCR), covered and encoded in the browser. A change must not add analytics, tracking, cookies, an upload step, or any request that carries image data, its text or its metadata. A change that weakens a promise in the README's [Privacy](README.md#privacy) section will be declined however useful it is.

## When to open an issue first

| Your change | Open an issue first? |
| --- | --- |
| Typo, broken link, small docs fix | No, send the PR |
| Bug fix | No if the fix is obvious and small. Otherwise yes, with the steps to reproduce |
| New detection rule (a kind of secret or personal data), cover type, input or export format | Yes, and wait for the `accepted` label |
| Change to a default setting or the look of the editor | Yes |
| Anything touching security headers, the CSP, URL loading or privacy behavior | Yes. For a vulnerability, use the [private report](SECURITY.md) instead |
| New dependency, or a change to the architecture | Yes. Architecture decisions are discussed in the issue and recorded in `docs/product/decisions.md` |
| New language | Yes, it is small |

A feature pull request with no accepted issue will probably be closed, and the time you spent is the real cost of that. Ask first.

## Setup

You need the current Node.js LTS and [pnpm](https://pnpm.io). Install with the lockfile, never without it:

```bash
pnpm install --frozen-lockfile
```

If it fails because `pnpm-lock.yaml` is out of date, the lockfile is part of your change: run `pnpm install`, commit the lockfile, and check again from a clean copy with `pnpm install --frozen-lockfile`. A new dependency that needs a build script must be allowed in `pnpm-workspace.yaml`, or CI breaks.

The project provides these scripts:

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server |
| `pnpm check` | Lint, format check and type check |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | End-to-end tests, including accessibility and the network check |
| `pnpm build` | Production build |
| `pnpm measure:ocr` | Generate the fake-secret corpus, run the OCR over it and rewrite `docs/ocr-accuracy.md` (heavy, not part of CI) |

To compare another model, put its `eng.traineddata` and `por.traineddata` in a directory and run, once per model and under the shared lock: `OCR_MODEL_DIR=<dir> OCR_MODEL_LABEL=<name> pnpm exec playwright test --config playwright.measure.config.ts`. Results are kept in the git-ignored `corpus/results/`, and every run rewrites the "Models compared" tables of `docs/ocr-accuracy.md` from all the results there.

Before you push, run `pnpm check`, `pnpm test` and `pnpm build`. Run `pnpm test:e2e` when you touch the interface, loading, detection, covers or export. A change to the interface must not break the accessibility tests: keyboard use, labels and contrast are part of the job.

## Use fake secrets and synthetic images

Every test, fixture, issue and PR screenshot uses **fake** passwords, keys and personal data, on synthetic or public images. Never commit or attach a real credential, a real person's data, or a screenshot of a private screen. Test keys must not be valid for any service, even by accident.

## Never commit `*:Zone.Identifier`

Windows adds `<file>:Zone.Identifier` marker files when you copy files into WSL. They are noise and sometimes leak a local path. Do not commit them, and check `git status` before you commit.

## Branches

Branch from `main`, one branch per change, named after the Conventional Commits type: `feat/jwt-rule`, `fix/paste-from-safari`, `docs/privacy-wording`. From a fork, the same names apply.

## Commits and pull requests

The repository uses **squash merge only**. The **pull request title** becomes the commit on `main`, so that is the one line that has to be right. It follows [Conventional Commits](https://www.conventionalcommits.org/): `type: short description` in the imperative, lowercase, no period. A check on every pull request rejects a title that does not fit. Commits inside your branch can say anything.

[release-please](https://github.com/googleapis/release-please) reads those titles on `main` to pick the next version and write the changelog, so you never edit `CHANGELOG.md` or the `version` in `package.json`. release-please opens a release pull request with the next version and the changelog, and the release only goes out when the maintainer merges it.

| Type | Use it for | Effect on the release |
| --- | --- | --- |
| `feat` | A user-visible capability | Minor bump. Listed under Features |
| `fix` | A bug fix, including `fix(deps)` for dependency bumps that close a vulnerability | Patch bump. Listed under Bug Fixes |
| `perf` | Same output, faster or lighter | Patch bump. Listed under Performance Improvements |
| `revert` | Undoing an earlier change | Patch bump. Listed under Reverts |
| `docs`, `refactor`, `test`, `build`, `ci`, `chore`, `style` | No change a user can see | No release on their own, not in the changelog |
| Any type with `!` (`feat!:`) or a `BREAKING CHANGE:` footer | A change to the public surface | Minor bump while the version is below 1.0.0, major after |

Versions stay at `0.y.z` until everything in the README ships, then `1.0.0`.

In the PR description say what changed and why, link the issue, and tick the template's checklist. Keep one change per PR, even when two fixes touch the same file.

## Reporting bugs

Use the bug form. The most useful report has the steps, your browser and OS, and the image's format and dimensions. **Do not attach screenshots with real secrets or personal data**: reproduce with a synthetic image, or describe the file. Images attached to a public issue are public. Reports that need more information get the `needs-info` label and are closed after 14 days without an answer.

Security problems go to the [private report](SECURITY.md), never to a public issue.

## Licensing

The project is [AGPL-3.0-or-later](LICENSE). Outside contributions are not being accepted during the refactor.

## How decisions are made

The maintainer decides, in public, in the issue or PR. The criteria, in order:

1. Privacy: does it keep every image on the device?
2. Scope: does it help hide confidential information in an image?
3. Maintenance cost: what does it cost to keep working across browsers and dependencies?
4. How well mature secret scanners and redaction tools already solve it.

Saying no is part of keeping a one-person project alive; a closed issue labeled `out-of-scope` is not a judgment of your idea.

Issues and pull requests get a first reply within 7 days. Triage happens weekly.

## You answer for your contribution

Use whatever tools you like. You answer for every line you submit: you have read it, you can explain it, you ran it, and you have the right to license it. A pull request that cannot be explained by its author will be closed.
