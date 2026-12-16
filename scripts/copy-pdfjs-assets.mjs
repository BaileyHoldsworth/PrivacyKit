#!/usr/bin/env node
/**
 * Copies the pdf.js runtime assets the PDF tools need into
 * public/vendor/pdfjs/ (git-ignored; regenerated on every build/dev start):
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
 */
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';

const SRC = join(process.cwd(), 'node_modules/pdfjs-dist');
const OUT = join(process.cwd(), 'public/vendor/pdfjs');

if (!existsSync(SRC)) {
  console.error('copy-pdfjs-assets: pdfjs-dist is not installed — run npm ci first.');
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const skip = (name) =>
  /^Liberation/i.test(name) || /LICENSE_LIBERATION/.test(name) || /quickjs/i.test(name);

for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  cpSync(join(SRC, dir), join(OUT, dir), {
    recursive: true,
    filter: (src) => !skip(basename(src)),
  });
}
console.log('copy-pdfjs-assets: wrote public/vendor/pdfjs/{cmaps,standard_fonts,wasm,iccs}');
