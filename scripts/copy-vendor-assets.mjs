#!/usr/bin/env node
/**
 * Copies third-party runtime assets into public/vendor/ (git-ignored;
 * regenerated on every build/dev start) so tools never load code or data
 * from a CDN.
 *
 * public/vendor/pdfjs/ (PDF tools):
 *   cmaps/          CJK and other character maps (Adobe, BSD-3)
 *   standard_fonts/ Foxit metric fonts for non-embedded base-14 fonts
 *                   (PDFium BSD-style). The Liberation fonts in the same
 *                   folder are GPLv2-with-exception and deliberately skipped
 *                   — pdf.js falls back to system fonts for those.
 *   wasm/           OpenJPEG (BSD-2), JBIG2 (PDFium BSD), qcms (MIT) image
 *                   and colour decoders. QuickJS (PDF scripting) is skipped:
 *                   the tools never run scripts embedded in a PDF.
 *   iccs/           CMYK colour profile (CC0).
 * The worker itself is bundled by Vite via `?url` in src/lib/pdf.ts.
 *
 * public/vendor/tesseract/ (OCR: src/features/image-to-text/):
 *   worker.min.js              tesseract.js worker (Apache-2.0)
 *   core/*-lstm.wasm.js        Tesseract engine builds, LSTM-only, plain /
 *                              SIMD / relaxed-SIMD; the worker picks one
 *                              (Apache-2.0; Leptonica BSD-2-style)
 *   lang/eng.traineddata.gz    English model, tessdata "best_int" 4.0.0
 *                              (Apache-2.0)
 */
import { cpSync, rmSync, mkdirSync, existsSync, copyFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';

const NM = join(process.cwd(), 'node_modules');
const SRC = join(NM, 'pdfjs-dist');
const VENDOR = join(process.cwd(), 'public/vendor');
const OUT = join(VENDOR, 'pdfjs');

if (!existsSync(SRC) || !existsSync(join(NM, 'tesseract.js'))) {
  console.error('copy-vendor-assets: dependencies are not installed. Run npm ci first.');
  process.exit(1);
}

rmSync(VENDOR, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const skip = (name) =>
  /^Liberation/i.test(name) || /LICENSE_LIBERATION/.test(name) || /quickjs/i.test(name);

for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  cpSync(join(SRC, dir), join(OUT, dir), {
    recursive: true,
    filter: (src) => !skip(basename(src)),
  });
}
// --- tesseract.js (OCR)
const TESS = join(VENDOR, 'tesseract');
mkdirSync(join(TESS, 'core'), { recursive: true });
mkdirSync(join(TESS, 'lang'), { recursive: true });
copyFileSync(join(NM, 'tesseract.js/dist/worker.min.js'), join(TESS, 'worker.min.js'));
for (const f of readdirSync(join(NM, 'tesseract.js-core'))) {
  if (f.endsWith('-lstm.wasm.js')) copyFileSync(join(NM, 'tesseract.js-core', f), join(TESS, 'core', f));
}
copyFileSync(
  join(NM, '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),
  join(TESS, 'lang', 'eng.traineddata.gz')
);

console.log('copy-vendor-assets: wrote public/vendor/{pdfjs,tesseract}');
