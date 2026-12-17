import { $, onInput } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { copyText } from '../../lib/clipboard';
import { xmlToJson, jsonToXml, type Counts } from './convert';

const root = document.querySelector<HTMLElement>('[data-tool="xml-to-json"]');

if (root) {
  const input = $<HTMLTextAreaElement>('#x2j-input', root)!;
  const output = $<HTMLTextAreaElement>('#x2j-output', root)!;
  const inputLabel = $('#x2j-input-label', root)!;
  const outputLabel = $('#x2j-output-label', root)!;
  const inputCount = $('#x2j-input-count', root)!;
  const optsXml = $('#x2j-opts-xml', root)!;
  const optsJson = $('#x2j-opts-json', root)!;
  const arraysBox = $<HTMLInputElement>('#x2j-arrays', root)!;
  const typesBox = $<HTMLInputElement>('#x2j-types', root)!;
  const rootName = $<HTMLInputElement>('#x2j-root', root)!;
  const itemName = $<HTMLInputElement>('#x2j-item', root)!;
  const declBox = $<HTMLInputElement>('#x2j-decl', root)!;
  const indentSelect = $<HTMLSelectElement>('#x2j-indent', root)!;
  const swapBtn = $<HTMLButtonElement>('#x2j-swap', root)!;
  const directionBadge = $('#x2j-direction', root)!;
  const errorEl = $('#x2j-error', root)!;
  const contextEl = $('#x2j-context', root)!;
  const noteEl = $('#x2j-note', root)!;
  const statElements = $('#x2j-stat-elements', root)!;
  const statAttrs = $('#x2j-stat-attrs', root)!;
  const statSize = $('#x2j-stat-size', root)!;
  const statLines = $('#x2j-stat-lines', root)!;

  // A library loans export: attributes, a repeated element, one element with
  // both an attribute and text, and a number with a trailing zero.
  const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<library branch="Newtown">
  <loan id="L-5520" overdue="false">
    <title>The Shipping News</title>
    <due>2026-04-02</due>
  </loan>
  <loan id="L-5521" overdue="true">
    <title lang="fr">Le Petit Prince</title>
    <due>2026-03-28</due>
    <fine currency="AUD">3.50</fine>
  </loan>
</library>`;
  const SAMPLE_JSON = `{
  "greenhouse": {
    "@site": "Bay 7",
    "sensor": [
      { "@id": "T1", "#text": 21.5 },
      { "@id": "T2", "#text": 19.75 }
    ],
    "vents": { "open": true, "angle": 35 },
    "notes": ["Mist at 06:00", "Shade cloth & fans on above 28 °C"]
  }
}`;

  /** Text boxes lay out at roughly 0.3 ms per KB; past this the output box shows a preview. */
  const PREVIEW_CHARS = 500_000;
  /** Above this the conversion waits for the Convert button instead of running per keystroke. */
  const LIVE_LIMIT = 300_000;

  let direction: 'x2j' | 'j2x' = 'x2j';
  let fullOutput = '';

  // ---------- helpers ----------

  const byteSize = (s: string) => new Blob([s]).size;

  function lineBounds(text: string, line: number): [number, number] {
    let start = 0;
    for (let n = 1; n < line; n++) {
      const nl = text.indexOf('\n', start);
      if (nl === -1) break;
      start = nl + 1;
    }
    const nl = text.indexOf('\n', start);
    return [start, nl === -1 ? text.length : nl];
  }

  function posToLineCol(text: string, pos: number): { line: number; col: number } {
    let line = 1;
    let lineStart = 0;
    const end = Math.min(pos, text.length);
    for (let i = 0; i < end; i++) {
      if (text.charCodeAt(i) === 10) {
        line++;
        lineStart = i + 1;
      }
    }
    return { line, col: end - lineStart + 1 };
  }

  function contextFor(text: string, line: number, col: number): string {
    const width = String(line).length;
    const gutter = (n: number | null) => `${n === null ? ' '.repeat(width) : String(n).padStart(width)} | `;
    const show = (n: number) => {
      const [a, b] = lineBounds(text, n);
      return text.slice(a, b).replace(/\r$/, '').replace(/\t/g, ' ');
    };
    const from = col > 60 ? col - 50 : 1;
    const clip = (s: string) => {
      let out = s.slice(from - 1, from - 1 + 90);
      if (from > 1) out = `…${out}`;
      if (s.length > from - 1 + 90) out += '…';
      return out;
    };
    const errLine = show(line);
    const rows: string[] = [];
    if (line > 1) rows.push(gutter(line - 1) + clip(show(line - 1)));
    rows.push(gutter(line) + clip(errLine));
    const caretAt = Math.min(col, errLine.length + 1) - from + (from > 1 ? 1 : 0);
    rows.push(gutter(null) + ' '.repeat(Math.max(0, caretAt)) + '^');
    return rows.join('\n');
  }

  function tidy(message: string): string {
    const m = message.trim().replace(/\s+/g, ' ').replace(/\.$/, '');
    return m.charAt(0).toUpperCase() + m.slice(1);
  }

  let errorNs: string | null | undefined;
  function parserErrorNs(): string | null {
    if (errorNs === undefined) {
      const bad = new DOMParser().parseFromString('<', 'application/xml');
      errorNs = bad.getElementsByTagName('parsererror')[0]?.namespaceURI ?? null;
    }
    return errorNs;
  }

  interface Issue {
    message: string;
    line: number | null;
    col: number | null;
  }

  function xmlIssue(doc: Document): Issue | null {
    const ns = parserErrorNs();
    const found = ns ? doc.getElementsByTagNameNS(ns, 'parsererror') : doc.getElementsByTagName('parsererror');
    const pe = found[0];
    if (!pe) return null;
    const raw = pe.textContent ?? '';
    const lib = /line (\d+) at column (\d+):\s*([^\n]+)/i.exec(raw);
    if (lib) return { line: Number(lib[1]), col: Number(lib[2]), message: tidy(lib[3]!) };
    const fx = /XML Parsing Error:\s*([^\n]+)[\s\S]*?Line Number (\d+), Column (\d+)/i.exec(raw);
    if (fx) return { line: Number(fx[2]), col: Number(fx[3]), message: tidy(fx[1]!) };
    return { line: null, col: null, message: tidy(raw).slice(0, 200) || 'The document is not well-formed' };
  }

  function jsonIssue(err: unknown, text: string): Issue {
    const raw = err instanceof Error ? err.message : String(err);
    const message = tidy(raw.replace(/^JSON\.parse:\s*/, '').replace(/ at line \d+ column \d+ of the JSON data$/, '')).slice(0, 180);
    const lc = /line (\d+) column (\d+)/i.exec(raw);
    if (lc) return { line: Number(lc[1]), col: Number(lc[2]), message };
    const pos = /position (\d+)/i.exec(raw);
    if (pos) return { ...posToLineCol(text, Number(pos[1])), message };
    return { line: null, col: null, message };
  }

  // ---------- output ----------

  function setOutput(text: string): void {
    fullOutput = text;
    let shown = text;
    if (text.length > PREVIEW_CHARS) {
      const cut = text.lastIndexOf('\n', PREVIEW_CHARS);
      shown = text.slice(0, cut > PREVIEW_CHARS / 2 ? cut : PREVIEW_CHARS);
    }
    output.value = shown;
    statSize.textContent = text ? formatBytes(byteSize(text)) : '–';
    let lines = text ? 1 : 0;
    for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) lines++;
    statLines.textContent = text ? lines.toLocaleString() : '–';
  }

  function setNotes(notes: string[]): void {
    if (fullOutput.length > output.value.length) {
      notes.push(
        `The result is ${formatBytes(byteSize(fullOutput))}, so the box shows only the first part. Copy and Download include all of it.`
      );
    }
    noteEl.textContent = notes.join(' ');
    noteEl.hidden = notes.length === 0;
  }

  function setCounts(c: Counts | null): void {
    statElements.textContent = c ? c.elements.toLocaleString() : '–';
    statAttrs.textContent = c ? c.attributes.toLocaleString() : '–';
  }

  function clearResult(): void {
    errorEl.textContent = '';
    contextEl.hidden = true;
    contextEl.textContent = '';
    setOutput('');
    setNotes([]);
    setCounts(null);
  }

  function showIssue(kind: string, issue: Issue, text: string): void {
    clearResult();
    if (issue.line !== null && issue.col !== null) {
      errorEl.textContent = `Invalid ${kind} at line ${issue.line}, column ${issue.col}: ${issue.message}.`;
      contextEl.textContent = contextFor(text, issue.line, issue.col);
      contextEl.hidden = false;
    } else {
      errorEl.textContent = `Invalid ${kind}: ${issue.message}.`;
    }
  }

  const indentUnit = () => ' '.repeat(Number(indentSelect.value));

  // ---------- conversion ----------

  function convert(): void {
    const raw = input.value;
    const text = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
    if (!text.trim()) {
      clearResult();
      return;
    }

    if (direction === 'x2j') {
      const doc = new DOMParser().parseFromString(text, 'application/xml');
      const issue = xmlIssue(doc);
      if (issue) {
        showIssue('XML', issue, text);
        return;
      }
      const counts: Counts = { elements: 0, attributes: 0 };
      let json: string;
      try {
        const value = xmlToJson(doc, { alwaysArray: arraysBox.checked, detectTypes: typesBox.checked }, counts);
        json = indentSelect.value === '0' ? JSON.stringify(value) : JSON.stringify(value, null, indentUnit());
      } catch {
        clearResult();
        errorEl.textContent = 'This document is nested too deeply to convert in the browser.';
        return;
      }
      errorEl.textContent = '';
      contextEl.hidden = true;
      setOutput(json);
      setCounts(counts);
      const notes: string[] = [];
      const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT | NodeFilter.SHOW_PROCESSING_INSTRUCTION);
      let dropped = 0;
      while (walker.nextNode()) dropped++;
      if (dropped) {
        notes.push(
          `${dropped.toLocaleString()} comment${dropped === 1 ? ' or processing instruction was' : 's or processing instructions were'} left out, because JSON has nowhere to keep them.`
        );
      }
      setNotes(notes);
      return;
    }

    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (err) {
      showIssue('JSON', jsonIssue(err, text), text);
      return;
    }
    let result: ReturnType<typeof jsonToXml>;
    try {
      result = jsonToXml(value, {
        rootName: rootName.value.trim() || 'root',
        itemName: itemName.value.trim() || 'item',
        declaration: declBox.checked,
        indent: indentSelect.value === '0' ? '' : indentUnit(),
      });
    } catch {
      clearResult();
      errorEl.textContent = 'This JSON is nested too deeply to convert in the browser.';
      return;
    }
    errorEl.textContent = '';
    contextEl.hidden = true;
    setOutput(result.xml);
    setCounts(result.counts);
    const notes: string[] = [];
    if (result.renamed.length) {
      const [from, to] = result.renamed[0]!;
      const more = result.renamed.length - 1;
      notes.push(
        `${result.renamed.length} key${result.renamed.length === 1 ? ' is' : 's are'} not a valid XML name and ${result.renamed.length === 1 ? 'was' : 'were'} renamed: "${from}" became ${to}${more ? ` (and ${more} more)` : ''}.`
      );
    }
    if (result.replacedChars) {
      notes.push(`${result.replacedChars} control character${result.replacedChars === 1 ? '' : 's'} that XML 1.0 cannot store became U+FFFD.`);
    }
    setNotes(notes);
  }

  // ---------- controls ----------

  function updateCount(): void {
    const n = input.value.length;
    let msg = n ? `${n.toLocaleString()} character${n === 1 ? '' : 's'} · ${formatBytes(byteSize(input.value))}` : '0 characters';
    if (n > LIVE_LIMIT) msg += '. Large input: press Convert to run it.';
    inputCount.textContent = msg;
  }

  function updateControls(): void {
    const x2j = direction === 'x2j';
    inputLabel.textContent = x2j ? 'XML input' : 'JSON input';
    outputLabel.textContent = x2j ? 'JSON output' : 'XML output';
    directionBadge.textContent = x2j ? 'XML to JSON' : 'JSON to XML';
    swapBtn.textContent = x2j ? 'Swap (JSON to XML)' : 'Swap (XML to JSON)';
    optsXml.hidden = !x2j;
    optsJson.hidden = x2j;
    input.placeholder = x2j
      ? 'Paste XML, e.g. <parcel ref="PX-41"><kg>2.4</kg></parcel>'
      : 'Paste JSON, e.g. {"parcel": {"@ref": "PX-41", "kg": 2.4}}';
    output.placeholder = x2j ? 'JSON appears here as you type' : 'XML appears here as you type';
  }

  const liveConvert = () => {
    updateCount();
    if (input.value.length <= LIVE_LIMIT) convert();
  };

  onInput(input, liveConvert, 250);
  for (const el of [arraysBox, typesBox, declBox, indentSelect]) el.addEventListener('change', convert);
  onInput(rootName, convert, 250);
  onInput(itemName, convert, 250);

  $('#x2j-convert', root)!.addEventListener('click', () => {
    if (!input.value.trim()) {
      clearResult();
      errorEl.textContent = `Nothing to convert yet. Paste ${direction === 'x2j' ? 'XML' : 'JSON'} above or load the sample.`;
      return;
    }
    convert();
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      convert();
    }
  });

  swapBtn.addEventListener('click', () => {
    const carried = fullOutput || input.value;
    direction = direction === 'x2j' ? 'j2x' : 'x2j';
    input.value = carried;
    updateControls();
    updateCount();
    convert();
  });

  $('#x2j-sample', root)!.addEventListener('click', () => {
    input.value = direction === 'x2j' ? SAMPLE_XML : SAMPLE_JSON;
    updateCount();
    convert();
  });

  $('#x2j-clear', root)!.addEventListener('click', () => {
    input.value = '';
    clearResult();
    updateCount();
    input.focus();
  });

  $('#x2j-copy', root)!.addEventListener('click', () => {
    if (!fullOutput) {
      showToast('Nothing to copy yet', 'error');
      return;
    }
    void copyText(fullOutput);
  });

  $('#x2j-download', root)!.addEventListener('click', () => {
    if (!fullOutput) {
      showToast('Nothing to download yet: convert something first', 'error');
      return;
    }
    const json = direction === 'x2j';
    downloadText(`${fullOutput}\n`, json ? 'converted.json' : 'converted.xml', json ? 'application/json' : 'application/xml');
  });

  updateControls();
  updateCount();
  // A browser restoring the text box after a back navigation gets a result too.
  if (input.value.trim()) convert();
}
