import type { PDFArray, PDFDict, PDFDocument, PDFObject, PDFRef } from 'pdf-lib';
import { $, wireDropzone } from '../../lib/dom';
import { bytesToHex, formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';
import { randomBytes } from '../../lib/random';
import { isPdfFile, loadPdfLib, openPdf, readBytes, withSuffix } from '../../lib/pdf';

const root = document.querySelector<HTMLElement>('[data-tool="pdf-metadata-remover"]');

if (root) {
  type Lib = Awaited<ReturnType<typeof loadPdfLib>>;

  const MAX_BYTES = 200 * 1024 * 1024;
  /** The neutral timestamp offered for CreationDate and ModDate. */
  const NEUTRAL_DATE = 'D:20000101000000Z';

  const dropzone = $('#pmr-dropzone', root)!;
  const dropTitle = $('#pmr-drop-title', root)!;
  const errorEl = $('#pmr-error', root)!;
  const statPages = $('#pmr-stat-pages', root)!;
  const statSize = $('#pmr-stat-size', root)!;
  const statFound = $('#pmr-stat-found', root)!;
  const statOut = $('#pmr-stat-out', root)!;
  const infoList = $<HTMLUListElement>('#pmr-info', root)!;
  const infoCount = $('#pmr-info-count', root)!;
  const xmpList = $<HTMLUListElement>('#pmr-xmp', root)!;
  const xmpCount = $('#pmr-xmp-count', root)!;
  const xmpRawWrap = $<HTMLDetailsElement>('#pmr-xmp-raw-wrap', root)!;
  const xmpRaw = $('#pmr-xmp-raw', root)!;
  const attList = $<HTMLUListElement>('#pmr-att', root)!;
  const attCount = $('#pmr-att-count', root)!;
  const otherList = $<HTMLUListElement>('#pmr-other', root)!;
  const otherCount = $('#pmr-other-count', root)!;
  const optAttach = $<HTMLInputElement>('#pmr-opt-attach', root)!;
  const optAuthors = $<HTMLInputElement>('#pmr-opt-authors', root)!;
  const optJpeg = $<HTMLInputElement>('#pmr-opt-jpeg', root)!;
  const datesSelect = $<HTMLSelectElement>('#pmr-dates', root)!;
  const cleanBtn = $<HTMLButtonElement>('#pmr-clean', root)!;
  const downloadBtn = $<HTMLButtonElement>('#pmr-download', root)!;
  const resetBtn = $<HTMLButtonElement>('#pmr-reset', root)!;
  const verifyList = $<HTMLUListElement>('#pmr-verify', root)!;
  const verdict = $('#pmr-verdict', root)!;
  const statusEl = $('#pmr-status', root)!;

  const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const plural = (n: number, word: string, many = `${word}s`) => `${n.toLocaleString()} ${n === 1 ? word : many}`;
  const clip = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n)}…` : s);

  // ---------------------------------------------------------------- types

  interface Row {
    key: string;
    value: string;
    sub?: string;
  }

  interface XmpPacket {
    where: string;
    bytes: number;
    text: string | null;
    problem?: string;
    props: Row[];
    pdfa?: string;
  }

  interface Attachment {
    name: string;
    where: string;
    size: number | null;
    desc: string;
    modified: string;
  }

  interface Report {
    pageCount: number;
    info: Row[];
    infoKeys: string[];
    xmp: XmpPacket[];
    /** Holders of /Metadata outside the catalog, by kind. */
    xmpElsewhere: { pages: number[]; images: number; fonts: number; forms: number; other: number };
    attachments: Attachment[];
    authors: Map<string, number>;
    annotStamps: number;
    jpegs: { withMeta: number; kinds: Set<string>; unchecked: number };
    pieceInfo: number;
    lastModified: number;
    docId: string | null;
    revisions: number;
    signed: boolean;
    portfolio: boolean;
  }

  interface Options {
    attachments: boolean;
    authors: boolean;
    jpeg: boolean;
    dates: 'remove' | 'neutral';
  }

  // ---------------------------------------------------------------- state

  let file: File | null = null;
  let original: Uint8Array | null = null;
  let report: Report | null = null;
  let cleaned: Uint8Array | null = null;
  let busy = false;

  // ---------------------------------------------------------------- value helpers

  /** Human text for a PDF value: strings decoded (PDFDocEncoding or UTF-16), names without the slash. */
  function describe(lib: Lib, obj: PDFObject | undefined): string {
    if (obj === undefined) return '';
    if (obj instanceof lib.PDFString || obj instanceof lib.PDFHexString) {
      try {
        return obj.decodeText();
      } catch {
        return obj.asString();
      }
    }
    if (obj instanceof lib.PDFName) return obj.decodeText();
    if (obj instanceof lib.PDFNumber) return String(obj.asNumber());
    if (obj instanceof lib.PDFBool) return obj.toString();
    return clip(obj.toString(), 120);
  }

  /** "D:20260304102211+10'00'" as "2026-03-04 10:22:11 UTC+10:00"; anything unparseable comes back unchanged. */
  function formatPdfDate(raw: string): string {
    const m = /^(?:D:)?(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?(?:([Zz+-])(\d{2})?'?(\d{2})?'?)?/.exec(raw.trim());
    if (!m) return raw;
    const [, y, mo = '01', d = '01', h = '00', mi = '00', s = '00', tz, th, tm] = m;
    let zone = '';
    if (tz === 'Z' || tz === 'z') zone = ' UTC';
    else if (tz) zone = ` UTC${tz}${th ?? '00'}:${tm ?? '00'}`;
    return `${y}-${mo}-${d} ${h}:${mi}:${s}${zone}`;
  }

  const DATE_KEYS = new Set(['CreationDate', 'ModDate']);
  const STANDARD_INFO = new Set(['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate', 'Trapped']);

  // ---------------------------------------------------------------- walking the object graph

  /**
   * Visit every dictionary in the file (stream dictionaries included), with
   * the indirect object it lives in. Direct sub-dictionaries are walked too,
   * because a /Metadata entry can sit inside an inline resource dictionary.
   */
  async function eachDict(lib: Lib, doc: PDFDocument, fn: (dict: PDFDict, ref: PDFRef, top: PDFObject) => void): Promise<void> {
    const visit = (o: PDFObject, ref: PDFRef, top: PDFObject, depth: number): void => {
      if (depth > 40) return;
      if (o instanceof lib.PDFStream) {
        fn(o.dict, ref, top);
        for (const [, v] of o.dict.entries()) if (!(v instanceof lib.PDFRef)) visit(v, ref, top, depth + 1);
      } else if (o instanceof lib.PDFDict) {
        fn(o, ref, top);
        for (const [, v] of o.entries()) if (!(v instanceof lib.PDFRef)) visit(v, ref, top, depth + 1);
      } else if (o instanceof lib.PDFArray) {
        for (const v of o.asArray()) if (!(v instanceof lib.PDFRef)) visit(v, ref, top, depth + 1);
      }
    };
    let n = 0;
    for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
      visit(obj, ref, obj, 0);
      if (++n % 2000 === 0) await tick();
    }
  }

  function streamBytes(lib: Lib, stream: PDFObject): Uint8Array | null {
    if (!(stream instanceof lib.PDFRawStream)) return null;
    if (!stream.dict.get(lib.PDFName.of('Filter'))) return stream.getContents();
    try {
      return lib.decodePDFRawStream(stream).decode();
    } catch {
      return null;
    }
  }

  function filterName(lib: Lib, dict: PDFDict): string | null {
    const f = dict.lookup(lib.PDFName.of('Filter'));
    if (f instanceof lib.PDFName) return f.decodeText();
    if (f instanceof lib.PDFArray && f.size() === 1) {
      const only = f.lookup(0);
      return only instanceof lib.PDFName ? only.decodeText() : null;
    }
    return f ? 'multiple' : null;
  }

  // ---------------------------------------------------------------- XMP

  const XMP_NS: Record<string, string> = {
    'http://purl.org/dc/elements/1.1/': 'dc',
    'http://ns.adobe.com/xap/1.0/': 'xmp',
    'http://ns.adobe.com/pdf/1.3/': 'pdf',
    'http://ns.adobe.com/xap/1.0/mm/': 'xmpMM',
    'http://ns.adobe.com/xap/1.0/sType/ResourceEvent#': 'stEvt',
    'http://ns.adobe.com/xap/1.0/sType/ResourceRef#': 'stRef',
    'http://ns.adobe.com/xap/1.0/rights/': 'xmpRights',
    'http://ns.adobe.com/photoshop/1.0/': 'photoshop',
    'http://www.aiim.org/pdfa/ns/id/': 'pdfaid',
    'http://ns.adobe.com/pdfx/1.3/': 'pdfx',
    'http://ns.adobe.com/xap/1.0/t/pg/': 'xmpTPg',
    'http://ns.adobe.com/exif/1.0/': 'exif',
    'http://ns.adobe.com/tiff/1.0/': 'tiff',
  };
  const RDF = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
  const SKIP_NS = new Set([RDF, 'http://www.w3.org/2000/xmlns/', 'adobe:ns:meta/', 'http://www.w3.org/XML/1998/namespace']);
  /** Shown first, in this order; anything else follows alphabetically. */
  const XMP_ORDER = [
    'dc:title',
    'dc:creator',
    'dc:description',
    'dc:subject',
    'pdf:Keywords',
    'xmp:CreatorTool',
    'pdf:Producer',
    'xmp:CreateDate',
    'xmp:ModifyDate',
    'xmp:MetadataDate',
    'xmpMM:DocumentID',
    'xmpMM:InstanceID',
    'xmpMM:OriginalDocumentID',
    'xmpMM:History',
    'xmpMM:DerivedFrom',
  ];

  const qname = (el: Element | Attr) => `${XMP_NS[el.namespaceURI ?? ''] ?? el.prefix ?? '?'}:${el.localName}`;

  /** Leaf properties of a structure (rdf:li, rdf:Description or parseType=Resource), flattened to "name: value" pairs. */
  function structFields(el: Element, depth = 0): [string, string][] {
    const out: [string, string][] = [];
    if (depth > 6) return out;
    for (const a of Array.from(el.attributes)) {
      if (!SKIP_NS.has(a.namespaceURI ?? '') && a.namespaceURI) out.push([a.localName, a.value]);
    }
    for (const c of Array.from(el.children)) {
      if (c.namespaceURI === RDF && c.localName === 'Description') out.push(...structFields(c, depth + 1));
      else if (c.children.length) out.push(...structFields(c, depth + 1));
      else out.push([c.localName, (c.textContent ?? '').trim()]);
    }
    return out;
  }

  function historyLine(fields: [string, string][]): string {
    const get = (k: string) => fields.find(([n]) => n === k)?.[1] ?? '';
    const parts = [get('action'), get('when'), get('softwareAgent')].filter(Boolean);
    if (get('changed')) parts.push(`changed ${get('changed')}`);
    return parts.length ? parts.join(' · ') : fields.map(([k, v]) => `${k}: ${v}`).join(', ');
  }

  /** Value of one XMP property element as display text, with history entries as sub-lines. */
  function propertyValue(el: Element): { value: string; sub?: string } {
    const container = Array.from(el.children).find((c) => c.namespaceURI === RDF && ['Seq', 'Bag', 'Alt'].includes(c.localName));
    if (container) {
      const items = Array.from(container.children).filter((c) => c.localName === 'li');
      const isStruct = items.some((li) => li.children.length > 0 || Array.from(li.attributes).some((a) => !SKIP_NS.has(a.namespaceURI ?? '') && a.namespaceURI));
      if (isStruct) {
        const lines = items.map((li) => historyLine(structFields(li)));
        return { value: plural(lines.length, 'entry', 'entries'), sub: lines.map((l, i) => `${i + 1}. ${l}`).join('\n') };
      }
      return { value: items.map((li) => (li.textContent ?? '').trim()).filter(Boolean).join('; ') };
    }
    const isStruct = el.getAttributeNS(RDF, 'parseType') === 'Resource' || el.children.length > 0 || Array.from(el.attributes).some((a) => !SKIP_NS.has(a.namespaceURI ?? '') && a.namespaceURI);
    if (isStruct) return { value: structFields(el).map(([k, v]) => `${k}: ${v}`).join(', ') };
    return { value: (el.textContent ?? '').trim() };
  }

  function parseXmp(text: string): { props: Row[]; pdfa?: string; problem?: string } {
    const start = text.indexOf('<');
    const doc = new DOMParser().parseFromString(text.slice(Math.max(0, start)), 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) {
      return { props: [], problem: 'The packet is not well-formed XML, so its fields could not be listed. The raw text is below.' };
    }
    const props: Row[] = [];
    let part = '';
    let conformance = '';
    for (const desc of Array.from(doc.getElementsByTagNameNS(RDF, 'Description'))) {
      // Nested descriptions inside a struct are handled by their parent.
      if (desc.parentElement?.namespaceURI !== RDF || desc.parentElement.localName !== 'RDF') continue;
      for (const a of Array.from(desc.attributes)) {
        if (SKIP_NS.has(a.namespaceURI ?? '') || !a.namespaceURI) continue;
        const key = qname(a);
        if (key === 'pdfaid:part') part = a.value;
        if (key === 'pdfaid:conformance') conformance = a.value;
        props.push({ key, value: a.value });
      }
      for (const el of Array.from(desc.children)) {
        const key = qname(el);
        const { value, sub } = propertyValue(el);
        if (key === 'pdfaid:part') part = value;
        if (key === 'pdfaid:conformance') conformance = value;
        props.push({ key, value, sub });
      }
    }
    const rank = (k: string) => {
      const i = XMP_ORDER.indexOf(k);
      return i < 0 ? XMP_ORDER.length : i;
    };
    props.sort((a, b) => rank(a.key) - rank(b.key) || a.key.localeCompare(b.key));
    return { props, pdfa: part ? `PDF/A-${part}${conformance.toLowerCase()}` : undefined };
  }

  function readXmp(lib: Lib, stream: PDFObject, where: string): XmpPacket {
    const raw = stream instanceof lib.PDFRawStream ? stream.getContents().length : 0;
    const bytes = streamBytes(lib, stream);
    if (!bytes) return { where, bytes: raw, text: null, props: [], problem: 'The packet is compressed in a way this tool cannot decode, so only its presence is reported.' };
    let text: string;
    if (bytes[0] === 0xfe && bytes[1] === 0xff) text = new TextDecoder('utf-16be').decode(bytes);
    else if (bytes[0] === 0xff && bytes[1] === 0xfe) text = new TextDecoder('utf-16le').decode(bytes);
    else text = new TextDecoder('utf-8').decode(bytes);
    const parsed = parseXmp(text);
    return { where, bytes: bytes.length, text, ...parsed };
  }

  // ---------------------------------------------------------------- embedded JPEGs

  const ascii = (b: Uint8Array, at: number, s: string) => {
    for (let i = 0; i < s.length; i++) if (b[at + i] !== s.charCodeAt(i)) return false;
    return true;
  };

  /**
   * Walk a JPEG's marker segments up to the start of scan and drop the ones
   * that carry metadata: APP1 (EXIF and XMP), APP13 (Photoshop/IPTC) and COM.
   * APP0 (JFIF), APP2 (ICC colour profile) and APP14 (Adobe colour transform)
   * are kept because they change how the pixels decode. The compressed image
   * data after SOS is copied byte for byte. Returns null for anything that
   * doesn't parse as a JPEG, which is then left untouched.
   */
  function jpegMeta(bytes: Uint8Array, strip: boolean): { kinds: string[]; out: Uint8Array } | null {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    const keep: Uint8Array[] = [bytes.subarray(0, 2)];
    const kinds = new Set<string>();
    let i = 2;
    while (i + 4 <= bytes.length) {
      if (bytes[i] !== 0xff) return null;
      const marker = bytes[i + 1]!;
      if (marker === 0xff) {
        i++;
        continue;
      }
      if (marker === 0xda || marker === 0xd9) {
        keep.push(bytes.subarray(i));
        break;
      }
      if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        keep.push(bytes.subarray(i, i + 2));
        i += 2;
        continue;
      }
      const len = (bytes[i + 2]! << 8) | bytes[i + 3]!;
      if (len < 2 || i + 2 + len > bytes.length) return null;
      let kind = '';
      if (marker === 0xe1) {
        if (ascii(bytes, i + 4, 'Exif')) kind = 'EXIF';
        else if (ascii(bytes, i + 4, 'http://ns.adobe.com/x')) kind = 'XMP';
        else kind = 'APP1 data';
      } else if (marker === 0xed) kind = 'IPTC';
      else if (marker === 0xfe) kind = 'comment';
      if (kind) kinds.add(kind);
      else keep.push(bytes.subarray(i, i + 2 + len));
      i += 2 + len;
    }
    if (!strip || kinds.size === 0) return { kinds: [...kinds], out: bytes };
    const total = keep.reduce((n, part) => n + part.length, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const part of keep) {
      out.set(part, at);
      at += part.length;
    }
    return { kinds: [...kinds], out };
  }

  // ---------------------------------------------------------------- annotations and attachments

  const MARKUP = new Set([
    'Text', 'FreeText', 'Line', 'Square', 'Circle', 'Polygon', 'PolyLine', 'Highlight', 'Underline', 'Squiggly',
    'StrikeOut', 'Caret', 'Stamp', 'Ink', 'FileAttachment', 'Sound', 'Redact', 'Popup', 'Projection',
  ]);

  function annotations(lib: Lib, doc: PDFDocument): { page: number; dict: PDFDict; raw: PDFObject; annots: PDFArray }[] {
    const out: { page: number; dict: PDFDict; raw: PDFObject; annots: PDFArray }[] = [];
    doc.getPages().forEach((page, i) => {
      const annots = page.node.Annots();
      if (!annots) return;
      for (const raw of annots.asArray()) {
        const dict = doc.context.lookup(raw);
        if (dict instanceof lib.PDFDict) out.push({ page: i + 1, dict, raw, annots });
      }
    });
    return out;
  }

  function fileSpec(lib: Lib, doc: PDFDocument, spec: PDFObject | undefined, where: string): Attachment | null {
    const fs = spec instanceof lib.PDFRef ? doc.context.lookup(spec) : spec;
    if (!(fs instanceof lib.PDFDict)) return null;
    const N = (k: string) => lib.PDFName.of(k);
    const name = describe(lib, fs.lookup(N('UF'))) || describe(lib, fs.lookup(N('F'))) || 'unnamed';
    const ef = fs.lookup(N('EF'));
    let size: number | null = null;
    let modified = '';
    if (ef instanceof lib.PDFDict) {
      const stream = ef.lookup(N('F')) ?? ef.lookup(N('UF'));
      if (stream instanceof lib.PDFStream) {
        const params = stream.dict.lookup(N('Params'));
        if (params instanceof lib.PDFDict) {
          const s = params.lookup(N('Size'));
          if (s instanceof lib.PDFNumber) size = s.asNumber();
          const md = describe(lib, params.lookup(N('ModDate')));
          if (md) modified = formatPdfDate(md);
        }
        if (size === null && stream instanceof lib.PDFRawStream && !stream.dict.get(N('Filter'))) size = stream.getContents().length;
      }
    }
    return { name, where, size, desc: describe(lib, fs.lookup(N('Desc'))), modified };
  }

  function embeddedFiles(lib: Lib, doc: PDFDocument): Attachment[] {
    const out: Attachment[] = [];
    const N = (k: string) => lib.PDFName.of(k);
    const names = doc.catalog.lookup(N('Names'));
    const tree = names instanceof lib.PDFDict ? names.lookup(N('EmbeddedFiles')) : undefined;
    const seen = new Set<PDFDict>();
    const walk = (node: PDFObject | undefined, depth: number) => {
      if (!(node instanceof lib.PDFDict) || seen.has(node) || depth > 20) return;
      seen.add(node);
      const pairs = node.lookup(N('Names'));
      if (pairs instanceof lib.PDFArray) {
        for (let i = 0; i + 1 < pairs.size(); i += 2) {
          const att = fileSpec(lib, doc, pairs.get(i + 1), 'Document');
          if (att) {
            if (att.name === 'unnamed') att.name = describe(lib, pairs.lookup(i)) || 'unnamed';
            out.push(att);
          }
        }
      }
      const kids = node.lookup(N('Kids'));
      if (kids instanceof lib.PDFArray) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i), depth + 1);
    };
    walk(tree, 0);
    for (const a of annotations(lib, doc)) {
      if (a.dict.lookup(N('Subtype')) === N('FileAttachment')) {
        const att = fileSpec(lib, doc, a.dict.get(N('FS')), `Page ${a.page} (paperclip comment)`);
        if (att) out.push(att);
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- inspection

  /** Count %%EOF markers. Each incremental save appends one. */
  async function countRevisions(bytes: Uint8Array): Promise<number> {
    let count = 0;
    let nextYield = 8 * 1024 * 1024;
    // Uint8Array.indexOf is native, so this jumps between "%" bytes instead
    // of stepping through every byte in script; it yields every 8 MB.
    for (let i = bytes.indexOf(0x25); i >= 0 && i + 5 <= bytes.length; i = bytes.indexOf(0x25, i + 1)) {
      if (bytes[i + 1] === 0x25 && ascii(bytes, i + 2, 'EOF')) count++;
      if (i > nextYield) {
        nextYield += 8 * 1024 * 1024;
        await tick();
      }
    }
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
    // A linearised ("fast web view") file legitimately has two end markers.
    if (/\/Linearized\b/.test(head) && count > 1) count--;
    return Math.max(1, count);
  }

  async function inspect(lib: Lib, doc: PDFDocument, bytes: Uint8Array): Promise<Report> {
    const N = (k: string) => lib.PDFName.of(k);
    const ctx = doc.context;
    const pages = doc.getPages();
    const pageByRef = new Map<PDFRef, number>();
    pages.forEach((p, i) => pageByRef.set(p.ref, i + 1));

    // Info dictionary
    const info: Row[] = [];
    const infoKeys: string[] = [];
    const infoDict = ctx.lookup(ctx.trailerInfo.Info);
    if (infoDict instanceof lib.PDFDict) {
      for (const [k, v] of infoDict.entries()) {
        const key = k.decodeText();
        const raw = describe(lib, ctx.lookup(v) ?? v);
        infoKeys.push(key);
        info.push({
          key: STANDARD_INFO.has(key) ? key : `${key} (custom)`,
          value: DATE_KEYS.has(key) ? formatPdfDate(raw) : clip(raw) || '(empty)',
          sub: DATE_KEYS.has(key) && raw !== formatPdfDate(raw) ? raw : undefined,
        });
      }
    }

    // XMP: the catalog's packet is read in full; the rest are located.
    const xmp: XmpPacket[] = [];
    const docXmp = doc.catalog.lookup(N('Metadata'));
    if (docXmp) xmp.push(readXmp(lib, docXmp, 'Document'));
    const xmpElsewhere = { pages: [] as number[], images: 0, fonts: 0, forms: 0, other: 0 };
    let pieceInfo = 0;
    let lastModified = 0;
    const jpegs = { withMeta: 0, kinds: new Set<string>(), unchecked: 0 };
    await eachDict(lib, doc, (dict, ref, top) => {
      if (dict.has(N('PieceInfo'))) pieceInfo++;
      if (dict.has(N('LastModified'))) lastModified++;
      if (!dict.has(N('Metadata')) || dict === doc.catalog) return;
      const page = pageByRef.get(ref);
      const topDict = top instanceof lib.PDFStream ? top.dict : top;
      if (page && topDict === dict) {
        xmpElsewhere.pages.push(page);
        const stream = dict.lookup(N('Metadata'));
        if (stream) xmp.push(readXmp(lib, stream, `Page ${page}`));
        return;
      }
      const type = dict.lookup(N('Type'));
      const subtype = dict.lookup(N('Subtype'));
      if (subtype === N('Image')) xmpElsewhere.images++;
      else if (subtype === N('Form')) xmpElsewhere.forms++;
      else if (type === N('Font') || type === N('FontDescriptor') || dict.has(N('Length1')) || subtype === N('Type1C') || subtype === N('OpenType')) xmpElsewhere.fonts++;
      else xmpElsewhere.other++;
    });

    // Embedded JPEG photos
    let n = 0;
    for (const [, obj] of ctx.enumerateIndirectObjects()) {
      if (!(obj instanceof lib.PDFRawStream) || obj.dict.lookup(N('Subtype')) !== N('Image')) continue;
      const filter = filterName(lib, obj.dict);
      if (filter === 'multiple' && String(obj.dict.lookup(N('Filter'))).includes('DCTDecode')) {
        jpegs.unchecked++;
        continue;
      }
      if (filter !== 'DCTDecode') continue;
      const found = jpegMeta(obj.getContents(), false);
      if (found && found.kinds.length) {
        jpegs.withMeta++;
        for (const k of found.kinds) jpegs.kinds.add(k);
      }
      if (++n % 200 === 0) await tick();
    }

    // Comment authors
    const authors = new Map<string, number>();
    let annotStamps = 0;
    for (const a of annotations(lib, doc)) {
      const subtype = a.dict.lookup(N('Subtype'));
      if (!(subtype instanceof lib.PDFName) || !MARKUP.has(subtype.decodeText())) continue;
      const who = describe(lib, a.dict.lookup(N('T'))).trim();
      if (who && subtype !== N('Popup')) authors.set(who, (authors.get(who) ?? 0) + 1);
      if (a.dict.has(N('M')) || a.dict.has(N('CreationDate'))) annotStamps++;
    }

    // Identifier, signatures, portfolio
    let docId: string | null = null;
    const id = ctx.trailerInfo.ID ? ctx.lookup(ctx.trailerInfo.ID) : undefined;
    if (id instanceof lib.PDFArray && id.size() > 0) {
      const first = id.lookup(0);
      if (first instanceof lib.PDFHexString || first instanceof lib.PDFString) docId = bytesToHex(first.asBytes());
    }
    let signed = false;
    const acro = doc.catalog.lookup(N('AcroForm'));
    if (acro instanceof lib.PDFDict) {
      const flags = acro.lookup(N('SigFlags'));
      if (flags instanceof lib.PDFNumber && (flags.asNumber() & 1) === 1) signed = true;
      const fields = acro.lookup(N('Fields'));
      if (!signed && fields instanceof lib.PDFArray) {
        for (let i = 0; i < fields.size(); i++) {
          const f = fields.lookup(i);
          if (f instanceof lib.PDFDict && f.lookup(N('FT')) === N('Sig') && f.has(N('V'))) signed = true;
        }
      }
    }

    return {
      pageCount: pages.length,
      info,
      infoKeys,
      xmp,
      xmpElsewhere,
      attachments: embeddedFiles(lib, doc),
      authors,
      annotStamps,
      jpegs,
      pieceInfo,
      lastModified,
      docId,
      revisions: await countRevisions(bytes),
      signed,
      portfolio: doc.catalog.has(N('Collection')),
    };
  }

  // ---------------------------------------------------------------- rendering

  function li(row: Row, badge?: { text: string; kind?: 'ok' | 'warn' | 'danger' }): HTMLLIElement {
    const item = document.createElement('li');
    const k = document.createElement('span');
    k.className = 'pmr-k';
    k.textContent = row.key;
    const v = document.createElement('span');
    v.className = 'pmr-v';
    const text = document.createElement('span');
    text.textContent = row.value;
    v.append(text);
    if (badge) {
      const b = document.createElement('span');
      b.className = badge.kind ? `badge badge-${badge.kind}` : 'badge';
      b.textContent = badge.text;
      v.append(b);
    }
    item.append(k, v);
    if (row.sub) {
      for (const line of row.sub.split('\n')) {
        const s = document.createElement('span');
        s.className = 'pmr-sub';
        s.textContent = line;
        item.append(s);
      }
    }
    return item;
  }

  function fill(list: HTMLUListElement, countEl: HTMLElement, rows: Row[], empty: string): number {
    list.replaceChildren(...(rows.length ? rows.map((r) => li(r)) : [li({ key: empty, value: '' })]));
    countEl.textContent = rows.length ? String(rows.length) : 'None';
    countEl.className = rows.length ? 'badge badge-warn' : 'badge badge-ok';
    return rows.length;
  }

  function otherRows(r: Report): Row[] {
    const rows: Row[] = [];
    const e = r.xmpElsewhere;
    if (e.pages.length) {
      const one = e.pages.length === 1;
      rows.push({
        key: 'XMP on pages',
        value: `${plural(e.pages.length, 'page')} ${one ? 'carries its' : 'carry their'} own packet`,
        sub: `${one ? 'Page' : 'Pages'} ${e.pages.slice(0, 30).join(', ')}${e.pages.length > 30 ? '…' : ''}`,
      });
    }
    const elsewhere = e.images + e.fonts + e.forms + e.other;
    if (elsewhere) {
      const parts = [
        e.images && plural(e.images, 'image'),
        e.fonts && plural(e.fonts, 'font'),
        e.forms && plural(e.forms, 'form XObject'),
        e.other && plural(e.other, 'other object'),
      ].filter(Boolean);
      rows.push({ key: 'XMP on other objects', value: parts.join(', ') });
    }
    if (r.authors.size) {
      const names = [...r.authors.entries()].map(([who, c]) => `${who} (${c})`);
      rows.push({ key: 'Comment authors', value: clip(names.join('; '), 300) });
    }
    const verb = (n: number, one: string, many: string) => (n === 1 ? one : many);
    if (r.annotStamps)
      rows.push({
        key: 'Comment timestamps',
        value: `${plural(r.annotStamps, 'comment')} ${verb(r.annotStamps, 'records when it was', 'record when they were')} made or changed`,
      });
    if (r.jpegs.withMeta)
      rows.push({ key: 'Embedded photos', value: `${plural(r.jpegs.withMeta, 'JPEG')} ${verb(r.jpegs.withMeta, 'carries', 'carry')} ${[...r.jpegs.kinds].join(', ')}` });
    if (r.jpegs.unchecked)
      rows.push({ key: 'Unchecked photos', value: `${plural(r.jpegs.unchecked, 'JPEG')} inside a second compression layer, not inspected` });
    if (r.pieceInfo)
      rows.push({ key: 'Application data (PieceInfo)', value: `${plural(r.pieceInfo, 'object')} ${verb(r.pieceInfo, 'holds', 'hold')} private data from the authoring app` });
    if (r.lastModified) rows.push({ key: 'LastModified stamps', value: `${plural(r.lastModified, 'object')}` });
    if (r.revisions > 1) {
      const extra = r.revisions - 1;
      const times = extra === 1 ? 'once' : extra === 2 ? 'twice' : `${extra} times`;
      rows.push({ key: 'Saved revisions', value: `${r.revisions} versions: re-saved ${times} as an update, and the older versions are still readable` });
    }
    if (r.docId) rows.push({ key: 'File identifier (/ID)', value: clip(r.docId, 40), sub: 'Persists across saves, so it can link this copy to other copies of the same file' });
    if (r.signed) rows.push({ key: 'Digital signature', value: 'Present. Any rewrite, this one included, invalidates it' });
    if (r.portfolio) rows.push({ key: 'PDF Portfolio', value: 'Removing attachments leaves only the cover page' });
    const pdfa = r.xmp.find((x) => x.pdfa)?.pdfa;
    if (pdfa) rows.push({ key: 'PDF/A claim', value: `${pdfa}, declared in XMP; removing XMP drops the claim` });
    return rows;
  }

  function attachmentRows(r: Report): Row[] {
    return r.attachments.map((a) => ({
      key: a.name,
      value: [a.where, a.size !== null ? formatBytes(a.size) : ''].filter(Boolean).join(' · '),
      sub: [a.desc && `Description: ${a.desc}`, a.modified && `Modified ${a.modified}`].filter(Boolean).join('\n') || undefined,
    }));
  }

  function xmpRows(r: Report): Row[] {
    const rows: Row[] = [];
    for (const p of r.xmp) {
      const prefix = r.xmp.length > 1 || p.where !== 'Document' ? `${p.where}: ` : '';
      if (p.problem) rows.push({ key: `${prefix}packet`, value: `${formatBytes(p.bytes)}. ${p.problem}` });
      for (const prop of p.props) rows.push({ ...prop, key: `${prefix}${prop.key}`, value: clip(prop.value) || '(empty)' });
      if (!p.problem && !p.props.length) rows.push({ key: `${prefix}packet`, value: `${formatBytes(p.bytes)}, no properties` });
    }
    return rows;
  }

  function showReport(r: Report): void {
    let found = 0;
    found += fill(infoList, infoCount, r.info, 'No Info dictionary entries');
    found += fill(xmpList, xmpCount, xmpRows(r), 'No XMP packet on the document or its pages');
    found += fill(attList, attCount, attachmentRows(r), 'No embedded files');
    const other = otherRows(r);
    found += fill(otherList, otherCount, other, 'No other traces found');
    // The /ID is always there in a well-formed file; it is noted, not counted.
    const counted = found - (r.docId ? 1 : 0);
    statFound.textContent = counted.toLocaleString();
    statPages.textContent = r.pageCount.toLocaleString();

    const first = r.xmp.find((x) => x.text);
    if (first?.text) {
      xmpRaw.textContent = clip(first.text.trim(), 40_000);
      xmpRawWrap.hidden = false;
    } else {
      xmpRaw.textContent = '';
      xmpRawWrap.hidden = true;
    }

    optAttach.disabled = r.attachments.length === 0;
    optAuthors.disabled = r.authors.size === 0 && r.annotStamps === 0;
    optJpeg.disabled = r.jpegs.withMeta === 0;
  }

  function clearLists(): void {
    for (const [list, count] of [
      [infoList, infoCount],
      [xmpList, xmpCount],
      [attList, attCount],
      [otherList, otherCount],
    ] as const) {
      list.replaceChildren();
      count.textContent = '–';
      count.className = 'badge';
    }
    xmpRaw.textContent = '';
    xmpRawWrap.hidden = true;
    xmpRawWrap.open = false;
    statPages.textContent = '–';
    statSize.textContent = '–';
    statFound.textContent = '–';
    optAttach.disabled = optAuthors.disabled = optJpeg.disabled = false;
    resetVerification();
  }

  function resetVerification(): void {
    cleaned = null;
    verifyList.replaceChildren();
    verdict.textContent = 'Not run';
    verdict.className = 'badge';
    statOut.textContent = '–';
    downloadBtn.disabled = true;
  }

  function updateButtons(): void {
    cleanBtn.disabled = busy || !report;
    cleanBtn.textContent = busy && report ? 'Cleaning…' : 'Remove metadata';
    resetBtn.disabled = busy || !file;
    downloadBtn.disabled = busy || !cleaned;
    root!.setAttribute('aria-busy', busy ? 'true' : 'false');
  }

  // ---------------------------------------------------------------- loading

  async function loadDoc(lib: Lib, bytes: Uint8Array): Promise<PDFDocument> {
    // ignoreEncryption lets the encrypted check below run instead of a
    // throw (pdf-lib's own error classes fail instanceof checks), and
    // updateMetadata: false stops pdf-lib stamping its own Producer,
    // Creator and dates into the Info dictionary on load.
    const doc = await lib.PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
      parseSpeed: lib.ParseSpeeds.Fast,
    });
    if (doc.isEncrypted) {
      throw new Error(
        'This PDF is encrypted (it has an open password or a permissions password). Cleaning it would mean decrypting it, which this tool does not do. Save an unprotected copy from an app where you have the password, then open that copy here.'
      );
    }
    return doc;
  }

  async function handleFiles(files: File[]): Promise<void> {
    if (busy || !files.length) return;
    const picked = files[0]!;
    errorEl.textContent = files.length > 1 ? `Only one PDF at a time: opened ${picked.name || 'the first file'} and ignored the rest.` : '';
    if (picked.size === 0) {
      errorEl.textContent = `${picked.name || 'That file'} is empty (0 bytes).`;
      return;
    }
    if (picked.size > MAX_BYTES) {
      errorEl.textContent = `${picked.name || 'That file'} is ${formatBytes(picked.size)}. The limit is ${formatBytes(MAX_BYTES)}, because the whole file is held in this tab's memory while it is rewritten.`;
      return;
    }
    if (!(await isPdfFile(picked).catch(() => false))) {
      errorEl.textContent = `${picked.name || 'That file'} doesn't look like a PDF.`;
      return;
    }

    busy = true;
    file = picked;
    report = null;
    original = null;
    clearLists();
    updateButtons();
    statSize.textContent = formatBytes(picked.size);
    dropTitle.textContent = picked.name || 'unnamed.pdf';
    statusEl.textContent = `Reading ${picked.name || 'the file'}…`;
    try {
      const lib = await loadPdfLib();
      const bytes = await readBytes(picked);
      const doc = await loadDoc(lib, bytes);
      if (doc.getPageCount() === 0) throw new Error('pdf-lib found no pages in this file, so it looks damaged.');
      statusEl.textContent = 'Looking for metadata…';
      await tick();
      original = bytes;
      report = await inspect(lib, doc, bytes);
      showReport(report);
      const total = Number(statFound.textContent?.replace(/\D/g, '') || 0);
      statusEl.textContent = total
        ? `Found ${plural(total, 'metadata item')} in ${picked.name || 'the file'}. Choose what to remove, then press Remove metadata.`
        : `No document metadata found in ${picked.name || 'the file'}. Cleaning still replaces the file identifier and drops any older revisions.`;
    } catch (err) {
      file = null;
      report = null;
      original = null;
      clearLists();
      dropTitle.textContent = 'Drop a PDF here or click to choose';
      const msg = err instanceof Error && /encrypted|no pages/.test(err.message) ? err.message : 'pdf-lib couldn’t parse this file. It may be damaged, or not really a PDF.';
      errorEl.textContent = msg;
      statusEl.textContent = 'Choose a PDF to list the metadata it carries.';
    } finally {
      busy = false;
      updateButtons();
    }
  }

  // ---------------------------------------------------------------- cleaning

  async function removeMetadata(lib: Lib, doc: PDFDocument, opts: Options): Promise<void> {
    const N = (k: string) => lib.PDFName.of(k);
    const ctx = doc.context;

    // 1. Info dictionary: dropped from the trailer, or replaced by one that
    //    holds only the neutral dates. The old dictionary becomes unreachable.
    if (opts.dates === 'neutral') {
      const fresh = ctx.obj({});
      fresh.set(N('CreationDate'), lib.PDFString.of(NEUTRAL_DATE));
      fresh.set(N('ModDate'), lib.PDFString.of(NEUTRAL_DATE));
      ctx.trailerInfo.Info = ctx.register(fresh);
    } else {
      ctx.trailerInfo.Info = undefined;
    }

    // 2. Every /Metadata (XMP) link, application private data and
    //    LastModified stamp, on the catalog, pages, images, fonts and the rest.
    await eachDict(lib, doc, (dict) => {
      dict.delete(N('Metadata'));
      dict.delete(N('PieceInfo'));
      dict.delete(N('LastModified'));
    });

    // 3. Attachments: the document-level name tree, PDF/A-3 associated files,
    //    the portfolio view, and paperclip annotations on pages (with their popups).
    if (opts.attachments) {
      const names = doc.catalog.lookup(N('Names'));
      if (names instanceof lib.PDFDict) {
        names.delete(N('EmbeddedFiles'));
        if (names.keys().length === 0) doc.catalog.delete(N('Names'));
      }
      doc.catalog.delete(N('AF'));
      doc.catalog.delete(N('Collection'));
      for (const page of doc.getPages()) {
        page.node.delete(N('AF'));
        const annots = page.node.Annots();
        if (!annots) continue;
        const dropped = new Set<PDFObject>();
        for (const raw of annots.asArray()) {
          const a = ctx.lookup(raw);
          if (a instanceof lib.PDFDict && a.lookup(N('Subtype')) === N('FileAttachment')) {
            dropped.add(a);
            const popup = a.lookup(N('Popup'));
            if (popup) dropped.add(popup);
          }
        }
        if (!dropped.size) continue;
        const kept = annots.asArray().filter((raw) => !dropped.has(ctx.lookup(raw) as PDFObject));
        if (kept.length) page.node.set(N('Annots'), ctx.obj(kept));
        else page.node.delete(N('Annots'));
      }
    }

    // 4. Comment authors and timestamps. Form widgets are skipped: their /T
    //    is the field's name, not a person.
    if (opts.authors) {
      for (const a of annotations(lib, doc)) {
        const subtype = a.dict.lookup(N('Subtype'));
        if (!(subtype instanceof lib.PDFName) || !MARKUP.has(subtype.decodeText())) continue;
        a.dict.delete(N('T'));
        a.dict.delete(N('M'));
        a.dict.delete(N('CreationDate'));
      }
    }

    // 5. EXIF, XMP, IPTC and comments inside embedded JPEGs, without
    //    re-encoding: only the metadata segments are cut out.
    if (opts.jpeg) {
      let n = 0;
      for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
        if (!(obj instanceof lib.PDFRawStream) || obj.dict.lookup(N('Subtype')) !== N('Image')) continue;
        if (filterName(lib, obj.dict) !== 'DCTDecode') continue;
        const result = jpegMeta(obj.getContents(), true);
        if (result && result.kinds.length) ctx.assign(ref, lib.PDFRawStream.of(obj.dict, result.out));
        if (++n % 100 === 0) await tick();
      }
    }

    // 6. A fresh random file identifier, so this copy can't be matched to the
    //    original by its /ID.
    const id = bytesToHex(randomBytes(16)).toUpperCase();
    ctx.trailerInfo.ID = ctx.obj([lib.PDFHexString.of(id), lib.PDFHexString.of(id)]);

    // 7. Delete every object nothing points at any more: the old Info
    //    dictionary, XMP streams, attachment data, objects left over from
    //    earlier revisions. pdf-lib writes every object it holds, reachable or not.
    await sweepUnreachable(lib, doc);
  }

  async function sweepUnreachable(lib: Lib, doc: PDFDocument): Promise<number> {
    const ctx = doc.context;
    const reachable = new Set<PDFRef>();
    const stack: unknown[] = [ctx.trailerInfo.Root, ctx.trailerInfo.Info];
    let steps = 0;
    while (stack.length) {
      const obj = stack.pop();
      if (obj instanceof lib.PDFRef) {
        if (reachable.has(obj)) continue;
        reachable.add(obj);
        stack.push(ctx.lookup(obj));
      } else if (obj instanceof lib.PDFDict) {
        for (const [, value] of obj.entries()) stack.push(value);
      } else if (obj instanceof lib.PDFArray) {
        for (const value of obj.asArray()) stack.push(value);
      } else if (obj instanceof lib.PDFStream) {
        stack.push(obj.dict);
      }
      if (++steps % 5000 === 0) await tick();
    }
    let removed = 0;
    for (const [ref] of ctx.enumerateIndirectObjects()) {
      if (!reachable.has(ref)) {
        ctx.delete(ref);
        removed++;
      }
    }
    return removed;
  }

  // ---------------------------------------------------------------- verification

  type Badge = { text: string; kind?: 'ok' | 'warn' | 'danger' };
  const CLEAN: Badge = { text: 'Clean', kind: 'ok' };
  const REMAINS: Badge = { text: 'Remains', kind: 'danger' };
  const KEPT: Badge = { text: 'Kept' };

  /** Independent second reading with pdf.js. Null when pdf.js couldn't be loaded. */
  async function pdfjsReading(bytes: Uint8Array): Promise<{ infoKeys: string[]; xmp: boolean; attachments: number; pages: number } | null> {
    try {
      const doc = await openPdf(bytes);
      try {
        const meta = await doc.getMetadata();
        const info = (meta.info ?? {}) as Record<string, unknown>;
        const keys = ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate', 'Trapped'].filter(
          (k) => info[k] !== undefined && info[k] !== ''
        );
        const custom = info.Custom && typeof info.Custom === 'object' ? Object.keys(info.Custom as object) : [];
        const attachments = await doc.getAttachments();
        return {
          infoKeys: [...keys, ...custom],
          xmp: meta.metadata !== null && meta.metadata !== undefined,
          attachments: attachments ? Object.keys(attachments).length : 0,
          pages: doc.numPages,
        };
      } finally {
        await doc.loadingTask.destroy().catch(() => undefined);
      }
    } catch {
      return null;
    }
  }

  async function verify(lib: Lib, before: Report, out: Uint8Array, opts: Options): Promise<boolean> {
    const doc = await loadDoc(lib, out);
    const after = await inspect(lib, doc, out);
    const rows: [Row, Badge][] = [];
    let clean = true;
    const fail = () => {
      clean = false;
      return REMAINS;
    };

    const expectedKeys = opts.dates === 'neutral' ? ['CreationDate', 'ModDate'] : [];
    const extraKeys = after.infoKeys.filter((k) => !expectedKeys.includes(k));
    rows.push(
      extraKeys.length
        ? [{ key: 'Document properties', value: extraKeys.join(', ') }, fail()]
        : [{ key: 'Document properties', value: opts.dates === 'neutral' ? 'Only the two neutral dates' : 'None. The Info dictionary is gone' }, CLEAN]
    );

    const xmpLeft = after.xmp.length + after.xmpElsewhere.pages.length + after.xmpElsewhere.images + after.xmpElsewhere.fonts + after.xmpElsewhere.forms + after.xmpElsewhere.other;
    rows.push(xmpLeft ? [{ key: 'XMP packets', value: `${xmpLeft} left` }, fail()] : [{ key: 'XMP packets', value: 'None anywhere in the file' }, CLEAN]);

    if (before.attachments.length || after.attachments.length) {
      if (!after.attachments.length) rows.push([{ key: 'Attachments', value: `${before.attachments.length} removed` }, CLEAN]);
      else if (!opts.attachments) rows.push([{ key: 'Attachments', value: `${after.attachments.length} kept, as you chose` }, KEPT]);
      else rows.push([{ key: 'Attachments', value: `${after.attachments.length} left` }, fail()]);
    }

    if (before.authors.size || before.annotStamps) {
      const left = after.authors.size + after.annotStamps;
      if (!left) rows.push([{ key: 'Comment authors and timestamps', value: 'None left; comment text kept' }, CLEAN]);
      else if (!opts.authors) rows.push([{ key: 'Comment authors and timestamps', value: 'Kept, as you chose' }, KEPT]);
      else rows.push([{ key: 'Comment authors and timestamps', value: `${left} left` }, fail()]);
    }

    if (before.jpegs.withMeta) {
      if (!after.jpegs.withMeta) rows.push([{ key: 'Photo EXIF and XMP', value: `Stripped from ${plural(before.jpegs.withMeta, 'JPEG')}; pixels untouched` }, CLEAN]);
      else if (!opts.jpeg) rows.push([{ key: 'Photo EXIF and XMP', value: `${plural(after.jpegs.withMeta, 'JPEG')} kept, as you chose` }, KEPT]);
      else rows.push([{ key: 'Photo EXIF and XMP', value: `${plural(after.jpegs.withMeta, 'JPEG')} still carry it` }, fail()]);
    }

    const privateLeft = after.pieceInfo + after.lastModified;
    if (before.pieceInfo + before.lastModified || privateLeft) {
      rows.push(privateLeft ? [{ key: 'PieceInfo and LastModified', value: `${privateLeft} left` }, fail()] : [{ key: 'PieceInfo and LastModified', value: 'None left' }, CLEAN]);
    }

    rows.push(
      after.revisions === 1
        ? [{ key: 'Saved revisions', value: before.revisions > 1 ? `1 (${before.revisions - 1} older dropped)` : '1' }, CLEAN]
        : [{ key: 'Saved revisions', value: String(after.revisions) }, fail()]
    );

    rows.push(
      after.docId && after.docId !== before.docId
        ? [{ key: 'File identifier', value: `New random value ${after.docId.slice(0, 12).toLowerCase()}…` }, CLEAN]
        : [{ key: 'File identifier', value: 'Unchanged' }, fail()]
    );

    rows.push(
      after.pageCount === before.pageCount
        ? [{ key: 'Pages', value: `${after.pageCount} of ${before.pageCount} present` }, { text: 'Kept', kind: 'ok' }]
        : [{ key: 'Pages', value: `${after.pageCount} of ${before.pageCount}` }, fail()]
    );

    statusEl.textContent = 'Getting a second opinion from pdf.js…';
    const second = await pdfjsReading(out);
    if (!second) {
      rows.push([{ key: 'Second reading (pdf.js)', value: 'Skipped: pdf.js could not be loaded, so only the pdf-lib checks above ran' }, { text: 'Skipped', kind: 'warn' }]);
    } else {
      const unexpected = second.infoKeys.filter((k) => !expectedKeys.includes(k));
      const problems: string[] = [];
      if (unexpected.length) problems.push(`properties ${unexpected.join(', ')}`);
      if (second.xmp) problems.push('an XMP packet');
      if (opts.attachments && second.attachments) problems.push(plural(second.attachments, 'attachment'));
      if (second.pages !== before.pageCount) problems.push(`${second.pages} pages instead of ${before.pageCount}`);
      rows.push(
        problems.length
          ? [{ key: 'Second reading (pdf.js)', value: `Reports ${problems.join('; ')}` }, fail()]
          : [{ key: 'Second reading (pdf.js)', value: `Agrees: no properties${expectedKeys.length ? ' besides the dates' : ''}, no XMP, ${second.pages} pages` }, CLEAN]
      );
    }

    verifyList.replaceChildren(...rows.map(([row, badge]) => li(row, badge)));
    verdict.textContent = clean ? 'Verified clean' : 'Something remains';
    verdict.className = clean ? 'badge badge-ok' : 'badge badge-danger';
    return clean;
  }

  async function clean(): Promise<void> {
    if (busy || !report || !original || !file) return;
    const opts: Options = {
      attachments: optAttach.checked,
      authors: optAuthors.checked,
      jpeg: optJpeg.checked,
      dates: datesSelect.value === 'neutral' ? 'neutral' : 'remove',
    };
    busy = true;
    errorEl.textContent = '';
    resetVerification();
    updateButtons();
    const started = performance.now();
    try {
      const lib = await loadPdfLib();
      statusEl.textContent = 'Removing metadata…';
      await tick();
      // A fresh parse each time, so changing the options and cleaning again
      // always starts from the original bytes.
      const doc = await loadDoc(lib, original);
      await removeMetadata(lib, doc, opts);
      statusEl.textContent = 'Writing the cleaned file…';
      await tick();
      const out = await doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false, objectsPerTick: 200 });
      statusEl.textContent = 'Verifying the cleaned file…';
      await tick();
      const ok = await verify(lib, report, out, opts);
      cleaned = out;
      statOut.textContent = formatBytes(out.length);
      const ms = performance.now() - started;
      const took = ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`;
      statusEl.textContent = ok
        ? `Cleaned and verified in ${took}: ${formatBytes(original.length)} became ${formatBytes(out.length)}. Press Download cleaned PDF to save it.`
        : `Cleaned in ${took}, but verification found something left behind (marked Remains). You can still download the file.`;
      if (ok) showToast('Verified clean');
    } catch (err) {
      cleaned = null;
      errorEl.textContent =
        err instanceof Error && /encrypted/.test(err.message)
          ? err.message
          : 'Cleaning failed before the new file was written. If the PDF is very large, the tab may have run out of memory.';
      statusEl.textContent = 'Nothing was produced.';
    } finally {
      busy = false;
      updateButtons();
      if (cleaned) downloadBtn.focus();
    }
  }

  function reset(): void {
    if (busy) return;
    file = null;
    original = null;
    report = null;
    clearLists();
    errorEl.textContent = '';
    dropTitle.textContent = 'Drop a PDF here or click to choose';
    statusEl.textContent = 'Choose a PDF to list the metadata it carries.';
    updateButtons();
    dropzone.focus();
  }

  // ---------------------------------------------------------------- wiring

  wireDropzone(dropzone, (files) => void handleFiles(files), 'application/pdf,.pdf');
  cleanBtn.addEventListener('click', () => void clean());
  resetBtn.addEventListener('click', reset);
  downloadBtn.addEventListener('click', () => {
    if (!cleaned || !file) return;
    const name = withSuffix(file.name || 'document.pdf', '-clean');
    downloadBlob(new Blob([cleaned as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), name);
    showToast(`Saved ${name}`);
  });
  for (const el of [optAttach, optAuthors, optJpeg, datesSelect]) {
    el.addEventListener('change', () => {
      if (cleaned) {
        resetVerification();
        statusEl.textContent = 'Options changed. Press Remove metadata again to rebuild the cleaned file.';
        updateButtons();
      }
    });
  }

  updateButtons();
}
