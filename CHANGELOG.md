# Changelog

## [0.12.1](https://github.com/icaromol/mcpic-mask/compare/v0.12.0...v0.12.1) (2026-12-30)


### Bug Fixes

* correct mask editor findings ([#12](https://github.com/icaromol/mcpic-mask/issues/12)) ([af6a456](https://github.com/icaromol/mcpic-mask/commit/af6a456637cf652364887784a9e00dd803bb7f8f))

## 0.12.0 (2026-12-28)

### ⚠ BREAKING CHANGES

* the MCP tool `mask_redact` is now `redact`, with no alias

## 0.11.0 (2026-12-28)

### Features

* **react:** add the React editor, exported as `@mcpic/mask/react` (react and react-dom are optional peer dependencies)

### Bug Fixes

* apply the PNG eXIf orientation before redacting, and fail instead of reporting success when it cannot be read safely

## [0.10.0](https://github.com/icaromol/shotmask/compare/v0.9.0...v0.10.0) (2026-12-08)


### Features

* **cover:** add a hatch cover ([#35](https://github.com/icaromol/shotmask/issues/35)) ([f5d8024](https://github.com/icaromol/shotmask/commit/f5d8024eb26efc40da834c168fd4497e732e8ef5))
* **cover:** add a replacement text cover ([#38](https://github.com/icaromol/shotmask/issues/38)) ([18b295d](https://github.com/icaromol/shotmask/commit/18b295d7c7a323ade8b92695e17a57f65aee3026))
* **cover:** add pixelate and blur covers with a not-redaction warning ([#40](https://github.com/icaromol/shotmask/issues/40)) ([7ef269a](https://github.com/icaromol/shotmask/commit/7ef269a88821a21a22f70ab5e49351951ef88b78))
* **detect:** hide text the user types, words, phrases and regex ([#36](https://github.com/icaromol/shotmask/issues/36)) ([d7f4be5](https://github.com/icaromol/shotmask/commit/d7f4be5e2654f6809ee131513a230be6afade421))
* **input:** load an image by URL with a direct browser fetch ([#39](https://github.com/icaromol/shotmask/issues/39)) ([c577ced](https://github.com/icaromol/shotmask/commit/c577ced659f2bd1d32dab6a37decd438e8a997c7))


### Bug Fixes

* **cover:** correct the blur card copy, pin blur to a reference and keep undo on the slider ([#41](https://github.com/icaromol/shotmask/issues/41)) ([b50e479](https://github.com/icaromol/shotmask/commit/b50e4797488c112f1d96b8f15be811eb74da287e))

## [0.9.0](https://github.com/icaromol/shotmask/compare/v0.8.0...v0.9.0) (2026-12-08)


### Features

* add a Dockerfile to self-host Shotmask ([#34](https://github.com/icaromol/shotmask/issues/34)) ([3936a3b](https://github.com/icaromol/shotmask/commit/3936a3bc1f67c3575a9a30e35224372bf8c4af34))
* **detect:** find personal data with a toggle per category ([#31](https://github.com/icaromol/shotmask/issues/31)) ([b9a0275](https://github.com/icaromol/shotmask/commit/b9a02756ec76485659256ffd4404afa14f97cccc))

## [0.8.0](https://github.com/icaromol/shotmask/compare/v0.7.0...v0.8.0) (2026-12-07)


### Features

* **cover:** choose the solid-box colour per region or for all ([#26](https://github.com/icaromol/shotmask/issues/26)) ([f8ab67b](https://github.com/icaromol/shotmask/commit/f8ab67ba46e10aa5b0596167c6e42c286408d56b))
* **cover:** label bar with free text ([#29](https://github.com/icaromol/shotmask/issues/29)) ([9598b78](https://github.com/icaromol/shotmask/commit/9598b7816aaca3a1b65447f1d627158f10791373))
* **detect:** find secrets with OCR and review the boxes before covering ([#27](https://github.com/icaromol/shotmask/issues/27)) ([928c551](https://github.com/icaromol/shotmask/commit/928c5518a00ff526bd30749c645f81f0861d822e))

## [0.7.0](https://github.com/icaromol/shotmask/compare/v0.6.0...v0.7.0) (2026-12-07)


### Features

* **editor:** keyboard marking and e2e proof of privacy and a11y ([#22](https://github.com/icaromol/shotmask/issues/22)) ([c5dcac6](https://github.com/icaromol/shotmask/commit/c5dcac647a93a85779f4c039cb9b95fed5bcd110))
* **ocr:** run OCR in a worker loaded on demand ([#23](https://github.com/icaromol/shotmask/issues/23)) ([e6bcb21](https://github.com/icaromol/shotmask/commit/e6bcb21713988de66309a038ba7d53ad07682c5d))

## [0.6.0](https://github.com/icaromol/shotmask/compare/v0.5.0...v0.6.0) (2026-12-07)


### Features

* **ui:** mirror the Blur My Image editor shell ([#19](https://github.com/icaromol/shotmask/issues/19)) ([820d637](https://github.com/icaromol/shotmask/commit/820d63739ddea41a8c8849031e75c0e9d8f8c32e))

## [0.5.0](https://github.com/icaromol/shotmask/compare/v0.4.0...v0.5.0) (2026-12-06)


### Features

* **landing:** align copy, sections and design with Blur My Image ([#16](https://github.com/icaromol/shotmask/issues/16)) ([e49045a](https://github.com/icaromol/shotmask/commit/e49045a10f60b0f0c701c43ceeb55abc4f1d72e6))

## [0.4.0](https://github.com/icaromol/shotmask/compare/v0.3.0...v0.4.0) (2026-12-04)


### Features

* add the favicon, brand topbar and landing page ([#9](https://github.com/icaromol/shotmask/issues/9)) ([df29b15](https://github.com/icaromol/shotmask/commit/df29b15d75e40de5031d580383bdc378dbbcc0fb))
* **render:** write the solid cover into the image pixels ([#11](https://github.com/icaromol/shotmask/issues/11)) ([de2c25f](https://github.com/icaromol/shotmask/commit/de2c25fd0a882b5460b97a8f7f31fc69bd082893))

## [0.3.0](https://github.com/icaromol/shotmask/compare/v0.2.0...v0.3.0) (2026-11-30)


### Features

* **ui:** add the operations list with undo and redo ([#7](https://github.com/icaromol/shotmask/issues/7)) ([55c9016](https://github.com/icaromol/shotmask/commit/55c9016bca223d257c6a5b31ff4cc09a0f202ec4))

## [0.2.0](https://github.com/icaromol/shotmask/compare/v0.1.0...v0.2.0) (2026-11-30)


### Features

* **detect:** add pure secret-detection rules module ([#6](https://github.com/icaromol/shotmask/issues/6)) ([2d0002b](https://github.com/icaromol/shotmask/commit/2d0002be463d130675df0fdf55f0fcc0e15530ec))
* **input:** load images by file picker, drop and paste ([#4](https://github.com/icaromol/shotmask/issues/4)) ([dee0c8b](https://github.com/icaromol/shotmask/commit/dee0c8b5d76820a6f9c7425902395072b70e7116))

## 0.1.0 (2026-11-29)


### Features

* add security headers and a strict CSP for the Vercel deploy ([cc729bb](https://github.com/icaromol/shotmask/commit/cc729bb92acbd0cddb9b80123242cbdb7a5f6041))
* **i18n:** add en and pt-BR with browser detection and a language switch ([c42b23c](https://github.com/icaromol/shotmask/commit/c42b23c2f4b96853940a95ae67b8beccaa145f0a))
