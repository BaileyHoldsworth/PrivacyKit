import { $ } from '../../lib/dom';
import { downloadText } from '../../lib/download';

interface CompareOptions {
  ignoreCase: boolean;
  trim: boolean;
  ignoreEmpty: boolean;
  dedupe: boolean;
  sort: 'input' | 'az';
}

interface CompareResult {
  onlyA: string[];
  onlyB: string[];
  both: string[];
  union: string[];
  /** Distinct items (by comparison key) in each list. */
  distinctA: number;
  distinctB: number;
  /** Lines read from each list after empty-line handling. */
  itemsA: number;
  itemsB: number;
  /** One row per distinct item for the CSV: display value, count in A, count in B. */
  rows: [string, number, number][];
}

/**
 * Set comparison of two line lists. Self-contained (stringified into a Web
 * Worker for very long lists), so it uses only its arguments and built-ins.
 */
function compareLists(textA: string, textB: string, o: CompareOptions): CompareResult {
  const split = (t: string): string[] => {
    if (t === '') return [];
    const lines = t.split(/\r\n|\n|\r/);
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    const out: string[] = [];
    for (let line of lines) {
      if (o.trim) line = line.trim();
      if (o.ignoreEmpty && line.trim() === '') continue;
      out.push(line);
    }
    return out;
  };
  const key = (s: string): string => (o.ignoreCase ? s.toLowerCase() : s);

  const a = split(textA);
  const b = split(textB);
  // key -> [display form (first spelling seen), count in A, count in B]
  const table = new Map<string, [string, number, number]>();
  for (const item of a) {
    const k = key(item);
    const row = table.get(k);
    if (row) row[1]++;
    else table.set(k, [item, 1, 0]);
  }
  for (const item of b) {
    const k = key(item);
    const row = table.get(k);
    if (row) row[2]++;
    else table.set(k, [item, 0, 1]);
  }

  const onlyA: string[] = [];
  const onlyB: string[] = [];
  const both: string[] = [];
  const union: string[] = [];
  if (o.dedupe) {
    // Map iteration follows insertion order: A's items first, then B's new ones.
    for (const [display, inA, inB] of table.values()) {
      union.push(display);
      if (inA && inB) both.push(display);
      else if (inA) onlyA.push(display);
      else onlyB.push(display);
    }
  } else {
    for (const item of a) {
      const row = table.get(key(item))!;
      (row[2] ? both : onlyA).push(item);
      union.push(item);
    }
    for (const item of b) {
      const row = table.get(key(item))!;
      if (!row[1]) onlyB.push(item);
      union.push(item);
    }
  }

  if (o.sort === 'az') {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    for (const list of [onlyA, onlyB, both, union]) list.sort(collator.compare);
  }

  let distinctA = 0;
  let distinctB = 0;
  for (const [, inA, inB] of table.values()) {
    if (inA) distinctA++;
    if (inB) distinctB++;
  }
  return { onlyA, onlyB, both, union, distinctA, distinctB, itemsA: a.length, itemsB: b.length, rows: [...table.values()] };
}

const WORKER_SOURCE = `const compareLists = ${compareLists.toString()};
self.onmessage = (e) => {
  const d = e.data;
  try {
    self.postMessage({ id: d.id, result: compareLists(d.a, d.b, d.opts) });
  } catch (err) {
    self.postMessage({ id: d.id, error: err && err.message ? err.message : String(err) });
  }
};`;

const WORKER_THRESHOLD = 300_000;
const PREVIEW_CHARS = 40_000;

const SAMPLE_A = ['ana.lim@example.org', 'Ben Carter', 'chloe@example.net', 'Dev Patel', 'eli@example.com', 'Farah Haddad', 'Ben Carter'].join('\n');
const SAMPLE_B = ['ben carter', 'Dev Patel ', 'Gus Romero', 'farah haddad', 'hana@example.jp', '', 'Ines Duarte'].join('\n');

const root = document.querySelector<HTMLElement>('[data-tool="compare-lists"]');

if (root) {
  const inputA = $<HTMLTextAreaElement>('#cmp-a', root)!;
  const inputB = $<HTMLTextAreaElement>('#cmp-b', root)!;
  const infoA = $('#cmp-a-info', root)!;
  const infoB = $('#cmp-b-info', root)!;
  const caseBox = $<HTMLInputElement>('#cmp-case', root)!;
  const trimBox = $<HTMLInputElement>('#cmp-trim', root)!;
  const emptyBox = $<HTMLInputElement>('#cmp-empty', root)!;
  const dedupeBox = $<HTMLInputElement>('#cmp-dedupe', root)!;
  const sortSel = $<HTMLSelectElement>('#cmp-sort', root)!;
  const errorEl = $('#cmp-error', root)!;
  const statusEl = $('#cmp-status', root)!;
  const csvBtn = $<HTMLButtonElement>('#cmp-csv', root)!;
  const sampleBtn = $<HTMLButtonElement>('#cmp-sample', root)!;
  const swapBtn = $<HTMLButtonElement>('#cmp-swap', root)!;
  const clearBtn = $<HTMLButtonElement>('#cmp-clear', root)!;

  const KEYS = ['only-a', 'only-b', 'both', 'union'] as const;
  type Key = (typeof KEYS)[number];
  const panes = Object.fromEntries(
    KEYS.map((k) => [
      k,
      {
        box: $<HTMLTextAreaElement>(`#cmp-${k}`, root)!,
        full: $(`#cmp-full-${k}`, root)!,
        count: $(`#cmp-count-${k}`, root)!,
        stat: $(`#cmp-n-${k}`, root)!,
        copy: $<HTMLButtonElement>(`#cmp-copy-${k}`, root)!,
      },
    ])
  ) as Record<Key, { box: HTMLTextAreaElement; full: HTMLElement; count: HTMLElement; stat: HTMLElement; copy: HTMLButtonElement }>;

  const nf = new Intl.NumberFormat('en-AU');
  let runId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latest: CompareResult | null = null;
  let worker: Worker | null = null;
  let workerFailed = false;
  const pending = new Map<number, (r: { result?: CompareResult; error?: string }) => void>();

  function getWorker(): Worker | null {
    if (worker || workerFailed) return worker;
    try {
      worker = new Worker(URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' })));
      worker.onmessage = (e: MessageEvent<{ id: number; result?: CompareResult; error?: string }>) => {
        pending.get(e.data.id)?.(e.data);
        pending.delete(e.data.id);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        workerFailed = true;
        worker = null;
        for (const resolve of pending.values()) resolve({ error: 'worker' });
        pending.clear();
      };
    } catch {
      workerFailed = true;
    }
    return worker;
  }

  async function compare(a: string, b: string, opts: CompareOptions, id: number): Promise<CompareResult> {
    const w = a.length + b.length >= WORKER_THRESHOLD ? getWorker() : null;
    if (!w) return compareLists(a, b, opts);
    const reply = await new Promise<{ result?: CompareResult; error?: string }>((resolve) => {
      pending.set(id, resolve);
      w.postMessage({ id, a, b, opts });
    });
    if (reply.error === 'worker') return compareLists(a, b, opts);
    if (reply.error !== undefined) throw new Error(reply.error);
    return reply.result!;
  }

  function readOptions(): CompareOptions {
    return {
      ignoreCase: caseBox.checked,
      trim: trimBox.checked,
      ignoreEmpty: emptyBox.checked,
      dedupe: dedupeBox.checked,
      sort: sortSel.value === 'az' ? 'az' : 'input',
    };
  }

  /** Fill one result pane; returns true when the box shows a shortened preview. */
  function fill(k: Key, items: string[] | null): boolean {
    const p = panes[k];
    if (!items) {
      p.box.value = '';
      p.full.textContent = '';
      p.count.textContent = '';
      p.stat.textContent = '–';
      p.copy.disabled = true;
      return false;
    }
    const joined = items.join('\n');
    p.full.textContent = joined;
    const shortened = joined.length > PREVIEW_CHARS;
    if (shortened) {
      const cut = joined.lastIndexOf('\n', PREVIEW_CHARS);
      p.box.value = joined.slice(0, cut > 0 ? cut : PREVIEW_CHARS);
    } else {
      p.box.value = joined;
    }
    p.count.textContent = `(${nf.format(items.length)})`;
    p.stat.textContent = nf.format(items.length);
    p.copy.disabled = items.length === 0;
    return shortened;
  }

  const pct = (n: number, d: number): string => (d === 0 ? '0%' : `${Math.round((n / d) * 100)}%`);

  function render(r: CompareResult | null): void {
    latest = r;
    if (!r) {
      for (const k of KEYS) fill(k, null);
      infoA.textContent = infoB.textContent = '';
      statusEl.textContent = '';
      csvBtn.disabled = true;
      return;
    }
    const shortened = [fill('only-a', r.onlyA), fill('only-b', r.onlyB), fill('both', r.both), fill('union', r.union)].some(Boolean);
    infoA.textContent = `${nf.format(r.itemsA)} ${r.itemsA === 1 ? 'item' : 'items'}`;
    infoB.textContent = `${nf.format(r.itemsB)} ${r.itemsB === 1 ? 'item' : 'items'}`;
    csvBtn.disabled = r.rows.length === 0;

    const shared = r.rows.filter((row) => row[1] && row[2]).length;
    let note =
      r.distinctA && r.distinctB
        ? `${nf.format(shared)} of ${nf.format(r.distinctA)} distinct items in A (${pct(shared, r.distinctA)}) also appear in B, and they make up ${pct(shared, r.distinctB)} of B's ${nf.format(r.distinctB)}.`
        : r.distinctA
          ? 'List B is empty, so everything in A is unique to A.'
          : 'List A is empty, so everything in B is unique to B.';
    if (shortened) {
      note += ' Long result boxes show the start of each list; Copy and the CSV include everything.';
    }
    statusEl.textContent = note;
  }

  async function run(): Promise<void> {
    clearTimeout(timer);
    const id = ++runId;
    const a = inputA.value;
    const b = inputB.value;
    errorEl.textContent = '';
    if (a === '' && b === '') {
      render(null);
      return;
    }
    try {
      const r = await compare(a, b, readOptions(), id);
      if (id === runId) render(r);
    } catch (e) {
      if (id !== runId) return;
      render(null);
      errorEl.textContent = `Could not compare these lists: ${e instanceof Error ? e.message : String(e)}`;
    }
  }

  function schedule(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), inputA.value.length + inputB.value.length > 400_000 ? 400 : 150);
  }

  inputA.addEventListener('input', schedule);
  inputB.addEventListener('input', schedule);
  for (const el of [caseBox, trimBox, emptyBox, dedupeBox, sortSel]) el.addEventListener('change', () => void run());

  sampleBtn.addEventListener('click', () => {
    inputA.value = SAMPLE_A;
    inputB.value = SAMPLE_B;
    void run();
  });

  swapBtn.addEventListener('click', () => {
    [inputA.value, inputB.value] = [inputB.value, inputA.value];
    void run();
  });

  clearBtn.addEventListener('click', () => {
    inputA.value = inputB.value = '';
    void run();
    inputA.focus();
  });

  csvBtn.addEventListener('click', () => {
    if (!latest) return;
    const quote = (v: string): string => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = ['item,in_list_a,in_list_b,where'];
    for (const [display, inA, inB] of latest.rows) {
      const where = inA && inB ? 'both' : inA ? 'only A' : 'only B';
      lines.push(`${quote(display)},${inA},${inB},${where}`);
    }
    downloadText(`${lines.join('\r\n')}\r\n`, 'list-comparison.csv', 'text/csv');
  });

  void run();
}
