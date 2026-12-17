import { $ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MAX_ROWS = 100;
const KEY = 'pk-hours';

export interface Row {
  start: string;
  end: string;
  brk: string;
}

export type RowResult =
  | { kind: 'empty' }
  | { kind: 'error'; msg: string }
  | { kind: 'ok'; minutes: number; overnight: boolean; start: number; end: number; brk: number };

/** "HH:MM" (optionally with seconds) to minutes after midnight. */
export function toMinutes(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

export function evalRow(r: Row): RowResult {
  const hasStart = r.start.trim() !== '';
  const hasEnd = r.end.trim() !== '';
  if (!hasStart && !hasEnd) return { kind: 'empty' };
  const s = toMinutes(r.start);
  const e = toMinutes(r.end);
  if (s === null || e === null) return { kind: 'error', msg: hasStart && hasEnd ? 'Check the times' : 'Needs a start and an end' };
  if (s === e) return { kind: 'error', msg: 'Start and end are the same' };
  const raw = r.brk.trim();
  const brk = raw === '' ? 0 : Number(raw);
  if (!Number.isInteger(brk) || brk < 0) return { kind: 'error', msg: 'Break must be whole minutes' };
  const overnight = e < s;
  const span = overnight ? e + 1440 - s : e - s;
  if (brk >= span) return { kind: 'error', msg: 'Break is as long as the shift' };
  return { kind: 'ok', minutes: span - brk, overnight, start: s, end: e, brk };
}

export const hm = (min: number): string => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
export const dec = (min: number): string => (min / 60).toFixed(2);
const clock = (min: number): string => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

type Mode = 'shifts' | 'week';
type Basis = 'week' | 'day';
interface State {
  mode: Mode;
  shifts: Row[];
  week: Row[];
  rate: string;
  ot: string;
  basis: Basis;
  mult: string;
}

const emptyRow = (): Row => ({ start: '', end: '', brk: '' });
const defaultShifts = (): Row[] => [{ start: '09:00', end: '17:30', brk: '30' }];
const defaultWeek = (): Row[] =>
  DAYS.map((_, i) => (i < 5 ? { start: '09:00', end: '17:00', brk: '30' } : emptyRow()));

function loadState(): State | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<State> | null;
    if (!v || typeof v !== 'object') return null;
    const str = (x: unknown): string => (typeof x === 'string' ? x.slice(0, 12) : '');
    const rows = (x: unknown): Row[] | null =>
      Array.isArray(x)
        ? x
            .slice(0, MAX_ROWS)
            .filter((r): r is Row => !!r && typeof r === 'object')
            .map((r) => ({ start: str(r.start), end: str(r.end), brk: str(r.brk) }))
        : null;
    const shifts = rows(v.shifts);
    const week = rows(v.week);
    if (!shifts || !shifts.length || !week || week.length !== 7) return null;
    return {
      mode: v.mode === 'week' ? 'week' : 'shifts',
      shifts,
      week,
      rate: str(v.rate),
      ot: str(v.ot),
      basis: v.basis === 'day' ? 'day' : 'week',
      mult: ['1.25', '1.5', '2'].includes(str(v.mult)) ? str(v.mult) : '1.5',
    };
  } catch {
    return null;
  }
}

const root =
  typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="hours-calculator"]');

if (root) init(root);

function init(root: HTMLElement): void {
  const el = <T extends HTMLElement = HTMLElement>(id: string): T => $<T>(`#${id}`, root)!;
  const modeShifts = el<HTMLButtonElement>('hrs-mode-shifts');
  const modeWeek = el<HTMLButtonElement>('hrs-mode-week');
  const rowsEl = el<HTMLOListElement>('hrs-rows');
  const addBtn = el<HTMLButtonElement>('hrs-add');
  const clearBtn = el<HTMLButtonElement>('hrs-clear');
  const errorEl = el('hrs-error');
  const rateIn = el<HTMLInputElement>('hrs-rate');
  const otIn = el<HTMLInputElement>('hrs-ot');
  const basisSel = el<HTMLSelectElement>('hrs-ot-basis');
  const multSel = el<HTMLSelectElement>('hrs-ot-mult');
  const optError = el('hrs-opt-error');
  const totalEl = el('hrs-total');
  const decimalEl = el('hrs-decimal');
  const otEl = el('hrs-overtime');
  const payEl = el('hrs-pay');
  const detailEl = el('hrs-detail');
  const summaryEl = el('hrs-summary');
  const csvBtn = el<HTMLButtonElement>('hrs-csv');

  const money = new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const state: State = loadState() ?? {
    mode: 'shifts',
    shifts: defaultShifts(),
    week: defaultWeek(),
    rate: '',
    ot: '',
    basis: 'week',
    mult: '1.5',
  };

  const rows = (): Row[] => (state.mode === 'week' ? state.week : state.shifts);
  const label = (i: number): string => (state.mode === 'week' ? DAYS[i]! : `Shift ${i + 1}`);

  function save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage unavailable: everything still works for this visit */
    }
  }

  // ---------- Row DOM ----------
  function field(i: number, key: keyof Row, text: string, r: Row): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'field hrs-f';
    const id = `hrs-${key}-${i}`;
    const lab = document.createElement('label');
    lab.htmlFor = id;
    lab.textContent = text;
    const input = document.createElement('input');
    input.id = id;
    input.className = 'pane pane-mono';
    input.dataset.f = key;
    if (key === 'brk') {
      input.type = 'number';
      input.inputMode = 'numeric';
      input.min = '0';
      input.step = '1';
      input.placeholder = '0';
    } else {
      input.type = 'time';
    }
    input.value = r[key];
    wrap.append(lab, input);
    return wrap;
  }

  function buildRows(): void {
    const list = rows();
    rowsEl.setAttribute('aria-label', state.mode === 'week' ? 'Days of the week' : 'Shifts');
    rowsEl.replaceChildren(
      ...list.map((r, i) => {
        const li = document.createElement('li');
        li.className = 'hrs-row';
        li.dataset.i = String(i);
        const day = document.createElement('span');
        day.className = 'hrs-day';
        day.textContent = label(i);
        const out = document.createElement('output');
        out.className = 'hrs-out';
        out.id = `hrs-out-${i}`;
        out.htmlFor.add(`hrs-start-${i}`, `hrs-end-${i}`, `hrs-brk-${i}`);
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn-ghost btn-sm hrs-del';
        del.textContent = state.mode === 'week' ? 'Clear' : 'Remove';
        del.setAttribute('aria-label', state.mode === 'week' ? `Clear ${label(i)}` : `Remove shift ${i + 1}`);
        if (state.mode === 'shifts' && list.length === 1) del.disabled = true;
        li.append(day, field(i, 'start', 'Start', r), field(i, 'end', 'End', r), field(i, 'brk', 'Break (min)', r), out, del);
        return li;
      })
    );
    addBtn.hidden = state.mode === 'week';
    addBtn.disabled = list.length >= MAX_ROWS;
  }

  // ---------- Calculation ----------
  let last: { ot: number; otOn: boolean; pay: number | null } = { ot: 0, otOn: false, pay: null };

  function compute(): void {
    const list = rows();
    const results = list.map(evalRow);
    let total = 0;
    let counted = 0;
    let bad = 0;
    results.forEach((res, i) => {
      const out = $(`#hrs-out-${i}`, rowsEl);
      if (!out) return;
      out.replaceChildren();
      if (res.kind === 'ok') {
        total += res.minutes;
        counted++;
        const strong = document.createElement('strong');
        strong.textContent = hm(res.minutes);
        const span = document.createElement('span');
        span.textContent = `${dec(res.minutes)} h${res.overnight ? ', overnight' : ''}`;
        out.append(strong, ' ', span);
      } else if (res.kind === 'error') {
        bad++;
        const span = document.createElement('span');
        span.className = 'hrs-bad';
        span.textContent = res.msg;
        out.append(span);
      } else {
        const span = document.createElement('span');
        span.className = 'hrs-dim';
        span.textContent = state.mode === 'week' ? 'Day off' : 'Empty';
        out.append(span);
      }
    });

    errorEl.textContent = bad
      ? `${bad} ${bad === 1 ? 'row needs' : 'rows need'} fixing and ${bad === 1 ? 'is' : 'are'} left out of the total.`
      : '';

    // Options
    optError.textContent = '';
    const num = (input: HTMLInputElement, name: string): number | null => {
      const raw = input.value.trim();
      if (raw === '') return null;
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 0) {
        optError.textContent = `${name} must be a number of zero or more.`;
        return null;
      }
      return n;
    };
    const rate = num(rateIn, 'Hourly rate');
    const otHours = num(otIn, 'Overtime after');
    const mult = Number(multSel.value);

    let ot = 0;
    if (otHours !== null) {
      const limit = Math.round(otHours * 60);
      if (state.basis === 'day') {
        for (const res of results) if (res.kind === 'ok') ot += Math.max(0, res.minutes - limit);
      } else {
        ot = Math.max(0, total - limit);
      }
    }
    const regular = total - ot;
    const pay = rate !== null ? (regular * rate + ot * rate * mult) / 60 : null;

    last = { ot, otOn: otHours !== null, pay };
    totalEl.textContent = hm(total);
    decimalEl.textContent = dec(total);
    otEl.textContent = otHours === null ? '–' : `${hm(ot)} (${dec(ot)})`;
    payEl.textContent = pay === null ? '–' : money.format(pay);

    const parts: string[] = [`${counted} ${state.mode === 'week' ? (counted === 1 ? 'day' : 'days') : counted === 1 ? 'shift' : 'shifts'} counted.`];
    if (pay !== null && rate !== null) {
      parts.push(
        ot > 0
          ? `Regular ${dec(regular)} h × ${money.format(rate)} = ${money.format((regular * rate) / 60)}; overtime ${dec(ot)} h × ${money.format(rate * mult)} = ${money.format((ot * rate * mult) / 60)}.`
          : `${dec(total)} h × ${money.format(rate)} = ${money.format(pay)}.`
      );
    } else {
      parts.push('Add an hourly rate to see pay.');
    }
    detailEl.textContent = parts.join(' ');

    // Plain-text summary (copied as-is)
    const lines: string[] = [];
    const width = Math.max(...list.map((_, i) => label(i).length));
    results.forEach((res, i) => {
      const name = label(i).padEnd(width);
      if (res.kind === 'ok') {
        const brk = res.brk ? `, ${res.brk} min break` : '';
        lines.push(`${name}  ${clock(res.start)} to ${clock(res.end)}${res.overnight ? ' (next day)' : ''}${brk}  ${hm(res.minutes)}  (${dec(res.minutes)} h)`);
      } else if (res.kind === 'error') {
        lines.push(`${name}  not counted: ${res.msg.toLowerCase()}`);
      } else if (state.mode === 'week') {
        lines.push(`${name}  off`);
      }
    });
    lines.push(`Total  ${hm(total)}  (${dec(total)} h)`);
    if (otHours !== null) {
      lines.push(`Overtime after ${otHours} h ${state.basis === 'day' ? 'per shift' : 'in total'}  ${hm(ot)}  (${dec(ot)} h)`);
    }
    if (pay !== null && rate !== null) {
      lines.push(`Pay at ${money.format(rate)} an hour${ot > 0 ? `, overtime at ${mult}×` : ''}  ${money.format(pay)}`);
    }
    summaryEl.textContent = lines.join('\n');
    csvBtn.disabled = counted === 0;
  }

  function csv(): string {
    const list = rows();
    const q = (s: string): string => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
    const out = ['Row,Start,End,Break (min),Overnight,Hours (h:mm),Hours (decimal)'];
    let total = 0;
    list.forEach((r, i) => {
      const res = evalRow(r);
      if (res.kind === 'ok') {
        total += res.minutes;
        out.push([label(i), clock(res.start), clock(res.end), String(res.brk), res.overnight ? 'yes' : 'no', hm(res.minutes), dec(res.minutes)].map(q).join(','));
      } else if (res.kind === 'error') {
        out.push([label(i), r.start, r.end, r.brk, '', '', `not counted: ${res.msg}`].map(q).join(','));
      }
    });
    out.push(['Total', '', '', '', '', hm(total), dec(total)].join(','));
    if (last.otOn) out.push(['Overtime', '', '', '', '', hm(last.ot), dec(last.ot)].join(','));
    if (last.pay !== null) out.push(['Pay', '', '', '', '', '', last.pay.toFixed(2)].join(','));
    return out.join('\r\n') + '\r\n';
  }

  // ---------- Events ----------
  rowsEl.addEventListener('input', (e) => {
    const input = e.target as HTMLInputElement;
    const li = input.closest<HTMLElement>('.hrs-row');
    const key = input.dataset.f as keyof Row | undefined;
    if (!li || !key) return;
    const row = rows()[Number(li.dataset.i)];
    if (!row) return;
    row[key] = input.value;
    compute();
    save();
  });

  rowsEl.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.hrs-del');
    if (!btn) return;
    const i = Number(btn.closest<HTMLElement>('.hrs-row')?.dataset.i);
    if (state.mode === 'week') {
      state.week[i] = emptyRow();
      buildRows();
      $<HTMLInputElement>(`#hrs-start-${i}`, rowsEl)?.focus();
    } else {
      if (state.shifts.length <= 1) return;
      state.shifts.splice(i, 1);
      buildRows();
      const next = Math.min(i, state.shifts.length - 1);
      $<HTMLButtonElement>(`.hrs-row[data-i="${next}"] .hrs-del`, rowsEl)?.focus();
    }
    compute();
    save();
  });

  addBtn.addEventListener('click', () => {
    if (state.shifts.length >= MAX_ROWS) return;
    // A new shift copies the previous one's times, which is usually the next day's pattern.
    const prev = state.shifts[state.shifts.length - 1];
    state.shifts.push(prev ? { ...prev } : emptyRow());
    buildRows();
    compute();
    save();
    $<HTMLInputElement>(`#hrs-start-${state.shifts.length - 1}`, rowsEl)?.focus();
  });

  clearBtn.addEventListener('click', () => {
    if (state.mode === 'week') state.week = DAYS.map(emptyRow);
    else state.shifts = [emptyRow()];
    buildRows();
    compute();
    save();
    $<HTMLInputElement>('#hrs-start-0', rowsEl)?.focus();
  });

  function setMode(mode: Mode): void {
    state.mode = mode;
    for (const [btn, m] of [
      [modeShifts, 'shifts'],
      [modeWeek, 'week'],
    ] as const) {
      const on = m === mode;
      btn.classList.toggle('btn-primary', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    buildRows();
    compute();
    save();
  }
  modeShifts.addEventListener('click', () => setMode('shifts'));
  modeWeek.addEventListener('click', () => setMode('week'));

  rateIn.value = state.rate;
  otIn.value = state.ot;
  basisSel.value = state.basis;
  multSel.value = state.mult;
  const syncOpts = (): void => {
    state.rate = rateIn.value;
    state.ot = otIn.value;
    state.basis = basisSel.value === 'day' ? 'day' : 'week';
    state.mult = multSel.value;
    compute();
    save();
  };
  for (const input of [rateIn, otIn]) input.addEventListener('input', syncOpts);
  for (const sel of [basisSel, multSel]) sel.addEventListener('change', syncOpts);

  csvBtn.addEventListener('click', () => {
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    downloadText(csv(), `hours-${stamp}.csv`, 'text/csv');
  });

  for (const b of [modeShifts, modeWeek, addBtn, clearBtn]) b.disabled = false;
  setMode(state.mode);
}
