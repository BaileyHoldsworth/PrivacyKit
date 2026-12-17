import { $, $$ } from '../../lib/dom';

/*
 * Data size conversion with exact rational arithmetic: every unit is a whole
 * number of bits, and the typed value is a decimal fraction, so a result is
 * p/q in BigInt and only rounded when it is printed. Transfer times use plain
 * floating point (seconds don't need 20 significant digits). Pure helpers are
 * exported for the build-time render in Ui.astro; DOM wiring is at the bottom.
 */

export interface Unit {
  id: string;
  symbol: string;
  name: string;
  bits: bigint;
  group: 'decimal' | 'binary' | 'bits';
}

const K = 1000n;
const KI = 1024n;
export const UNITS: Unit[] = [
  { id: 'B', symbol: 'B', name: 'byte', bits: 8n, group: 'decimal' },
  { id: 'kB', symbol: 'kB', name: 'kilobyte', bits: 8n * K, group: 'decimal' },
  { id: 'MB', symbol: 'MB', name: 'megabyte', bits: 8n * K ** 2n, group: 'decimal' },
  { id: 'GB', symbol: 'GB', name: 'gigabyte', bits: 8n * K ** 3n, group: 'decimal' },
  { id: 'TB', symbol: 'TB', name: 'terabyte', bits: 8n * K ** 4n, group: 'decimal' },
  { id: 'PB', symbol: 'PB', name: 'petabyte', bits: 8n * K ** 5n, group: 'decimal' },
  { id: 'KiB', symbol: 'KiB', name: 'kibibyte', bits: 8n * KI, group: 'binary' },
  { id: 'MiB', symbol: 'MiB', name: 'mebibyte', bits: 8n * KI ** 2n, group: 'binary' },
  { id: 'GiB', symbol: 'GiB', name: 'gibibyte', bits: 8n * KI ** 3n, group: 'binary' },
  { id: 'TiB', symbol: 'TiB', name: 'tebibyte', bits: 8n * KI ** 4n, group: 'binary' },
  { id: 'PiB', symbol: 'PiB', name: 'pebibyte', bits: 8n * KI ** 5n, group: 'binary' },
  { id: 'bit', symbol: 'bit', name: 'bit', bits: 1n, group: 'bits' },
  { id: 'kbit', symbol: 'kbit', name: 'kilobit', bits: K, group: 'bits' },
  { id: 'Mbit', symbol: 'Mbit', name: 'megabit', bits: K ** 2n, group: 'bits' },
  { id: 'Gbit', symbol: 'Gbit', name: 'gigabit', bits: K ** 3n, group: 'bits' },
  { id: 'Tbit', symbol: 'Tbit', name: 'terabit', bits: K ** 4n, group: 'bits' },
];
export const UNIT = new Map(UNITS.map((u) => [u.id, u]));

/** Decimal-prefix units and their binary look-alikes, for the "did you mean 1,024?" line. */
const BINARY_TWIN: Record<string, string> = { kB: 'KiB', MB: 'MiB', GB: 'GiB', TB: 'TiB', PB: 'PiB' };

export interface Ratio {
  p: bigint;
  q: bigint;
}

/** Parse a non-negative decimal (commas, spaces and an exponent allowed). */
export function parseAmount(raw: string): Ratio | string | null {
  const s = raw.trim().replace(/[\s,_ ]/g, '');
  if (!s) return null;
  if (/^[-−]/.test(s)) return 'A size cannot be negative.';
  const m = s.match(/^\+?(\d*)(?:\.(\d*))?(?:e([+-]?\d{1,3}))?$/i);
  if (!m || (!m[1] && !m[2])) {
    const bad = s.replace(/[\d.eE+-]/g, '');
    return bad ? `“${Array.from(bad)[0]}” is not part of a number. Type digits, with an optional decimal point.` : 'That is not a number.';
  }
  const int = m[1] || '0';
  const frac = m[2] ?? '';
  if (int.length + frac.length > 40) return 'Keep it under 40 digits.';
  let p = BigInt(int + frac);
  let q = 10n ** BigInt(frac.length);
  const exp = m[3] ? Number(m[3]) : 0;
  if (Math.abs(exp) > 60) return 'Keep the exponent between −60 and 60.';
  if (exp > 0) p *= 10n ** BigInt(exp);
  else if (exp < 0) q *= 10n ** BigInt(-exp);
  return { p, q };
}

export function convertRatio(v: Ratio, from: Unit, to: Unit): Ratio {
  return { p: v.p * from.bits, q: v.q * to.bits };
}

const group3 = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

/** Round p/q to `sig` significant digits (half up) for display. */
export function formatRatio(r: Ratio, sig = 10): { text: string; exact: boolean } {
  const { p, q } = r;
  if (p === 0n) return { text: '0', exact: true };
  const int = p / q;
  if (int > 0n) {
    const d = int.toString().length;
    const dec = Math.max(0, sig - d);
    const scale = 10n ** BigInt(dec);
    const num = p * scale;
    let v = num / q;
    const exact = num % q === 0n;
    if ((num % q) * 2n >= q) v += 1n;
    const s = v.toString().padStart(dec + 1, '0');
    const i = s.slice(0, s.length - dec);
    const f = dec ? s.slice(s.length - dec).replace(/0+$/, '') : '';
    return { text: group3(i) + (f ? `.${f}` : ''), exact };
  }
  // Below 1: find the first significant digit.
  let z = 0;
  while (p * 10n ** BigInt(z) < q) z++;
  if (z > 6) {
    const num = p * 10n ** BigInt(z + sig - 1);
    let v = num / q;
    const exact = num % q === 0n;
    if ((num % q) * 2n >= q) v += 1n;
    let digits = v.toString();
    let e = -z;
    if (digits.length > sig) {
      digits = digits.slice(0, sig);
      e += 1;
    }
    const mant = digits[0] + (digits.length > 1 ? `.${digits.slice(1)}` : '');
    const m = mant.includes('.') ? mant.replace(/\.?0+$/, '') : mant;
    return { text: `${m} × 10${Array.from(String(e), (c) => SUP[c]).join('')}`, exact };
  }
  const dec = z - 1 + sig;
  const num = p * 10n ** BigInt(dec);
  let v = num / q;
  const exact = num % q === 0n;
  if ((num % q) * 2n >= q) v += 1n;
  const s = v.toString().padStart(dec + 1, '0');
  const f = s.slice(s.length - dec).replace(/0+$/, '');
  const i = s.slice(0, s.length - dec);
  return { text: group3(i) + (f ? `.${f}` : ''), exact };
}

const ratioToNumber = (r: Ratio) => Number(r.p) / Number(r.q);

export interface Conversion {
  error: string;
  value: string;
  input: string;
  exact: boolean;
  twin: string;
  bytes: string;
  drive: string;
  table: { group: string; rows: { symbol: string; name: string; value: string; current: boolean }[] }[];
}

const GROUP_LABEL: Record<Unit['group'], string> = {
  decimal: 'Decimal bytes (powers of 1,000)',
  binary: 'Binary bytes (powers of 1,024)',
  bits: 'Bits',
};

export function convert(raw: string, fromId: string, toId: string): Conversion {
  const from = UNIT.get(fromId)!;
  const to = UNIT.get(toId)!;
  const empty: Conversion = { error: '', value: '–', input: '', exact: true, twin: '', bytes: '', drive: '', table: [] };
  const v = parseAmount(raw);
  if (v === null) return empty;
  if (typeof v === 'string') return { ...empty, error: v };

  const res = formatRatio(convertRatio(v, from, to));
  const inputText = formatRatio(v, 15).text;
  let twin = '';
  if (BINARY_TWIN[from.id] && BINARY_TWIN[to.id] && from.id !== to.id) {
    const bf = UNIT.get(BINARY_TWIN[from.id]!)!;
    const bt = UNIT.get(BINARY_TWIN[to.id]!)!;
    twin = `If your software counts in 1,024s (Windows File Explorer, memory sizes): ${inputText} ${bf.symbol} = ${formatRatio(convertRatio(v, bf, bt)).text} ${bt.symbol}.`;
  }

  const bitsTotal: Ratio = { p: v.p * from.bits, q: v.q };
  const bytes = formatRatio({ p: bitsTotal.p, q: bitsTotal.q * 8n }, 15);
  const bitsText = formatRatio(bitsTotal, 15).text;
  const bytesText = `${inputText} ${from.symbol} is ${bytes.exact ? '' : 'about '}${bytes.text} ${bytes.text === '1' ? 'byte' : 'bytes'} (${bitsText} ${bitsText === '1' ? 'bit' : 'bits'}).`;

  let drive = '';
  if (from.group === 'decimal' && from.id !== 'B' && v.p > 0n) {
    const binary = ['PiB', 'TiB', 'GiB', 'MiB', 'KiB'].map((id) => UNIT.get(id)!);
    const best = binary.find((u) => convertRatio(v, from, u).p >= convertRatio(v, from, u).q) ?? UNIT.get('KiB')!;
    const shown = ratioToNumber(convertRatio(v, from, best));
    const label = best.symbol.replace('i', '');
    drive = `A drive sold as ${inputText} ${from.symbol} shows as about ${shown.toLocaleString('en-AU', { maximumFractionDigits: 2 })} ${label} in Windows, which divides by 1,024 at each step but still writes “${label}”. macOS and most Linux file managers count in 1,000s and show ${inputText} ${from.symbol}.`;
  }

  const groups: Unit['group'][] = ['decimal', 'binary', 'bits'];
  const table = groups.map((g) => ({
    group: GROUP_LABEL[g],
    rows: UNITS.filter((u) => u.group === g).map((u) => ({
      symbol: u.symbol,
      name: u.name,
      value: formatRatio(convertRatio(v, from, u)).text,
      current: u.id === to.id,
    })),
  }));
  return { error: '', value: res.text, input: inputText, exact: res.exact, twin, bytes: bytesText, drive, table };
}

export function tableHtml(c: Conversion): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return c.table
    .map(
      (g) =>
        `<tr class="dsc-group"><th colspan="2" scope="colgroup">${esc(g.group)}</th></tr>` +
        g.rows
          .map(
            (r) =>
              `<tr${r.current ? ' class="is-current"' : ''}><th scope="row"><abbr title="${esc(r.name)}">${esc(r.symbol)}</abbr></th><td>${esc(r.value)}</td></tr>`,
          )
          .join(''),
    )
    .join('');
}

export function tableText(c: Conversion): string {
  return c.table.flatMap((g) => g.rows.map((r) => `${r.value} ${r.symbol}`)).join('\n');
}

// --------------------------------------------------------------- Transfer time

export interface Speed {
  id: string;
  label: string;
  bitsPerSecond: number;
}

export const SPEEDS: Speed[] = [
  { id: 'kbps', label: 'kbps (kilobits/s)', bitsPerSecond: 1e3 },
  { id: 'Mbps', label: 'Mbps (megabits/s)', bitsPerSecond: 1e6 },
  { id: 'Gbps', label: 'Gbps (gigabits/s)', bitsPerSecond: 1e9 },
  { id: 'kBps', label: 'kB/s (kilobytes/s)', bitsPerSecond: 8e3 },
  { id: 'MBps', label: 'MB/s (megabytes/s)', bitsPerSecond: 8e6 },
  { id: 'MiBps', label: 'MiB/s (mebibytes/s)', bitsPerSecond: 8 * 2 ** 20 },
  { id: 'GBps', label: 'GB/s (gigabytes/s)', bitsPerSecond: 8e9 },
];
export const SPEED = new Map(SPEEDS.map((s) => [s.id, s]));
export const COMMON_SPEEDS_MBPS = [10, 25, 50, 100, 250, 500, 1000];

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return '–';
  if (seconds < 1) return seconds < 0.001 ? 'under 1 ms' : `${Math.round(seconds * 1000)} ms`;
  if (seconds < 60) return `${seconds < 10 ? seconds.toFixed(1).replace(/\.0$/, '') : Math.round(seconds)} s`;
  let s = Math.round(seconds);
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const parts: string[] = [];
  if (d) parts.push(`${d.toLocaleString('en-AU')} d`);
  if (h) parts.push(`${h} h`);
  if (m) parts.push(`${m} min`);
  if (s && !d) parts.push(`${s} s`);
  return parts.join(' ');
}

export interface Transfer {
  error: string;
  time: string;
  seconds: string;
  rate: string;
  others: { speed: string; time: string }[];
}

export function transfer(sizeRaw: string, sizeUnit: string, speedRaw: string, speedUnit: string, overheadPct: number): Transfer {
  const out: Transfer = { error: '', time: '–', seconds: '', rate: '', others: [] };
  const size = parseAmount(sizeRaw);
  if (size === null) return out;
  if (typeof size === 'string') return { ...out, error: `Size: ${size}` };
  const speed = parseAmount(speedRaw);
  if (speed === null) return out;
  if (typeof speed === 'string') return { ...out, error: `Speed: ${speed}` };
  const bits = ratioToNumber({ p: size.p * UNIT.get(sizeUnit)!.bits, q: size.q });
  const sp = SPEED.get(speedUnit)!;
  const bps = ratioToNumber(speed) * sp.bitsPerSecond;
  if (bps <= 0) return { ...out, error: 'Speed must be more than zero.' };
  const effective = bps * (1 - overheadPct / 100);
  const secs = bits / effective;
  const mbps = effective / 1e6;
  return {
    error: '',
    time: formatDuration(secs),
    seconds: secs >= 60 ? `${Math.round(secs).toLocaleString('en-AU')} seconds in total.` : '',
    rate: `Effective rate ${mbps >= 1 ? mbps.toLocaleString('en-AU', { maximumFractionDigits: 2 }) + ' Mbps' : (effective / 1e3).toLocaleString('en-AU', { maximumFractionDigits: 2 }) + ' kbps'}, or ${(effective / 8e6).toLocaleString('en-AU', { maximumFractionDigits: 2 })} MB/s.`,
    others: COMMON_SPEEDS_MBPS.map((m) => ({
      speed: m >= 1000 ? `${m / 1000} Gbps` : `${m} Mbps`,
      time: formatDuration(bits / (m * 1e6 * (1 - overheadPct / 100))),
    })),
  };
}

export function othersHtml(t: Transfer): string {
  return t.others.map((o) => `<tr><th scope="row">${o.speed}</th><td>${o.time}</td></tr>`).join('');
}

// ------------------------------------------------------------------- DOM

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="data-size-converter"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const value = $<HTMLInputElement>('#dsc-value', root)!;
  const from = $<HTMLSelectElement>('#dsc-from', root)!;
  const to = $<HTMLSelectElement>('#dsc-to', root)!;
  const swap = $<HTMLButtonElement>('#dsc-swap', root)!;
  const error = $('#dsc-error', root)!;
  const result = $('#dsc-result', root)!;
  const resultUnit = $('#dsc-result-unit', root)!;
  const resultFrom = $('#dsc-result-from', root)!;
  const copyVal = $('#dsc-copy-value', root)!;
  const twin = $('#dsc-twin', root)!;
  const bytes = $('#dsc-bytes', root)!;
  const drive = $('#dsc-drive', root)!;
  const table = $('#dsc-table-body', root)!;
  const copyTable = $<HTMLButtonElement>('#dsc-copy-table', root)!;
  const tableTextEl = $('#dsc-table-text', root)!;

  const tSize = $<HTMLInputElement>('#dsc-t-size', root)!;
  const tSizeUnit = $<HTMLSelectElement>('#dsc-t-size-unit', root)!;
  const tSpeed = $<HTMLInputElement>('#dsc-t-speed', root)!;
  const tSpeedUnit = $<HTMLSelectElement>('#dsc-t-speed-unit', root)!;
  const tOverhead = $<HTMLSelectElement>('#dsc-t-overhead', root)!;
  const tError = $('#dsc-t-error', root)!;
  const tTime = $('#dsc-t-time', root)!;
  const tSeconds = $('#dsc-t-seconds', root)!;
  const tRate = $('#dsc-t-rate', root)!;
  const tOthers = $('#dsc-t-others', root)!;
  const tOverheadNote = $('#dsc-t-overhead-note', root)!;

  function render(): void {
    const c = convert(value.value, from.value, to.value);
    error.textContent = c.error;
    value.setAttribute('aria-invalid', c.error ? 'true' : 'false');
    const ok = !c.error && c.value !== '–';
    result.textContent = c.value;
    resultUnit.textContent = ok ? UNIT.get(to.value)!.symbol : '';
    resultFrom.textContent = ok ? `${c.input} ${UNIT.get(from.value)!.symbol} =${c.exact ? '' : ' about'}` : '';
    copyVal.textContent = ok ? `${c.value.replace(/,/g, '')} ${UNIT.get(to.value)!.symbol}` : '';
    twin.textContent = ok ? c.twin : '';
    bytes.textContent = ok ? c.bytes : '';
    drive.textContent = ok ? c.drive : '';
    table.innerHTML = ok ? tableHtml(c) : '';
    tableTextEl.textContent = ok ? tableText(c) : '';
    copyTable.disabled = !ok;
    $$<HTMLButtonElement>('[data-copy-target="#dsc-copy-value"]', root).forEach((b) => (b.disabled = !ok));
  }

  function renderTransfer(): void {
    const t = transfer(tSize.value, tSizeUnit.value, tSpeed.value, tSpeedUnit.value, Number(tOverhead.value));
    tError.textContent = t.error;
    tTime.textContent = t.error ? '–' : t.time;
    tSeconds.textContent = t.error ? '' : t.seconds;
    tRate.textContent = t.error ? '' : t.rate;
    tOthers.innerHTML = t.error ? '' : othersHtml(t);
    tOverheadNote.textContent = Number(tOverhead.value) ? `with ${tOverhead.value}% overhead` : 'at full line rate';
  }

  value.addEventListener('input', render);
  from.addEventListener('change', render);
  to.addEventListener('change', render);
  swap.addEventListener('click', () => {
    const f = from.value;
    from.value = to.value;
    to.value = f;
    render();
  });
  for (const el of [tSize, tSpeed]) el.addEventListener('input', renderTransfer);
  for (const el of [tSizeUnit, tSpeedUnit, tOverhead]) el.addEventListener('change', renderTransfer);
  swap.disabled = false;
  render();
  renderTransfer();
}
