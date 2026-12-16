import type { RenderOptions } from 'bwip-js/browser';
import { $ } from '../../lib/dom';
import { downloadBlob, downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { hexToRgb } from '../../lib/color-math';

const root = document.querySelector<HTMLElement>('[data-tool="barcode-generator"]');

if (root) {
  type Sym = 'ean13' | 'ean8' | 'upca' | 'upce' | 'itf14' | 'code128' | 'code39' | 'codabar' | 'datamatrix' | 'pdf417' | 'aztec';

  interface SymInfo {
    name: string;
    linear: boolean;
    example: string;
    rule: string;
    /** Width of one module in bwip-js units at scale 1. */
    moduleUnits: number;
    /** Quiet-zone padding (bwip-js units) for 2D symbols. */
    quiet?: number;
    /** What stands in for a check digit, for the working pane. */
    checkNote?: string;
    /** Capacities at the settings this tool uses, for the "too long" message. */
    capacity?: string;
  }

  const SYMS: Record<Sym, SymInfo> = {
    ean13: {
      name: 'EAN-13',
      linear: true,
      example: '400638133393',
      moduleUnits: 1,
      rule: '12 digits, and the 13th (the check digit) is worked out for you. Or type all 13 to have yours checked.',
    },
    ean8: {
      name: 'EAN-8',
      linear: true,
      example: '9638507',
      moduleUnits: 1,
      rule: '7 digits plus a check digit that is worked out for you, or all 8 to have yours checked.',
    },
    upca: {
      name: 'UPC-A',
      linear: true,
      example: '03600029145',
      moduleUnits: 1,
      rule: '11 digits plus a computed check digit, or all 12. The first digit is the number system (0 for most products).',
    },
    upce: {
      name: 'UPC-E',
      linear: true,
      example: '0123456',
      moduleUnits: 1,
      rule: '6 digits (number system 0 is assumed), 7 with the number system first (0 or 1), or 8 including the check digit.',
    },
    itf14: {
      name: 'ITF-14',
      linear: true,
      example: '1540014128876',
      moduleUnits: 1,
      rule: '13 digits plus a computed check digit, or all 14. Usually a packaging indicator (1 to 8) followed by the first 12 digits of the product’s EAN-13.',
    },
    code128: {
      name: 'Code 128',
      linear: true,
      example: 'PK-2026-0417',
      moduleUnits: 1,
      rule: 'Letters, digits, spaces and ASCII punctuation, up to 80 characters.',
      checkNote:
        'Code 128 adds a mod 103 check symbol for you: each symbol’s value is multiplied by its position, the start symbol is added once, and the remainder after dividing the total by 103 picks the check symbol. It is in the bars but never printed in the text.',
    },
    code39: {
      name: 'Code 39',
      linear: true,
      example: 'BIN-A17',
      moduleUnits: 1,
      rule: 'Capital letters A to Z, digits, spaces and the symbols - . $ / + %, up to 80 characters.',
      checkNote:
        'Code 39 has no required check character. Each character is self-checking (exactly 3 of its 9 elements are wide), and the * start and stop characters are added for you.',
    },
    codabar: {
      name: 'Codabar',
      linear: true,
      example: 'A40156B',
      moduleUnits: 1,
      rule: 'Digits and the symbols - $ : / . +, framed by start and stop letters A, B, C or D. Leave the letters off and A is used at both ends.',
      checkNote: 'Codabar carries no check digit in its basic form. The start and stop letters frame the data and some systems use them to tell record types apart.',
    },
    datamatrix: {
      name: 'Data Matrix',
      linear: false,
      example: 'LOT 7734-B EXP 2027-06',
      moduleUnits: 2,
      quiet: 4,
      rule: 'Any text, line breaks included. Characters outside ASCII take 2 to 4 bytes each (UTF-8), flagged with an ECI marker so readers decode them correctly.',
      checkNote:
        'Data Matrix has no check digit. It carries Reed-Solomon error correction instead, so a scanner can rebuild the data even when part of the symbol is scuffed or missing.',
      capacity: 'Data Matrix holds at most 3,116 digits, 2,335 capital letters or 1,556 bytes of other text',
    },
    pdf417: {
      name: 'PDF417',
      linear: false,
      example: 'TICKET 88213 ROW F SEAT 14',
      moduleUnits: 1,
      quiet: 2,
      rule: 'Any text, line breaks included. Characters outside ASCII take 2 to 4 bytes each (UTF-8), flagged with an ECI marker so readers decode them correctly.',
      checkNote:
        'PDF417 has no check digit. Every row carries Reed-Solomon error-correction codewords, and the level is raised automatically as the data grows.',
      capacity: 'PDF417 holds at most 2,713 digits, 1,852 capital letters or 1,110 bytes of other text',
    },
    aztec: {
      name: 'Aztec',
      linear: false,
      example: 'EVENT PASS 2026-0193',
      moduleUnits: 2,
      quiet: 4,
      rule: 'Any text, line breaks included. Characters outside ASCII take 2 to 4 bytes each (UTF-8), flagged with an ECI marker so readers decode them correctly.',
      checkNote:
        'Aztec has no check digit. Reed-Solomon error correction is built around the central bullseye, which is also why Aztec needs no blank margin to scan.',
      capacity: 'Aztec holds at most 3,832 digits, 3,067 capital letters or 1,914 bytes of other text',
    },
  };

  const typeSelect = $<HTMLSelectElement>('#bc-type', root)!;
  const textInput = $<HTMLTextAreaElement>('#bc-text', root)!;
  const ruleEl = $('#bc-rule', root)!;
  const errorEl = $('#bc-error', root)!;
  const checkBadge = $('#bc-check-badge', root)!;
  const checkEl = $('#bc-check', root)!;
  const scaleInput = $<HTMLInputElement>('#bc-scale', root)!;
  const scaleValue = $('#bc-scale-value', root)!;
  const heightField = $('#bc-height-field', root)!;
  const heightInput = $<HTMLInputElement>('#bc-height', root)!;
  const heightValue = $('#bc-height-value', root)!;
  const textRow = $('#bc-text-row', root)!;
  const showText = $<HTMLInputElement>('#bc-show-text', root)!;
  const quiet = $<HTMLInputElement>('#bc-quiet', root)!;
  const barColour = $<HTMLInputElement>('#bc-bar', root)!;
  const bgColour = $<HTMLInputElement>('#bc-bg', root)!;
  const warnEl = $('#bc-warn', root)!;
  const copyBtn = $<HTMLButtonElement>('#bc-copy', root)!;
  const pngBtn = $<HTMLButtonElement>('#bc-png', root)!;
  const svgBtn = $<HTMLButtonElement>('#bc-svg', root)!;
  const canvas = $<HTMLCanvasElement>('#bc-canvas', root)!;
  const statPx = $('#bc-stat-px', root)!;
  const statModule = $('#bc-stat-module', root)!;
  const statPrint = $('#bc-stat-print', root)!;
  const statusEl = $('#bc-status', root)!;

  const canCopyImage = typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard?.write === 'function';
  copyBtn.hidden = !canCopyImage;

  // ---------------------------------------------------------------- bwip-js (lazy)

  type Encoder = {
    (canvas: HTMLCanvasElement, opts: RenderOptions): unknown;
    <T>(opts: RenderOptions, drawing: import('bwip-js/browser').DrawingContext<T>): T;
  };
  interface Bwip {
    encoders: Record<Sym, Encoder>;
    drawingSVG: () => import('bwip-js/browser').DrawingContext<string>;
  }

  let bwipPromise: Promise<Bwip> | null = null;
  function loadBwip(): Promise<Bwip> {
    // Named imports only, so the bundle keeps these eleven encoders and drops
    // the other hundred-odd that bwip-js ships.
    bwipPromise ??= import('bwip-js/browser')
      .then(({ ean13, ean8, upca, upce, itf14, code128, code39, rationalizedCodabar, datamatrix, pdf417, azteccode, drawingSVG }) => ({
        encoders: {
          ean13,
          ean8,
          upca,
          upce,
          itf14,
          code128,
          code39,
          codabar: rationalizedCodabar,
          datamatrix,
          pdf417,
          aztec: azteccode,
        } as Record<Sym, Encoder>,
        drawingSVG,
      }))
      .catch((err: unknown) => {
        bwipPromise = null;
        throw err;
      });
    return bwipPromise;
  }

  // ---------------------------------------------------------------- validation and check digits

  interface Check {
    digit: number;
    full: string;
    lines: string[];
  }

  type Validated =
    | { kind: 'ok'; text: string; check?: Check }
    | { kind: 'error'; message: string; check?: Check }
    | { kind: 'empty' };

  /**
   * GS1 mod 10: weight 3 on the rightmost data digit, then alternate 1, 3, 1…
   * leftwards; the check digit tops the weighted sum up to a multiple of 10.
   * EAN-8, EAN-13, UPC-A and ITF-14 (GTIN-14) all use it.
   */
  function gs1Check(data: string): { digit: number; sum: number; terms: string } {
    let sum = 0;
    const terms: string[] = [];
    for (let i = 0; i < data.length; i++) {
      const weight = (data.length - i) % 2 === 1 ? 3 : 1;
      const d = data.charCodeAt(i) - 48;
      sum += d * weight;
      terms.push(`${d}×${weight}`);
    }
    return { digit: (10 - (sum % 10)) % 10, sum, terms: terms.join(' + ') };
  }

  /** UPC-E body (6 digits) to the UPC-A it abbreviates; the check digit is computed on that. */
  function upceToUpca(ns: string, body: string): string {
    const [d1, d2, d3, d4, d5, d6] = body.split('') as [string, string, string, string, string, string];
    if (d6 <= '2') return `${ns}${d1}${d2}${d6}0000${d3}${d4}${d5}`;
    if (d6 === '3') return `${ns}${d1}${d2}${d3}00000${d4}${d5}`;
    if (d6 === '4') return `${ns}${d1}${d2}${d3}${d4}00000${d5}`;
    return `${ns}${d1}${d2}${d3}${d4}${d5}0000${d6}`;
  }

  function checkLines(name: string, data: string, prefix: string[] = []): Check & { sum: number } {
    const { digit, sum, terms } = gs1Check(data);
    const r = sum % 10;
    const lines = [
      ...prefix,
      `${terms} = ${sum}`,
      r === 0 ? `${sum} mod 10 = 0, so the ${name} check digit is 0.` : `${sum} mod 10 = ${r}, and 10 − ${r} = ${digit}.`,
    ];
    return { digit, full: '', lines, sum };
  }

  const LENGTHS: Partial<Record<Sym, number>> = { ean13: 13, ean8: 8, upca: 12, itf14: 14 };

  function validate(sym: Sym, raw: string): Validated {
    const info = SYMS[sym];
    if (raw.trim() === '') return { kind: 'empty' };

    const full = LENGTHS[sym];
    if (full || sym === 'upce') {
      const digits = raw.replace(/[\s-]+/g, '');
      const bad = /\D/.exec(digits);
      if (bad) return { kind: 'error', message: `${info.name} takes digits only, so “${bad[0]}” can’t be encoded.` };

      if (sym === 'upce') {
        let ns = '0';
        let body = digits;
        let given: number | null = null;
        if (digits.length === 7 || digits.length === 8) {
          ns = digits[0]!;
          body = digits.slice(1, 7);
          if (digits.length === 8) given = Number(digits[7]);
        } else if (digits.length !== 6) {
          return { kind: 'error', message: `UPC-E needs 6, 7 or 8 digits; you have ${digits.length}.` };
        }
        if (ns !== '0' && ns !== '1') return { kind: 'error', message: `The number system (first of 7 or 8 digits) must be 0 or 1 for UPC-E, not ${ns}.` };
        const upca = upceToUpca(ns, body);
        const c = checkLines('UPC-E', upca, [`UPC-E ${ns} ${body} stands for UPC-A ${upca}; the check digit is computed on that.`]);
        const code = `${ns}${body}${c.digit}`;
        const check: Check = { digit: c.digit, full: code, lines: [...c.lines, `Full UPC-E: ${code}`] };
        if (given !== null && given !== c.digit) {
          return { kind: 'error', message: `The check digit should be ${c.digit}, not ${given}. Correct it, or delete it and it will be added.`, check };
        }
        if (given !== null) check.lines[check.lines.length - 1] = `Your last digit, ${given}, is correct: ${code}`;
        return { kind: 'ok', text: code, check };
      }

      const dataLen = full! - 1;
      if (digits.length !== dataLen && digits.length !== full) {
        return { kind: 'error', message: `${info.name} needs ${dataLen} digits (${full} with the check digit); you have ${digits.length}.` };
      }
      const data = digits.slice(0, dataLen);
      const c = checkLines(info.name, data);
      const code = data + c.digit;
      const check: Check = { digit: c.digit, full: code, lines: [...c.lines, `Full number: ${code}`] };
      if (digits.length === full) {
        const given = Number(digits[dataLen]);
        if (given !== c.digit) {
          return { kind: 'error', message: `The check digit should be ${c.digit}, not ${given}. Correct it, or delete it and it will be added.`, check };
        }
        check.lines[check.lines.length - 1] = `Your last digit, ${given}, is correct: ${code}`;
      }
      return { kind: 'ok', text: code, check };
    }

    if (info.linear) {
      if (/[\r\n]/.test(raw)) return { kind: 'error', message: `${info.name} is a single line of bars, so it can’t hold line breaks. Use Data Matrix, PDF417 or Aztec for multi-line data.` };
      if (raw.length > 80) return { kind: 'error', message: `That’s ${raw.length} characters. Keep linear barcodes to 80 or fewer, or the symbol gets too wide to scan; use a 2D type for more data.` };
    }

    if (sym === 'code128') {
      const bad = /[^\x20-\x7e]/.exec(raw);
      if (bad) return { kind: 'error', message: `Code 128 covers printable ASCII only, so “${bad[0]}” can’t be encoded. Use Data Matrix, PDF417 or Aztec for other characters.` };
      return { kind: 'ok', text: raw };
    }

    if (sym === 'code39') {
      if (/[a-z]/.test(raw)) return { kind: 'error', message: 'Code 39 has no lowercase letters. Type capitals, or switch to Code 128.' };
      const bad = /[^0-9A-Z \-.$/+%]/.exec(raw);
      if (bad) return { kind: 'error', message: `Code 39 can’t encode “${bad[0]}”. It allows A to Z, 0 to 9, space and - . $ / + %.` };
      return { kind: 'ok', text: raw };
    }

    if (sym === 'codabar') {
      const s = raw.trim().toUpperCase();
      const starts = /^[A-D]/.test(s);
      const ends = s.length > 1 && /[A-D]$/.test(s);
      if (starts !== ends) return { kind: 'error', message: 'Codabar needs both a start and a stop letter (A, B, C or D), or neither, in which case A is added at both ends.' };
      const body = starts ? s.slice(1, -1) : s;
      if (!body) return { kind: 'error', message: 'Add at least one digit between the start and stop letters.' };
      const bad = /[^0-9\-$:/.+]/.exec(body);
      if (bad) return { kind: 'error', message: `Codabar can’t encode “${bad[0]}”. Between the start and stop letters it allows only digits and - $ : / . +` };
      return { kind: 'ok', text: starts ? s : `A${s}A` };
    }

    // 2D symbologies take any text; capacity is enforced by the encoder.
    if (raw.length > 4000) return { kind: 'error', message: `${info.capacity}. You have ${raw.length.toLocaleString()} characters.` };
    return { kind: 'ok', text: raw };
  }

  // ---------------------------------------------------------------- colours

  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const luminance = (hex: string) => {
    const { r, g, b } = hexToRgb(hex);
    return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  };

  function colourWarning(): string {
    const bar = barColour.value;
    const bg = bgColour.value;
    const lb = luminance(bar);
    const lg = luminance(bg);
    if (lb > lg) return 'Inverted colours: the bars are lighter than the background. Retail and most other scanners expect dark bars on light, so swap them if scans fail.';
    const ratio = (lg + 0.05) / (lb + 0.05);
    if (ratio < 3) return `Low contrast (${ratio.toFixed(1)}:1). Scanners compare how much light bars and gaps reflect; below about 3:1 many give up, and print makes it worse.`;
    // Laser and most imaging scanners light the code with red (around 650 nm),
    // so only the red channel's contrast counts to them.
    const red = (toLinear(hexToRgb(bg).r) + 0.05) / (toLinear(hexToRgb(bar).r) + 0.05);
    if (red < 3) return 'Red-light warning: most scanners illuminate with red light, and under it these bars look nearly the same as the background. Use black, dark blue or dark green bars.';
    return '';
  }

  // ---------------------------------------------------------------- rendering

  const currentSym = () => typeSelect.value as Sym;

  function renderOptions(sym: Sym, text: string): RenderOptions {
    const info = SYMS[sym];
    const opts: RenderOptions = {
      bcid: sym === 'codabar' ? 'rationalizedCodabar' : sym === 'aztec' ? 'azteccode' : sym,
      text,
      scale: Number(scaleInput.value),
      barcolor: barColour.value.slice(1),
      backgroundcolor: bgColour.value.slice(1),
      textcolor: barColour.value.slice(1),
    };
    if (info.linear) {
      opts.height = Number(heightInput.value);
      opts.includetext = showText.checked;
      if (!['ean13', 'ean8', 'upca', 'upce'].includes(sym)) opts.textxalign = 'center';
      if (quiet.checked) {
        opts.paddingwidth = 10;
        opts.paddingheight = 4;
      }
    } else {
      if (quiet.checked) opts.padding = info.quiet;
      // bwip-js stores non-ASCII text as UTF-8 bytes. Without a marker,
      // readers assume ISO 8859-1 and show "GrÃ¶Ãe" for "Größe", so prefix
      // ECI 26 (UTF-8). In parsefnc mode a literal caret is written ^^.
      if (/[^\x00-\x7f]/.test(text)) {
        opts.text = `^ECI000026${text.replace(/\^/g, '^^')}`;
        opts.parsefnc = true;
      }
    }
    return opts;
  }

  /** Strip bwip-js's "bwipp.ean13badCheckDigit#6915: " prefix from its messages. */
  const libMessage = (err: unknown) =>
    String((err as Error)?.message ?? err)
      .replace(/^bwip(?:p|-js)[.:][^:]*:\s*/i, '')
      .replace(/^\w+#\d+:\s*/, '');

  let last: { sym: Sym; text: string } | null = null;
  let runId = 0;

  function setOutputEnabled(on: boolean): void {
    copyBtn.disabled = pngBtn.disabled = svgBtn.disabled = !on;
    canvas.classList.toggle('bc-empty', !on);
    if (!on) {
      statPx.textContent = statModule.textContent = statPrint.textContent = '–';
    }
  }

  function showCheck(sym: Sym, check?: Check): void {
    const info = SYMS[sym];
    const lines = check ? check.lines : [info.checkNote ?? ''];
    checkEl.replaceChildren(
      ...lines.map((l) => {
        const p = document.createElement('p');
        p.textContent = l;
        return p;
      })
    );
    checkEl.classList.toggle('pane-mono', !!check);
    if (check) {
      checkBadge.textContent = `${info.name}: ${check.digit}`;
      checkBadge.className = 'badge badge-ok';
    } else if (info.checkNote) {
      checkBadge.textContent = info.linear ? (sym === 'code128' ? 'Automatic' : 'None') : 'Error correction';
      checkBadge.className = 'badge';
    } else {
      checkBadge.textContent = '–';
      checkBadge.className = 'badge';
    }
  }

  async function render(): Promise<void> {
    const id = ++runId;
    const sym = currentSym();
    const info = SYMS[sym];
    warnEl.textContent = colourWarning();
    const v = validate(sym, textInput.value);

    if (v.kind !== 'ok') {
      last = null;
      setOutputEnabled(false);
      textInput.setAttribute('aria-invalid', v.kind === 'error' ? 'true' : 'false');
      errorEl.textContent = v.kind === 'error' ? v.message : '';
      showCheck(sym, v.kind === 'error' ? v.check : undefined);
      if (v.kind === 'error' && v.check) checkBadge.className = 'badge badge-danger';
      statusEl.textContent = v.kind === 'empty' ? `Type the data to encode as ${info.name}; the barcode redraws as you type.` : 'Fix the data above to draw the barcode.';
      return;
    }
    showCheck(sym, v.check);

    let bwip: Bwip;
    try {
      bwip = await loadBwip();
    } catch {
      if (id !== runId) return;
      last = null;
      setOutputEnabled(false);
      errorEl.textContent = 'The barcode encoder (a script from this site) could not be loaded. You may be offline; check the connection and edit the data to try again.';
      return;
    }
    if (id !== runId) return;

    try {
      const started = performance.now();
      bwip.encoders[sym](canvas, renderOptions(sym, v.text));
      const ms = performance.now() - started;
      last = { sym, text: v.text };
      textInput.removeAttribute('aria-invalid');
      errorEl.textContent = '';
      setOutputEnabled(true);
      const scale = Number(scaleInput.value);
      const mm = (px: number) => ((px / 300) * 25.4).toFixed(1);
      statPx.textContent = `${canvas.width} × ${canvas.height}`;
      statModule.textContent = `${scale * info.moduleUnits} px`;
      statPrint.textContent = `${mm(canvas.width)} × ${mm(canvas.height)}`;
      canvas.setAttribute('aria-label', `${info.name} barcode encoding ${v.text.length > 60 ? `${v.text.slice(0, 60)}…` : v.text}`);
      const bytes = new TextEncoder().encode(v.text).length;
      statusEl.textContent = info.linear
        ? `${info.name}: ${v.text} (drawn in ${Math.max(1, Math.round(ms))} ms).`
        : `${info.name}: ${bytes.toLocaleString()} ${bytes === 1 ? 'byte' : 'bytes'} encoded (drawn in ${Math.max(1, Math.round(ms))} ms).`;
    } catch (err) {
      if (id !== runId) return;
      last = null;
      setOutputEnabled(false);
      textInput.setAttribute('aria-invalid', 'true');
      const msg = libMessage(err);
      errorEl.textContent = /too long|maximum length|exceeds|capacity/i.test(msg) && info.capacity
        ? `Too much data: ${new TextEncoder().encode(v.text).length.toLocaleString()} bytes. ${info.capacity} at the settings used here.`
        : `${info.name} can’t encode this: ${msg}`;
      statusEl.textContent = 'Fix the data above to draw the barcode.';
    }
  }

  // ---------------------------------------------------------------- outputs

  function baseName(): string {
    if (!last) return 'barcode';
    const slug = last.text.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return `${last.sym}-${slug || 'barcode'}`;
  }

  pngBtn.addEventListener('click', () => {
    if (!last) return;
    const name = `${baseName()}.png`;
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, name);
      else showToast('Could not export the PNG', 'error');
    }, 'image/png');
  });

  svgBtn.addEventListener('click', () => {
    const current = last;
    if (!current) return;
    void loadBwip()
      .then((bwip) => {
        const raw = bwip.encoders[current.sym](renderOptions(current.sym, current.text), bwip.drawingSVG());
        // bwip-js writes only a viewBox; explicit width and height make the
        // file open at the same pixel size as the PNG instead of a default box.
        const svg = raw.replace(/^<svg viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/, '<svg width="$1" height="$2" viewBox="0 0 $1 $2"');
        downloadText(svg, `${baseName()}.svg`, 'image/svg+xml');
      })
      .catch(() => showToast('Could not build the SVG. Check your connection and try again.', 'error'));
  });

  copyBtn.addEventListener('click', () => {
    if (!last || !canCopyImage) return;
    // The blob is passed as a promise so Safari still counts this as part of the click.
    const blob = new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty'))), 'image/png'));
    navigator.clipboard
      .write([new ClipboardItem({ 'image/png': blob })])
      .then(() => showToast('Barcode image copied'))
      .catch(() => showToast('This browser blocked copying the image. Use Download PNG instead.', 'error'));
  });

  // ---------------------------------------------------------------- wiring

  let previousSym = currentSym();

  function applyType(): void {
    const sym = currentSym();
    const info = SYMS[sym];
    ruleEl.textContent = info.rule;
    heightField.hidden = !info.linear;
    textRow.hidden = !info.linear;
    textInput.rows = info.linear ? 2 : 4;
    const prev = SYMS[previousSym];
    if (textInput.value.trim() === '' || textInput.value === prev.example) textInput.value = info.example;
    previousSym = sym;
  }

  let debounce: ReturnType<typeof setTimeout> | undefined;
  textInput.addEventListener('input', () => {
    clearTimeout(debounce);
    // Big 2D payloads take longer to encode, so wait for a longer pause.
    debounce = setTimeout(() => void render(), textInput.value.length > 400 ? 350 : 120);
  });
  textInput.addEventListener('keydown', (ev) => {
    // Linear symbologies are one line: Enter does nothing rather than adding an invalid line break.
    if (ev.key === 'Enter' && !ev.shiftKey && SYMS[currentSym()].linear) ev.preventDefault();
  });
  typeSelect.addEventListener('change', () => {
    applyType();
    void render();
  });
  scaleInput.addEventListener('input', () => {
    scaleValue.textContent = scaleInput.value;
    void render();
  });
  heightInput.addEventListener('input', () => {
    heightValue.textContent = heightInput.value;
    void render();
  });
  for (const el of [showText, quiet]) el.addEventListener('change', () => void render());
  for (const el of [barColour, bgColour]) el.addEventListener('input', () => void render());

  applyType();
  void render();
}
