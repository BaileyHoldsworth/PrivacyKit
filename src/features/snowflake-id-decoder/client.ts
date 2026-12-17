import { $, onInput } from '../../lib/dom';
import { LAYOUTS, MAX_I64, decode, build, segments, type Layout } from './layouts';

const root = document.querySelector<HTMLElement>('[data-tool="snowflake-id-decoder"]');

if (root) {
  const preset = $<HTMLSelectElement>('#snf-preset', root)!;
  const epochInput = $<HTMLInputElement>('#snf-epoch', root)!;
  const presetNote = $('#snf-preset-note', root)!;
  const input = $<HTMLTextAreaElement>('#snf-input', root)!;
  const clearBtn = $<HTMLButtonElement>('#snf-clear', root)!;
  const error = $('#snf-error', root)!;
  const thead = $('#snf-thead', root)!;
  const tbody = $('#snf-tbody', root)!;
  const warn = $('#snf-warn', root)!;
  const multi = $('#snf-multi', root)!;
  const bitsLabel = $('#snf-bits-label', root)!;
  const stUtc = $('#snf-utc', root)!;
  const stLocal = $('#snf-local', root)!;
  const stAge = $('#snf-age', root)!;
  const stUnix = $('#snf-unix', root)!;
  const bits = $('#snf-bits', root)!;
  const dateInput = $<HTMLInputElement>('#snf-date', root)!;
  const zone = $<HTMLSelectElement>('#snf-zone', root)!;
  const nowBtn = $<HTMLButtonElement>('#snf-now', root)!;
  const buildError = $('#snf-build-error', root)!;
  const minOut = $('#snf-min', root)!;
  const maxOut = $('#snf-max', root)!;

  const MAX_IDS = 200;
  const DAY = 86_400_000n;

  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  const localFmt = new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    fractionalSecondDigits: 3,
    timeZoneName: 'short',
  } as Intl.DateTimeFormatOptions);

  function layout(): Layout {
    return LAYOUTS.find((l) => l.id === preset.value) ?? LAYOUTS[0]!;
  }

  function epoch(): bigint | null {
    const v = epochInput.value.trim();
    if (!/^\d{1,16}$/.test(v)) return null;
    return BigInt(v);
  }

  function utcString(ms: bigint): string {
    const n = Number(ms);
    if (!Number.isFinite(n) || Math.abs(n) > 8.64e15) return 'out of range';
    return new Date(n).toISOString().replace('T', ' ').replace('Z', '');
  }

  function relative(ms: bigint): string {
    const diff = Number(ms) - Date.now();
    const abs = Math.abs(diff);
    const units: [Intl.RelativeTimeFormatUnit, number][] = [
      ['year', 365.25 * 864e5],
      ['month', 30.44 * 864e5],
      ['day', 864e5],
      ['hour', 36e5],
      ['minute', 6e4],
      ['second', 1e3],
    ];
    for (const [u, size] of units) if (abs >= size || u === 'second') return rtf.format(Math.round(diff / size), u);
    return '';
  }

  function setSummary(d: ReturnType<typeof decode> | null): void {
    stUtc.textContent = d ? utcString(d.ms) : '–';
    stLocal.textContent = d ? localFmt.format(new Date(Number(d.ms))) : '–';
    stAge.textContent = d ? relative(d.ms) : '–';
    stUnix.textContent = d ? d.ms.toString() : '–';
  }

  function render(): void {
    const l = layout();
    const ep = epoch();
    error.textContent = '';
    warn.textContent = '';
    thead.innerHTML = `<tr><th scope="col">ID</th><th scope="col">Created (UTC)</th><th scope="col">Your time</th><th scope="col">Age</th>${l.fields
      .map((f) => `<th scope="col">${esc(f.name)}</th>`)
      .join('')}</tr>`;
    if (ep === null) {
      tbody.innerHTML = '';
      bits.innerHTML = '';
      setSummary(null);
      multi.hidden = true;
      error.textContent = 'The epoch must be a whole number of milliseconds since 1 January 1970, such as 1420070400000.';
      return;
    }
    const tokens: string[] = [];
    const bad: string[] = [];
    for (const line of input.value.split('\n')) {
      const t = line.trim();
      if (!t) continue;
      const nums = t.match(/\d+/g);
      if (!nums) {
        bad.push(t.length > 30 ? t.slice(0, 30) + '…' : t);
        continue;
      }
      // In a link, ignore short numbers such as years or page numbers.
      const looksLikeLink = /[/:]/.test(t);
      for (const n of nums) if (!looksLikeLink || n.length >= 8) tokens.push(n);
    }
    if (!tokens.length) {
      tbody.innerHTML = '';
      bits.innerHTML = '';
      setSummary(null);
      multi.hidden = true;
      if (bad.length) error.textContent = `No digits found in “${bad[0]}”. A snowflake ID is a decimal number of up to 19 digits.`;
      return;
    }
    const warnings = new Set<string>();
    if (tokens.length > MAX_IDS) warnings.add(`Only the first ${MAX_IDS} of ${tokens.length} IDs are shown.`);
    const now = BigInt(Date.now());
    let firstGood: ReturnType<typeof decode> | null = null;
    let html = '';
    for (const tok of tokens.slice(0, MAX_IDS)) {
      const id = BigInt(tok);
      const cols = l.fields.length;
      if (id > MAX_I64) {
        warnings.add(`${tok.length > 24 ? tok.slice(0, 24) + '…' : tok} is larger than a signed 64-bit integer, so it cannot be a snowflake.`);
        html += `<tr class="snf-bad"><td class="snf-mono">${esc(tok)}</td><td colspan="${3 + cols}">Larger than a signed 64-bit integer, so it cannot be a snowflake.</td></tr>`;
        continue;
      }
      const d = decode(id, l, ep);
      firstGood ??= d;
      if (d.sinceEpoch < DAY) warnings.add(`${tok} decodes to within a day of the epoch, so it is probably not a ${l.label} snowflake. Early Twitter IDs (before November 2010) were plain counters, for example.`);
      else if (d.ms > now + DAY) warnings.add(`${tok} decodes to a date in the future: check the platform preset, since each service uses a different epoch and bit layout.`);
      html += `<tr><td class="snf-mono">${esc(tok)}</td><td class="snf-mono">${utcString(d.ms)}</td><td>${esc(localFmt.format(new Date(Number(d.ms))))}</td><td>${esc(relative(d.ms))}</td>${d.fields
        .map((f) => `<td class="snf-mono">${f.value}</td>`)
        .join('')}</tr>`;
    }
    if (bad.length) warnings.add(`Skipped ${bad.length} ${bad.length === 1 ? 'line' : 'lines'} with no number in ${bad.length === 1 ? 'it' : 'them'}.`);
    tbody.innerHTML = html;
    warn.textContent = [...warnings].slice(0, 3).join(' ');
    const shown = Math.min(tokens.length, MAX_IDS);
    multi.hidden = shown < 2;
    bitsLabel.textContent = shown < 2 ? 'Bit layout' : `Bit layout of ${firstGood ? firstGood.id.toString() : 'the first ID'}`;
    setSummary(firstGood);
    bits.innerHTML = firstGood
      ? segments(firstGood, l)
          .map((s) => `<tr><th scope="row">${esc(s.name)}</th><td class="snf-mono">${s.value}</td><td class="snf-mono">${s.bits.length}</td><td><code>${s.bits}</code></td></tr>`)
          .join('')
      : '';
  }

  function renderBuild(): void {
    buildError.textContent = '';
    const l = layout();
    const ep = epoch();
    const v = dateInput.value;
    if (ep === null || !v) {
      minOut.textContent = '–';
      maxOut.textContent = '–';
      if (!v) buildError.textContent = 'Pick a date and time.';
      return;
    }
    const m = /^(\d{4,})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(v);
    if (!m) {
      buildError.textContent = 'That date could not be read.';
      return;
    }
    const parts = m.slice(1).map((x) => Number(x ?? 0)) as number[];
    const ms3 = m[7] ? Number(m[7].padEnd(3, '0')) : 0;
    const ms =
      zone.value === 'utc'
        ? Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!, parts[3]!, parts[4]!, parts[5] ?? 0, ms3)
        : new Date(parts[0]!, parts[1]! - 1, parts[2]!, parts[3]!, parts[4]!, parts[5] ?? 0, ms3).getTime();
    if (!Number.isFinite(ms)) {
      buildError.textContent = 'That date is out of range.';
      return;
    }
    const r = build(BigInt(ms), l, ep);
    if (typeof r === 'string') {
      minOut.textContent = '–';
      maxOut.textContent = '–';
      buildError.textContent = r;
      return;
    }
    minOut.textContent = r.min.toString();
    maxOut.textContent = r.max.toString();
  }

  function applyPreset(): void {
    const l = layout();
    if (l.id !== 'custom') epochInput.value = l.epoch.toString();
    presetNote.textContent = l.id === 'custom' ? l.note : `${l.note} Choose Custom epoch to type your own.`;
    epochInput.readOnly = l.id !== 'custom';
  }

  function autoPreset(): void {
    // A pasted link names its platform; follow it unless a custom epoch is in use.
    if (preset.value === 'custom') return;
    const v = input.value;
    const want = /discord(?:app)?\.com\//i.test(v) ? 'discord' : /(?:twitter|x)\.com\//i.test(v) ? 'twitter' : null;
    if (want && want !== preset.value) {
      preset.value = want;
      applyPreset();
    }
  }

  onInput(input, () => {
    autoPreset();
    render();
  }, 120);
  preset.addEventListener('change', () => {
    applyPreset();
    render();
    renderBuild();
  });
  onInput(epochInput, () => {
    render();
    renderBuild();
  }, 150);
  clearBtn.addEventListener('click', () => {
    input.value = '';
    render();
    input.focus();
  });
  dateInput.addEventListener('input', renderBuild);
  zone.addEventListener('change', renderBuild);
  nowBtn.addEventListener('click', () => {
    const d = new Date();
    const pad = (n: number, w = 2) => String(n).padStart(w, '0');
    dateInput.value =
      zone.value === 'utc'
        ? `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.${pad(d.getUTCMilliseconds(), 3)}`
        : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
    renderBuild();
  });

  applyPreset();
  render();
  renderBuild();
}
