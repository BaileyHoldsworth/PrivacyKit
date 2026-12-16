# Asset licenses & attribution

Bundled static assets, their origins and licence obligations. Update this file
whenever anything under `public/` gains third-party content.

## Inter Variable font — `public/fonts/InterVariable.woff2`

- **Source:** Google Fonts CDN, latin subset of the variable build
  (`https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2`,
  referenced by the css2 API for `Inter:wght@100..900`), fetched 2026-07-03.
  48,256 bytes; `file` reports Web Open Font Format 2.
- **Author:** Rasmus Andersson (rsms.me/inter).
- **Licence:** SIL Open Font License 1.1. Free to bundle and self-host; the
  OFL requires the font not be sold on its own and derivative fonts carry the
  same licence — neither applies to plain self-hosting. No attribution page is
  legally required, but we note it on /licenses/.

## Newsreader Variable font — `public/fonts/NewsreaderVariable.woff2`

- **Source:** Google Fonts CDN, latin subset of the variable roman build
  (`https://fonts.gstatic.com/s/newsreader/v26/cY9AfjOCX1hbuyalUrK4397yjIJFJpc.woff2`,
  referenced by the css2 API for `Newsreader:opsz,wght@6..72,200..800`),
  fetched 2026-12-17. 131,848 bytes; `file` reports Web Open Font Format 2.
  Axes: optical size 6–72, weight 200–800. The italic is deliberately not
  bundled.
- **Author:** Production Type.
- **Licence:** SIL Open Font License 1.1 — same obligations as Inter above;
  credited on /licenses/.

## pdf.js runtime assets: `public/vendor/pdfjs/` (generated, git-ignored)

- **Source:** copied from `node_modules/pdfjs-dist` by
  `scripts/copy-vendor-assets.mjs` at the start of every `npm run build` / `dev`.
- **Contents and licences:** `cmaps/` Adobe CMaps (BSD-3-Clause);
  `standard_fonts/` Foxit metric fonts (PDFium BSD-style; `LICENSE_FOXIT`
  copied alongside); `wasm/` OpenJPEG (BSD-2), JBIG2 (PDFium BSD-style) and
  qcms (MIT) decoders with their licence files; `iccs/` CMYK profile (CC0).
- **Deliberately excluded:** the Liberation fonts (GPLv2 with font exception —
  project rule is no GPL-family assets) and QuickJS (PDF scripting, never run).
- Credited on /licenses/.

## Tesseract OCR assets: `public/vendor/tesseract/` (generated, git-ignored)

- **Source:** copied by `scripts/copy-vendor-assets.mjs` from `tesseract.js`
  7.0.0 (`dist/worker.min.js`), `tesseract.js-core` 7.0.0 (the three
  `*-lstm.wasm.js` engine builds) and `@tesseract.js-data/eng` 1.0.0
  (`4.0.0_best_int/eng.traineddata.gz`).
- **Licences:** tesseract.js and tesseract.js-core Apache-2.0 (the Tesseract
  engine is Apache-2.0; Leptonica is BSD-2-style); the English model from
  tesseract-ocr/tessdata is Apache-2.0. Credited on /licenses/.
- Served from PrivacyKit's own domain so the OCR tool never calls a CDN.

## EFF large wordlist — `public/data/eff-wordlist.json`

- **Source:** `https://www.eff.org/files/2016/07/18/eff_large_wordlist.txt`,
  fetched 2026-07-03 and converted from `<dice>\t<word>` lines to a compact
  JSON array of exactly 7,776 unique words (dice order preserved).
- **Author:** Joseph Bonneau / Electronic Frontier Foundation,
  "Deep Dive: EFF's New Wordlists for Random Passphrases" (2016).
- **Licence:** CC-BY 3.0 US. **Attribution is required** — the passphrase
  generator page and /licenses/ must credit the EFF and link the source.

## Icons — `public/icons/favicon.svg`, `favicon-32.png`, `apple-touch-icon.png`, `icon-512.png`

- **Source:** original work created for PrivacyKit (an ink rounded tile
  `#1d1a16` with a paper-coloured keyhole `#f6f3ec` cut out; the same mark as
  `src/components/Logo.astro`, redrawn 2026-12-17 for the paper-and-ink
  redesign). PNGs rasterised from the SVG with the repo's `sharp`; the
  apple-touch-icon is a full-bleed paper background with the mark at 120px
  inside 180×180.
- **Licence:** site-owned; no third-party obligations.
