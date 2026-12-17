import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PDFDocument } from 'pdf-lib';
import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import {
  isPdfFile,
  loadPdfLib,
  openPdf,
  PdfPasswordError,
  readBytes,
  sweepUnreachable,
  withSuffix,
  type PdfLib,
} from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="unlock-pdf"]');

/** What protects the file, as far as can be told before it is opened. */
interface Protection {
  encrypted: boolean;
  /** Human label for the cipher, e.g. "AES-256"; null when unknown. */
  cipher: string | null;
  /** True for certificate (public-key) security, which no password opens. */
  certificate: boolean;
}

/** pdf.js permission bits (PDF 32000-1, table 22) with plain labels. */
const PERMISSIONS: [number, string][] = [
  [0x04, 'Printing'],
  [0x800, 'Printing at full quality'],
  [0x10, 'Copying text and images'],
  [0x200, 'Text access for screen readers'],
  [0x08, 'Editing page content'],
  [0x20, 'Adding comments and markup'],
  [0x100, 'Filling in form fields'],
  [0x400, 'Inserting, rotating or deleting pages'],
];

const MAX_BYTES = 200 * 1024 * 1024;

if (root) {
  const dropzone = $('#ulk-dropzone', root)!;
  const dropTitle = $('#ulk-drop-title', root)!;
  const statName = $('#ulk-stat-name', root)!;
  const statPages = $('#ulk-stat-pages', root)!;
  const statProt = $('#ulk-stat-prot', root)!;
  const statCipher = $('#ulk-stat-cipher', root)!;
  const pwGroup = $('#ulk-pw-group', root)!;
  const errorEl = $('#ulk-error', root)!;
  const form = $<HTMLFormElement>('#ulk-form', root)!;
  const pwInput = $<HTMLInputElement>('#ulk-password', root)!;
  const pwError = $('#ulk-password-error', root)!;
  const showBox = $<HTMLInputElement>('#ulk-show', root)!;
  const permsList = $<HTMLUListElement>('#ulk-perms', root)!;
  const goBtn = $<HTMLButtonElement>('#ulk-go', root)!;
  const againBtn = $<HTMLButtonElement>('#ulk-again', root)!;
  const clearBtn = $<HTMLButtonElement>('#ulk-clear', root)!;
  const statusEl = $('#ulk-status', root)!;
  const reportWrap = $('#ulk-report-wrap', root)!;
  const reportList = $<HTMLUListElement>('#ulk-report', root)!;
  const IDLE_STATUS = statusEl.textContent?.trim() ?? '';

  type Kind = 'user' | 'owner' | 'none';

  let gen = 0;
  let busy = false;
  let fileName = '';
  let bytes: Uint8Array | null = null;
  let kind: Kind | null = null;
  let protection: Protection | null = null;
  let view: PDFDocumentProxy | null = null;
  let output: { blob: Blob; name: string } | null = null;

  const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

  // ---------- Inspecting the encryption dictionary ----------

  /** Read /Encrypt from the trailer with pdf-lib, which parses it without a password. */
  function describe(lib: PdfLib, doc: PDFDocument): Protection {
    const { PDFDict, PDFName, PDFNumber } = lib;
    const enc = doc.context.lookup(doc.context.trailerInfo.Encrypt);
    if (!(enc instanceof PDFDict)) return { encrypted: false, cipher: null, certificate: false };
    const num = (d: { lookup(key: ReturnType<typeof PDFName.of>): unknown }, key: string) => {
      const v = d.lookup(PDFName.of(key));
      return v instanceof PDFNumber ? v.asNumber() : undefined;
    };
    const filter = enc.lookup(PDFName.of('Filter'));
    const certificate = filter instanceof PDFName && filter.asString() !== '/Standard';
    const v = num(enc, 'V') ?? 0;
    let cipher: string | null = null;
    if (v === 1) cipher = 'RC4 40-bit';
    else if (v === 2 || v === 3) cipher = `RC4 ${num(enc, 'Length') ?? 40}-bit`;
    else if (v === 5) cipher = 'AES-256';
    else if (v === 4) {
      const cf = enc.lookup(PDFName.of('CF'));
      const stmf = enc.lookup(PDFName.of('StmF'));
      const filterName = stmf instanceof PDFName ? stmf.asString().slice(1) : 'StdCF';
      const entry = cf instanceof PDFDict ? cf.lookup(PDFName.of(filterName)) : undefined;
      const cfm = entry instanceof PDFDict ? entry.lookup(PDFName.of('CFM')) : undefined;
      const method = cfm instanceof PDFName ? cfm.asString() : '';
      cipher = method === '/AESV2' ? 'AES-128' : method === '/AESV3' ? 'AES-256' : method === '/V2' ? 'RC4 128-bit' : null;
    }
    return { encrypted: true, cipher, certificate };
  }

  /** Fallback when pdf-lib can't parse the file: look for /Encrypt near either end. */
  function sniff(data: Uint8Array): Protection {
    const span = 65536;
    const text = (a: number, b: number) => new TextDecoder('latin1').decode(data.subarray(a, b));
    const hay = text(0, Math.min(span, data.length)) + text(Math.max(0, data.length - span), data.length);
    return { encrypted: /\/Encrypt\s*\d+\s+\d+\s+R/.test(hay), cipher: null, certificate: false };
  }

  async function inspect(data: Uint8Array): Promise<Protection> {
    try {
      const lib = await loadPdfLib();
      const doc = await lib.PDFDocument.load(data, {
        ignoreEncryption: true,
        updateMetadata: false,
        parseSpeed: lib.ParseSpeeds.Fastest,
      });
      return describe(lib, doc);
    } catch {
      return sniff(data);
    }
  }

  function protectionLabel(): string {
    if (!protection || !kind) return '–';
    if (kind === 'none') return 'None';
    return kind === 'user' ? 'Open password' : 'Permissions only';
  }

  async function showPermissions(doc: PDFDocumentProxy): Promise<number> {
    let allowed: Set<number> | null = null;
    try {
      allowed = await doc.getPermissions();
    } catch {
      allowed = null;
    }
    permsList.replaceChildren();
    if (!allowed) return 0;
    let blocked = 0;
    for (const [flag, label] of PERMISSIONS) {
      const ok = allowed.has(flag);
      if (!ok) blocked++;
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = label;
      const verdict = document.createElement('span');
      verdict.className = 'ulk-verdict';
      verdict.textContent = ok ? 'Allowed' : 'Blocked';
      li.append(name, verdict);
      permsList.append(li);
    }
    return blocked;
  }

  // ---------- State ----------

  function refresh(): void {
    const loaded = bytes !== null;
    const needsPw = kind === 'user' && !view;
    pwInput.disabled = busy || !needsPw;
    showBox.disabled = busy || !needsPw;
    goBtn.disabled = busy || !loaded || kind === 'none' || kind === null;
    goBtn.textContent = busy
      ? 'Working…'
      : kind === 'owner'
        ? 'Remove restrictions and download'
        : 'Unlock and download';
    againBtn.hidden = !output;
    againBtn.disabled = busy;
    clearBtn.disabled = busy || (!loaded && !errorEl.textContent);
    dropzone.classList.toggle('is-compact', loaded);
    dropTitle.textContent = loaded ? 'Open a different PDF: drop it here or click' : 'Drop a protected PDF here or click to browse';
    statProt.textContent = protectionLabel();
    statCipher.textContent = kind && kind !== 'none' && protection?.cipher ? `Encrypted with ${protection.cipher}` : '';
    // A permissions-only or unencrypted file never needs the password box.
    pwGroup.hidden = kind === 'owner' || kind === 'none';
  }

  function reset(): void {
    gen++;
    if (view) void view.loadingTask.destroy();
    view = null;
    bytes = null;
    kind = null;
    protection = null;
    output = null;
    fileName = '';
    pwInput.value = '';
    pwInput.type = 'password';
    showBox.checked = false;
    pwError.textContent = '';
    errorEl.textContent = '';
    permsList.replaceChildren();
    reportList.replaceChildren();
    reportWrap.hidden = true;
    statName.textContent = '–';
    statPages.textContent = '–';
    statusEl.textContent = IDLE_STATUS;
  }

  // ---------- Loading ----------

  async function loadFile(file: File): Promise<void> {
    reset();
    const my = gen;
    const label = file.name || 'This file';
    statusEl.textContent = `Reading ${label}…`;
    refresh();
    const fail = (msg: string) => {
      if (my !== gen) return;
      bytes = null;
      errorEl.textContent = msg;
      statusEl.textContent = 'Nothing was opened.';
      refresh();
    };
    if (file.size === 0) return fail(`“${label}” is empty (0 bytes), so there is nothing to unlock.`);
    if (file.size > MAX_BYTES) return fail(`“${label}” is ${formatBytes(file.size)}, over the 200 MB limit for rebuilding a PDF inside the browser.`);
    if (!(await isPdfFile(file).catch(() => false)))
      return fail(`“${label}” isn’t a PDF. Choose a file ending in .pdf.`);
    let data: Uint8Array;
    try {
      data = await readBytes(file);
    } catch {
      return fail(`“${label}” couldn’t be read from disk. Try choosing it again.`);
    }
    const prot = await inspect(data);
    if (my !== gen) return;
    fileName = file.name || 'document.pdf';
    statName.textContent = fileName;
    if (prot.certificate) {
      return fail(
        `“${label}” is encrypted to specific people’s digital certificates, not to a password. Only Acrobat with one of those certificates installed can open it, so there is no password to enter here.`
      );
    }
    try {
      const doc = await openPdf(data);
      if (my !== gen) {
        void doc.loadingTask.destroy();
        return;
      }
      view = doc;
      bytes = data;
      protection = prot;
      statPages.textContent = String(doc.numPages);
      if (!prot.encrypted) {
        kind = 'none';
        statusEl.textContent = `${fileName} isn’t encrypted: it has no open password and no permission restrictions, so there is nothing to remove. It already opens, prints and copies anywhere.`;
      } else {
        kind = 'owner';
        const blocked = await showPermissions(doc);
        if (my !== gen) return;
        statusEl.textContent =
          `${fileName} opens without a password but is encrypted with a permissions password` +
          (blocked ? ` that blocks ${plural(blocked, 'action')} listed above.` : '.') +
          ' No password is needed to make an unrestricted copy.';
      }
    } catch (err) {
      if (my !== gen) return;
      if (err instanceof PdfPasswordError) {
        bytes = data;
        protection = { ...prot, encrypted: true };
        kind = 'user';
        statusEl.textContent = `${fileName} needs a password before it opens. Type it above, then press Unlock and download.`;
        refresh();
        pwInput.focus();
        return;
      }
      return fail(err instanceof Error ? err.message : 'The PDF could not be opened.');
    }
    refresh();
  }

  // ---------- Rebuilding ----------

  /** Count link annotations and terminal form fields in the rebuilt file. */
  function inspectOutput(lib: PdfLib, doc: PDFDocument): { links: number; fields: number; outline: boolean } {
    const { PDFDict, PDFName } = lib;
    let links = 0;
    for (const page of doc.getPages()) {
      const annots = page.node.Annots();
      if (!annots) continue;
      for (let i = 0; i < annots.size(); i++) {
        const a = annots.lookup(i);
        if (a instanceof PDFDict && a.lookup(PDFName.of('Subtype')) === PDFName.of('Link')) links++;
      }
    }
    let fields = 0;
    try {
      fields = (doc.catalog.getAcroForm()?.getAllFields() ?? []).filter(([f]) => f instanceof lib.PDFAcroTerminal).length;
    } catch {
      fields = 0;
    }
    const outlines = doc.catalog.lookup(PDFName.of('Outlines'));
    const outline = outlines instanceof PDFDict && outlines.has(PDFName.of('First'));
    return { links, fields, outline };
  }

  async function sourceFacts(doc: PDFDocumentProxy): Promise<{ links: number | null; fields: number; signed: boolean; outline: boolean }> {
    let fields = 0;
    let signed = false;
    try {
      const objs = await doc.getFieldObjects();
      if (objs) {
        for (const list of objs.values()) {
          // Parent nodes of dotted names (e.g. "applicant") have no type.
          if (!list.some((f) => (f as { type?: string }).type)) continue;
          fields++;
          if (list.some((f) => (f as { type?: string }).type === 'signature')) signed = true;
        }
      }
    } catch {
      /* no form */
    }
    let outline = false;
    try {
      outline = ((await doc.getOutline()) ?? []).length > 0;
    } catch {
      outline = false;
    }
    // Counting links means reading every page's annotations; skip it for very long files.
    let links: number | null = null;
    if (doc.numPages <= 400) {
      links = 0;
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const annots = await page.getAnnotations();
        links += annots.filter((a) => (a as { subtype?: string }).subtype === 'Link').length;
      }
    }
    return { links, fields, signed, outline };
  }

  function report(rows: [string, string][]): void {
    reportList.replaceChildren(
      ...rows.map(([label, verdict]) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = label;
        const v = document.createElement('span');
        v.className = 'ulk-verdict';
        v.textContent = verdict;
        li.append(name, v);
        return li;
      })
    );
    reportWrap.hidden = false;
  }

  async function unlock(): Promise<void> {
    if (busy || !bytes || !kind || kind === 'none') return;
    const my = gen;
    pwError.textContent = '';
    errorEl.textContent = '';

    if (kind === 'user' && !view) {
      const password = pwInput.value;
      if (!password) {
        pwError.textContent = 'Type the file’s password first. An empty password doesn’t open this PDF.';
        pwInput.focus();
        return;
      }
      busy = true;
      refresh();
      statusEl.textContent = 'Checking the password…';
      try {
        const doc = await openPdf(bytes, { password });
        if (my !== gen) {
          void doc.loadingTask.destroy();
          return;
        }
        view = doc;
        statPages.textContent = String(doc.numPages);
        await showPermissions(doc);
      } catch (err) {
        if (my !== gen) return;
        busy = false;
        refresh();
        if (err instanceof PdfPasswordError) {
          pwError.textContent = 'That password doesn’t open this PDF. Passwords are case-sensitive, so check Caps Lock and try again.';
          statusEl.textContent = 'The file is still locked. Nothing was downloaded.';
          pwInput.focus();
          pwInput.select();
        } else {
          errorEl.textContent = err instanceof Error ? err.message : 'The PDF could not be opened.';
          statusEl.textContent = 'Nothing was downloaded.';
        }
        return;
      }
    }

    const doc = view;
    if (!doc) return;
    busy = true;
    refresh();
    statusEl.textContent = `Rebuilding ${plural(doc.numPages, 'page')} without encryption…`;
    try {
      const lib = await loadPdfLib();
      // pdf.js keeps a file's own encryption when every page comes from that
      // one file, so a throwaway 1-point page from a second document goes on
      // the end and is removed again below.
      const spare = await lib.PDFDocument.create();
      spare.addPage([1, 1]);
      const spareBytes = await spare.save();
      const facts = await sourceFacts(doc);
      if (my !== gen) return;
      const rebuilt = await doc.extractPages([{ document: null }, { document: spareBytes }]);
      if (my !== gen) return;
      if (!rebuilt || rebuilt.length === 0) throw new Error('rebuild');
      const out = await lib.PDFDocument.load(rebuilt, { updateMetadata: false, ignoreEncryption: true });
      if (out.isEncrypted || out.getPageCount() !== doc.numPages + 1) throw new Error('rebuild');
      out.removePage(out.getPageCount() - 1);
      try {
        const { info } = (await doc.getMetadata()) as { info: Record<string, unknown> };
        const str = (k: string) => (typeof info[k] === 'string' && (info[k] as string).trim() ? (info[k] as string) : null);
        if (str('Title')) out.setTitle(str('Title')!);
        if (str('Author')) out.setAuthor(str('Author')!);
        if (str('Subject')) out.setSubject(str('Subject')!);
        if (str('Keywords')) out.setKeywords([str('Keywords')!]);
        if (str('Creator')) out.setCreator(str('Creator')!);
      } catch {
        /* properties are a nicety */
      }
      // The page extractor leaves these catalog entries behind; tagged-PDF
      // status matters to screen readers, the other two to how the file opens.
      try {
        const [mark, layout, mode] = await Promise.all([doc.getMarkInfo(), doc.getPageLayout(), doc.getPageMode()]);
        const cat = out.catalog;
        if (mark?.Marked) cat.set(lib.PDFName.of('MarkInfo'), out.context.obj({ Marked: true }));
        if (layout) cat.set(lib.PDFName.of('PageLayout'), lib.PDFName.of(layout));
        if (mode && mode !== 'UseNone') cat.set(lib.PDFName.of('PageMode'), lib.PDFName.of(mode));
      } catch {
        /* optional */
      }
      await sweepUnreachable(lib, out);
      const after = inspectOutput(lib, out);
      const saved = await out.save({ useObjectStreams: true, updateFieldAppearances: false, objectsPerTick: 100 });
      if (my !== gen) return;

      const name = withSuffix(fileName, '-unlocked');
      const blob = new Blob([saved as BlobPart], { type: 'application/pdf' });
      output = { blob, name };
      downloadBlob(blob, name);
      showToast(`Saved ${name}`);

      const rows: [string, string][] = [
        ['Pages', `${doc.numPages} of ${doc.numPages}`],
        ['Text, fonts, images and drawings', 'Copied unchanged'],
      ];
      if (facts.links === null) rows.push(['Links', after.links ? `${after.links} kept` : 'None found']);
      else if (facts.links || after.links) rows.push(['Links', `${after.links} of ${facts.links} kept`]);
      else rows.push(['Links', 'None in the original']);
      rows.push(['Bookmarks', after.outline ? 'Kept' : facts.outline ? 'Not carried over' : 'None in the original']);
      if (facts.fields || after.fields) rows.push(['Form fields', `${after.fields} of ${facts.fields} kept`]);
      if (facts.signed) rows.push(['Digital signatures', 'No longer valid: the file was rewritten']);
      rows.push(['Password and restrictions', 'Removed']);
      report(rows);
      statusEl.textContent = `Saved ${name}: ${plural(doc.numPages, 'page')}, ${formatBytes(saved.length)}, no password. Readers will open, print and copy it freely.`;
    } catch {
      if (my !== gen) return;
      errorEl.textContent =
        'The unlocked copy couldn’t be built. The file may use a structure pdf.js can’t copy (an XFA-only form, for example). Printing it to PDF from a reader where it opens is the fallback.';
      statusEl.textContent = 'Nothing was downloaded.';
    } finally {
      if (my === gen) {
        busy = false;
        refresh();
      }
    }
  }

  // ---------- Wiring ----------

  wireDropzone(
    dropzone,
    (files) => {
      if (busy) return;
      const pick = files.find((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf') ?? files[0];
      if (pick) void loadFile(pick);
    },
    'application/pdf,.pdf'
  );

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void unlock();
  });
  pwInput.addEventListener('input', () => {
    pwError.textContent = '';
  });
  showBox.addEventListener('change', () => {
    pwInput.type = showBox.checked ? 'text' : 'password';
  });
  againBtn.addEventListener('click', () => {
    if (output) downloadBlob(output.blob, output.name);
  });
  clearBtn.addEventListener('click', () => {
    busy = false;
    reset();
    refresh();
    dropzone.focus();
  });

  refresh();
}
