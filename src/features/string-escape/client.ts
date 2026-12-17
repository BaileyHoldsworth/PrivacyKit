import { $, $$, onInput } from '../../lib/dom';
import { downloadText } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { escape, unescape, EscapeError, type Mode, type Options } from './escapes';

const root = document.querySelector<HTMLElement>('[data-tool="string-escape"]');

if (root) {
  const mode = $<HTMLSelectElement>('#esc-mode', root)!;
  const dir = $<HTMLSelectElement>('#esc-dir', root)!;
  const swapBtn = $<HTMLButtonElement>('#esc-swap', root)!;
  const ascii = $<HTMLInputElement>('#esc-ascii', root)!;
  const wrap = $<HTMLInputElement>('#esc-wrap', root)!;
  const quote = $<HTMLSelectElement>('#esc-quote', root)!;
  const plus = $<HTMLInputElement>('#esc-plus', root)!;
  const strict = $<HTMLInputElement>('#esc-strict', root)!;
  const dialect = $<HTMLSelectElement>('#esc-dialect', root)!;
  const delim = $<HTMLSelectElement>('#esc-delim', root)!;
  const always = $<HTMLInputElement>('#esc-always', root)!;
  const formula = $<HTMLInputElement>('#esc-formula', root)!;
  const note = $('#esc-note', root)!;
  const input = $<HTMLTextAreaElement>('#esc-input', root)!;
  const inputLabel = $('#esc-input-label', root)!;
  const output = $<HTMLTextAreaElement>('#esc-output', root)!;
  const outputLabel = $('#esc-output-label', root)!;
  const info = $('#esc-info', root)!;
  const error = $('#esc-error', root)!;
  const sampleBtn = $<HTMLButtonElement>('#esc-sample', root)!;
  const clearBtn = $<HTMLButtonElement>('#esc-clear', root)!;
  const downloadBtn = $<HTMLButtonElement>('#esc-download', root)!;
  const optionEls = $$<HTMLElement>('[data-for]', root);

  const SAMPLE = 'Mere\'s "café" note:\n\t5 < 7 & 20% off, path C:\\temp';
  const MAX = 1024 * 1024;

  const LABEL: Record<Mode, string> = {
    json: 'JSON string',
    js: 'JavaScript string',
    c: 'C / C++ string',
    java: 'Java / C# string',
    html: 'HTML text',
    attr: 'HTML attribute value',
    xml: 'XML text',
    url: 'URL component',
    regex: 'regex literal',
    sql: 'SQL string literal',
    csv: 'CSV field',
    shell: 'shell argument',
  };

  const NOTES: Record<Mode, string> = {
    json: 'Escapes " and \\, turns line breaks, tabs and other control characters into \\n, \\t or \\u00XX, and writes U+2028 and U+2029 as \\u escapes. Leave quotes off if you are pasting between existing ones.',
    js: 'Escapes the backslash, the chosen quote, control characters and line separators; in a template literal it also escapes ${ so nothing is interpolated. It does not make text safe inside an HTML <script> block, where a literal </script> still ends the block.',
    c: 'Escapes \\ and ", the named controls (\\n \\t \\r \\a \\b \\f \\v), other control characters as three-digit octal, and ?? as ?\\? so no trigraph can form. Non-ASCII can become \\u or \\U universal character names.',
    java: 'Escapes \\ and ", \\n \\t \\r \\b \\f, and other control characters as \\u escapes, which both Java and C# read. Non-ASCII can be written as \\u escapes, with characters beyond U+FFFF as a surrogate pair.',
    html: 'Replaces & < and > with entities, which is enough for text between tags. Not enough for attribute values, and no escaping makes text safe inside <script> or <style>, in event-handler attributes or in javascript: URLs.',
    attr: 'Escapes & < > " and \' so the value is safe inside a quoted attribute, single or double. Always quote the attribute: a space breaks an unquoted one. Escaping does not vet a URL, so check href and src values for javascript: separately.',
    xml: 'Writes the five predefined entities &amp; &lt; &gt; &quot; &apos;, safe in text and in attributes. XML 1.0 bans most control characters outright, even as &#1;, so the tool refuses them rather than emit a document parsers reject.',
    url: 'Percent-encodes UTF-8 bytes of everything except letters, digits and - _ . ~ (and ! \' ( ) * unless strict is ticked), like encodeURIComponent. Use it on one query value or path segment, never a whole URL, or the :// and ? get encoded too.',
    regex: 'Puts a backslash before ^ $ \\ . * + ? ( ) [ ] { } | and / so the text matches literally in JavaScript (u and v flags too), PCRE, Python, Java and .NET. Not for POSIX basic regex (grep or sed without -E), where \\( and \\{ mean grouping.',
    sql: 'Doubles each single quote, as the SQL standard requires; the MySQL dialect also backslash-escapes \\, quotes, NUL, line breaks and Ctrl-Z. This is a last resort: parameterised queries are the real defence against SQL injection, and table names and LIKE wildcards need different handling.',
    csv: 'Follows RFC 4180: a value containing the delimiter, a double quote, a line break or edge spaces is wrapped in double quotes with inner quotes doubled. The whole input is one field. The formula option guards against CSV injection when a spreadsheet opens the file.',
    shell: 'Wraps the value in single quotes, inside which sh, bash, zsh and dash take every character literally, and writes an embedded \' as \'\\\'\'. Safe for one argument on POSIX shells; Windows cmd.exe and PowerShell quote differently.',
  };

  function options(): Options {
    return {
      asciiOnly: ascii.checked,
      wrap: wrap.checked,
      quote: quote.value as Options['quote'],
      plus: plus.checked,
      strictUrl: strict.checked,
      sqlDialect: dialect.value as Options['sqlDialect'],
      csvDelimiter: (delim.value === 'tab' ? '\t' : delim.value) as Options['csvDelimiter'],
      csvAlways: always.checked,
      csvFormula: formula.checked,
    };
  }

  function applyMode(): void {
    const m = mode.value as Mode;
    const escaping = dir.value === 'escape';
    for (const el of optionEls) {
      const forModes = (el.dataset.for ?? '').split(' ');
      const dirOk = !el.dataset.dir || el.dataset.dir === dir.value;
      el.hidden = !(forModes.includes(m) && dirOk);
    }
    note.textContent = NOTES[m];
    inputLabel.textContent = escaping ? 'Text to escape' : `Escaped ${LABEL[m]} to unescape`;
    outputLabel.textContent = escaping ? `Escaped ${LABEL[m]}` : 'Unescaped text';
    input.placeholder = escaping ? 'Type or paste the raw text' : `Paste an escaped ${LABEL[m]}`;
  }

  function convert(): void {
    const m = mode.value as Mode;
    const raw = input.value;
    error.textContent = '';
    if (!raw) {
      output.value = '';
      info.textContent = '';
      return;
    }
    if (raw.length > MAX) {
      output.value = '';
      info.textContent = '';
      error.textContent = `That is ${(raw.length / 1048576).toFixed(1)} million characters; this page converts up to about 1 million at a time, so split the text first.`;
      return;
    }
    try {
      const res = dir.value === 'escape' ? escape(m, raw, options()) : unescape(m, raw, options());
      output.value = res.text;
      const counts = `${raw.length.toLocaleString()} ${raw.length === 1 ? 'character' : 'characters'} in, ${res.text.length.toLocaleString()} out.`;
      info.textContent = res.note ? `${counts} ${res.note}` : counts;
    } catch (e) {
      output.value = '';
      info.textContent = '';
      error.textContent = e instanceof EscapeError ? e.message : `Could not convert: ${(e as Error).message}`;
    }
  }

  onInput(input, convert, 150);
  for (const el of [mode, dir]) {
    el.addEventListener('change', () => {
      applyMode();
      convert();
    });
  }
  for (const el of [ascii, wrap, quote, plus, strict, dialect, delim, always, formula]) el.addEventListener('change', convert);

  swapBtn.addEventListener('click', () => {
    const out = output.value;
    dir.value = dir.value === 'escape' ? 'unescape' : 'escape';
    if (out) input.value = out;
    applyMode();
    convert();
    input.focus();
  });

  sampleBtn.addEventListener('click', () => {
    if (dir.value === 'escape') {
      input.value = SAMPLE;
    } else {
      try {
        input.value = escape(mode.value as Mode, SAMPLE, options()).text;
      } catch {
        input.value = SAMPLE;
      }
    }
    convert();
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    convert();
    input.focus();
  });

  downloadBtn.addEventListener('click', () => {
    if (!output.value) {
      showToast('Nothing to download yet', 'error');
      return;
    }
    downloadText(output.value, dir.value === 'escape' ? `escaped-${mode.value}.txt` : 'unescaped.txt');
  });

  applyMode();
  convert();
}
