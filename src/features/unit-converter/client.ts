import { $, $$ } from '../../lib/dom';
import { copyText } from '../../lib/clipboard';
import { CATEGORIES, convert, describe, formatValue, getCategory, getUnit, parseValue, unitLabel, type Category } from './units';

const START_VALUE: Record<string, string> = { temperature: '20' };

const root = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>('[data-tool="unit-converter"]');
if (root) init(root);

function init(root: HTMLElement): void {
  const catBtns = $$<HTMLButtonElement>('[data-unit-cat]', root);
  const aVal = $<HTMLInputElement>('#unit-a-val', root)!;
  const bVal = $<HTMLInputElement>('#unit-b-val', root)!;
  const aUnit = $<HTMLSelectElement>('#unit-a-unit', root)!;
  const bUnit = $<HTMLSelectElement>('#unit-b-unit', root)!;
  const swapBtn = $<HTMLButtonElement>('#unit-swap', root)!;
  const diffRow = $('#unit-diff-row', root)!;
  const diffBox = $<HTMLInputElement>('#unit-diff', root)!;
  const error = $('#unit-error', root)!;
  const head = $('#unit-head', root)!;
  const rule = $('#unit-rule', root)!;
  const tableLabel = $('#unit-table-label', root)!;
  const sfSel = $<HTMLSelectElement>('#unit-sf', root)!;
  const copyAllBtn = $<HTMLButtonElement>('#unit-copy-all', root)!;
  const table = $<HTMLUListElement>('#unit-table', root)!;

  let cat: Category = CATEGORIES[0]!;
  let source: 'a' | 'b' = 'a';
  let rows = new Map<string, { li: HTMLLIElement; val: HTMLElement }>();

  function fillSelect(sel: HTMLSelectElement, selected: string): void {
    sel.replaceChildren(
      ...cat.units.map((x) => {
        const o = document.createElement('option');
        o.value = x.id;
        o.textContent = unitLabel(x);
        o.selected = x.id === selected;
        return o;
      })
    );
  }

  function buildTable(): void {
    rows = new Map();
    table.replaceChildren(
      ...cat.units.map((x) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        name.className = 'unit-name';
        name.textContent = unitLabel(x);
        const val = document.createElement('code');
        val.className = 'unit-val';
        val.textContent = '–';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-ghost btn-sm';
        btn.textContent = 'Copy';
        btn.dataset.unitCopy = x.id;
        btn.setAttribute('aria-label', `Copy the value in ${x.plural}`);
        li.append(name, val, btn);
        rows.set(x.id, { li, val });
        return li;
      })
    );
  }

  function setCategory(id: string): void {
    cat = getCategory(id);
    for (const b of catBtns) {
      const on = b.dataset.unitCat === cat.id;
      b.setAttribute('aria-pressed', String(on));
      b.classList.toggle('btn-primary', on);
    }
    fillSelect(aUnit, cat.from);
    fillSelect(bUnit, cat.to);
    diffRow.hidden = cat.id !== 'temperature';
    diffBox.checked = false;
    aVal.value = START_VALUE[cat.id] ?? '1';
    source = 'a';
    buildTable();
  }

  function sf(): number {
    return Number(sfSel.value) || 10;
  }

  function render(): void {
    const srcIn = source === 'a' ? aVal : bVal;
    const dstIn = source === 'a' ? bVal : aVal;
    const srcUnit = (source === 'a' ? aUnit : bUnit).value;
    const dstUnit = (source === 'a' ? bUnit : aUnit).value;
    const difference = cat.id === 'temperature' && diffBox.checked;
    const d = describe(cat, srcUnit, dstUnit, sf(), difference);
    head.textContent = d.head;
    rule.textContent = d.rule;
    const unitName = cat.label.toLowerCase();

    const raw = srcIn.value;
    if (raw.trim() === '') {
      error.textContent = '';
      dstIn.value = '';
      tableLabel.textContent = `Every ${unitName} unit`;
      for (const r of rows.values()) r.val.textContent = '–';
      return;
    }
    const v = parseValue(raw);
    if (v === null) {
      error.textContent = 'Type a number such as 12.5, 1,250, -40, 3e8 or 1/2. Use a full stop for decimals.';
      dstIn.value = '';
      for (const r of rows.values()) r.val.textContent = '–';
      return;
    }
    error.textContent = '';
    if (cat.id === 'temperature' && !difference && convert(cat, v, srcUnit, 'K') < -1e-9) {
      error.textContent =
        'That is below absolute zero (0 K, which is −273.15 °C or −459.67 °F), and no temperature can be lower. Tick the difference box if you meant a change in temperature.';
    }
    dstIn.value = formatValue(convert(cat, v, srcUnit, dstUnit, difference), sf());
    const src = getUnit(cat, srcUnit);
    tableLabel.textContent = `${formatValue(v, sf())} ${Math.abs(v) === 1 ? src.name : src.plural} in every ${unitName} unit`;
    for (const [id, r] of rows) {
      r.val.textContent = formatValue(convert(cat, v, srcUnit, id, difference), sf());
      r.li.classList.toggle('unit-src', id === srcUnit);
    }
  }

  aVal.addEventListener('input', () => {
    source = 'a';
    render();
  });
  bVal.addEventListener('input', () => {
    source = 'b';
    render();
  });
  for (const sel of [aUnit, bUnit, sfSel]) sel.addEventListener('change', render);
  diffBox.addEventListener('change', render);

  swapBtn.addEventListener('click', () => {
    const a = aUnit.value;
    aUnit.value = bUnit.value;
    bUnit.value = a;
    if (source === 'b') aVal.value = bVal.value;
    source = 'a';
    render();
  });

  for (const b of catBtns) {
    b.addEventListener('click', () => {
      setCategory(b.dataset.unitCat!);
      render();
    });
  }

  table.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-unit-copy]');
    if (!btn) return;
    const row = rows.get(btn.dataset.unitCopy!);
    if (row && row.val.textContent !== '–') void copyText(row.val.textContent ?? '');
  });

  copyAllBtn.addEventListener('click', () => {
    const lines = cat.units.map((x) => `${unitLabel(x)}\t${rows.get(x.id)?.val.textContent ?? ''}`);
    void copyText(`${tableLabel.textContent}\n${lines.join('\n')}`);
  });

  for (const b of [...catBtns, swapBtn, copyAllBtn]) b.disabled = false;
  setCategory(cat.id);
  render();
}
