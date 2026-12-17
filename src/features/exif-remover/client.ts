import { $, wireDropzone } from '../../lib/dom';
import { formatBytes } from '../../lib/bytes';
import { downloadBlob } from '../../lib/download';
import { showToast } from '../../lib/toast';

type MetadataFields = Record<string, unknown>;
type ExifrParse = (input: Blob | ArrayBuffer, options?: unknown) => Promise<MetadataFields | undefined>;

const root = document.querySelector<HTMLElement>('[data-tool="exif-remover"]');

if (root) {
  // Decoding a photo this large into raw pixels would need hundreds of MB of
  // RAM in the tab — refuse politely rather than crash it.
  const MAX_FILE_BYTES = 50 * 1024 * 1024;
  // Mainstream browsers cap canvas dimensions around 16384px per side.
  const MAX_SIDE = 16384;

  const EXT_BY_TYPE: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };
  const TYPE_BY_EXT: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    jfif: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };

  // Metadata segments only. A canvas re-encode always writes structural
  // JFIF (JPEG) / IHDR (PNG) headers; those carry no personal data, so they
  // are excluded from both the "before" count and the after-proof —
  // otherwise the proof could never come back empty.
  const METADATA_OPTS = {
    tiff: true,
    ifd1: true,
    exif: true,
    gps: true,
    xmp: true,
    icc: true,
    iptc: true,
    jfif: false,
    ihdr: false,
    mergeOutput: true,
  };

  const dropzone = $('#exr-dropzone', root)!;
  const errorEl = $('#exr-error', root)!;
  const resultsList = $('#exr-results', root)!;
  const statCount = $('#exr-stat-count', root)!;
  const statBefore = $('#exr-stat-before', root)!;
  const statAfter = $('#exr-stat-after', root)!;
  const downloadAllBtn = $<HTMLButtonElement>('#exr-download-all', root)!;
  const clearBtn = $<HTMLButtonElement>('#exr-clear', root)!;

  const results: { name: string; blob: Blob }[] = [];
  let cleanedCount = 0;
  let totalBefore = 0;
  let totalAfter = 0;

  // ---------- Lazy exifr (verification only — stripping never depends on it) ----------

  let parserPromise: Promise<ExifrParse | null> | undefined;
  function loadParser(): Promise<ExifrParse | null> {
    parserPromise ??= import('exifr')
      .then((mod) => mod.default.parse.bind(mod.default) as ExifrParse)
      .catch(() => null);
    return parserPromise;
  }

  function metadataSummary(fields: MetadataFields | undefined): { count: number; hasGps: boolean } {
    if (!fields || typeof fields !== 'object') return { count: 0, hasGps: false };
    const keys = Object.keys(fields).filter((k) => fields[k] !== undefined);
    const hasGps = keys.some((k) => /^GPS/i.test(k) || k === 'latitude' || k === 'longitude');
    return { count: keys.length, hasGps };
  }

  /** Metadata chunks in a RIFF WebP, by id, with their payloads. */
  function webpChunks(b: Uint8Array): { id: string; data: Uint8Array }[] {
    const tag = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
    if (b.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return [];
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const out: { id: string; data: Uint8Array }[] = [];
    for (let i = 12; i + 8 <= b.length; ) {
      const id = tag(i);
      const size = view.getUint32(i + 4, true);
      if (i + 8 + size > b.length) break;
      if (id === 'EXIF' || id === 'ICCP' || id === 'XMP ') out.push({ id, data: b.subarray(i + 8, i + 8 + size) });
      i += 8 + size + (size % 2);
    }
    return out;
  }

  async function tryParse(input: Blob, parse: ExifrParse): Promise<MetadataFields | undefined> {
    try {
      // exifr has no WebP reader, so hand it the TIFF block from the EXIF chunk directly.
      if (input.type === 'image/webp' || (input instanceof File && detectType(input) === 'image/webp')) {
        const chunks = webpChunks(new Uint8Array(await input.arrayBuffer()));
        const exifChunk = chunks.find((c) => c.id === 'EXIF')?.data;
        let fields: MetadataFields = {};
        if (exifChunk) {
          const tiff = String.fromCharCode(...exifChunk.subarray(0, 4)) === 'Exif' ? exifChunk.subarray(6) : exifChunk;
          fields = (await parse(tiff.slice().buffer, METADATA_OPTS)) ?? {};
        }
        if (chunks.some((c) => c.id === 'ICCP')) fields['ICC profile'] = true;
        if (chunks.some((c) => c.id === 'XMP ')) fields['XMP packet'] = true;
        return Object.keys(fields).length ? fields : undefined;
      }
      return await parse(input, METADATA_OPTS);
    } catch {
      // exifr throws on truncated/odd files — treat as "nothing readable".
      return undefined;
    }
  }

  // ---------- What the original gives away ----------

  const str = (v: unknown): string => (typeof v === 'string' ? v.replace(/\0/g, '').trim() : '');
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const takenFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  function coord(value: number, pos: string, neg: string): string {
    return `${Math.abs(value).toFixed(5)}° ${value < 0 ? neg : pos}`;
  }

  /**
   * The fields a stranger could learn something from, read before the photo
   * is cleaned. Labels and values are set with textContent: metadata strings
   * come from the file and are untrusted.
   */
  function renderFindings(target: HTMLElement, fields: MetadataFields | undefined): void {
    const f = fields ?? {};
    const used = new Set<string>();
    const rows: { label: string; value: string; gps?: boolean }[] = [];

    const lat = num(f['latitude']);
    const lon = num(f['longitude']);
    if (lat !== null && lon !== null && !(lat === 0 && lon === 0)) {
      const alt = num(f['GPSAltitude']);
      rows.push({
        label: 'Location',
        value: `${coord(lat, 'N', 'S')}, ${coord(lon, 'E', 'W')}${alt !== null ? `, ${Math.round(alt)} m altitude` : ''}`,
        gps: true,
      });
    }
    for (const k of Object.keys(f)) if (/^GPS/i.test(k) || k === 'latitude' || k === 'longitude') used.add(k);

    const make = str(f['Make']);
    const model = str(f['Model']);
    const camera = model && make && model.toLowerCase().startsWith(make.toLowerCase()) ? model : [make, model].filter(Boolean).join(' ');
    if (camera) rows.push({ label: 'Camera', value: camera });
    const lens = str(f['LensModel']);
    if (lens) rows.push({ label: 'Lens', value: lens });

    let taken = '';
    for (const key of ['DateTimeOriginal', 'CreateDate', 'ModifyDate', 'DateCreated']) {
      const v = f[key];
      if (v instanceof Date && !Number.isNaN(v.getTime())) taken = takenFmt.format(v);
      else if (str(v)) taken = str(v);
      if (taken) break;
    }
    if (taken) rows.push({ label: 'Date taken', value: taken });

    const software = str(f['Software']) || str(f['CreatorTool']) || str(f['HostComputer']);
    if (software) rows.push({ label: 'Software', value: software });
    for (const k of ['Make', 'Model', 'LensModel', 'DateTimeOriginal', 'CreateDate', 'ModifyDate', 'DateCreated', 'Software', 'CreatorTool', 'HostComputer']) used.add(k);

    const others = Object.keys(f).filter((k) => f[k] !== undefined && !used.has(k)).length;

    const intro = document.createElement('p');
    intro.className = 'field-hint exr-found-intro';
    if (rows.length === 0) {
      intro.textContent = others
        ? `Found before cleaning: no location, camera, date or software, but ${others} other technical field${others === 1 ? '' : 's'}.`
        : 'Found before cleaning: no location, camera, date or software details.';
      target.replaceChildren(intro);
      return;
    }
    intro.textContent = 'Found before cleaning:';
    const dl = document.createElement('dl');
    dl.className = 'exr-found';
    for (const r of rows) {
      const dt = document.createElement('dt');
      dt.textContent = r.label;
      const dd = document.createElement('dd');
      dd.textContent = r.value;
      if (r.gps) {
        dd.append(' ');
        dd.append(badge('This reveals where the photo was taken', 'danger'));
      }
      dl.append(dt, dd);
    }
    if (others) {
      const dt = document.createElement('dt');
      dt.textContent = 'Other';
      const dd = document.createElement('dd');
      dd.textContent = `${others} more technical field${others === 1 ? '' : 's'} (exposure, orientation, colour profile and the like)`;
      dl.append(dt, dd);
    }
    target.replaceChildren(intro, dl);
  }

  // ---------- Small DOM builders (textContent only — filenames are untrusted) ----------

  function badge(text: string, kind: '' | 'ok' | 'warn' | 'danger'): HTMLSpanElement {
    const el = document.createElement('span');
    el.className = kind ? `badge badge-${kind}` : 'badge';
    el.textContent = text;
    return el;
  }

  function detectType(file: File): string | null {
    if (EXT_BY_TYPE[file.type]) return file.type;
    const ext = file.name.toLowerCase().split('.').pop() ?? '';
    return TYPE_BY_EXT[ext] ?? null;
  }

  function cleanName(original: string, outType: string): string {
    const dot = original.lastIndexOf('.');
    const base = dot > 0 ? original.slice(0, dot) : original;
    return `${base}-clean.${EXT_BY_TYPE[outType] ?? 'png'}`;
  }

  function encodeCanvas(bitmap: ImageBitmap, type: string): Promise<Blob | null> {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Promise.resolve(null);
    ctx.drawImage(bitmap, 0, 0);
    return new Promise((resolve) => {
      // PNG ignores quality (lossless); JPEG/WebP re-encode at 0.95.
      canvas.toBlob(resolve, type, type === 'image/png' ? undefined : 0.95);
    });
  }

  // ---------- Browser-added profiles ----------
  //
  // Recent Chromium builds tag canvas-encoded JPEG and WebP files with a
  // generic "sRGB, Google Inc. 2016" ICC profile. It says nothing about the
  // photo or its owner, but it is still metadata, and untagged images are
  // displayed as sRGB anyway, so drop it to make the output genuinely bare.

  function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p, at);
      at += p.length;
    }
    return out;
  }

  /** Keeps the JFIF APP0 header; drops every other APPn and COM segment before the image data. */
  function stripJpeg(b: Uint8Array): Uint8Array | null {
    if (b[0] !== 0xff || b[1] !== 0xd8) return null;
    const parts: Uint8Array[] = [b.subarray(0, 2)];
    let i = 2;
    while (i + 4 <= b.length && b[i] === 0xff) {
      const marker = b[i + 1]!;
      if (!((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe)) break;
      const end = i + 2 + ((b[i + 2]! << 8) | b[i + 3]!);
      if (end > b.length || end <= i + 2) return null;
      const isJfif = marker === 0xe0 && String.fromCharCode(...b.subarray(i + 4, i + 8)) === 'JFIF';
      if (isJfif) parts.push(b.subarray(i, end));
      i = end;
    }
    parts.push(b.subarray(i));
    return concat(parts);
  }

  /** Drops ICCP, EXIF and XMP chunks from a RIFF WebP and clears their VP8X flags. */
  function stripWebp(b: Uint8Array): Uint8Array | null {
    const tag = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
    if (b.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return null;
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const parts: Uint8Array[] = [];
    let i = 12;
    while (i + 8 <= b.length) {
      const id = tag(i);
      const size = view.getUint32(i + 4, true);
      const end = i + 8 + size + (size % 2);
      if (end > b.length) return null;
      if (id === 'VP8X') {
        const chunk = b.slice(i, end);
        chunk[8] = chunk[8]! & ~(0x20 | 0x08 | 0x04);
        parts.push(chunk);
      } else if (id !== 'ICCP' && id !== 'EXIF' && id !== 'XMP ') parts.push(b.subarray(i, end));
      i = end;
    }
    const body = concat(parts);
    const head = new Uint8Array(12);
    head.set(b.subarray(0, 12));
    new DataView(head.buffer).setUint32(4, body.length + 4, true);
    return concat([head, body]);
  }

  async function stripBrowserProfile(blob: Blob): Promise<Blob> {
    try {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const out = blob.type === 'image/jpeg' ? stripJpeg(bytes) : blob.type === 'image/webp' ? stripWebp(bytes) : null;
      return out ? new Blob([out as Uint8Array<ArrayBuffer>], { type: blob.type }) : blob;
    } catch {
      return blob; // never fail a clean over this; the verification pass will say what remains
    }
  }

  function updateStats(): void {
    statCount.textContent = String(cleanedCount);
    statBefore.textContent = formatBytes(totalBefore);
    statAfter.textContent = formatBytes(totalAfter);
    downloadAllBtn.disabled = results.length === 0;
    clearBtn.disabled = resultsList.childElementCount === 0;
  }

  // ---------- Per-file pipeline ----------

  async function processOne(file: File): Promise<void> {
    const li = document.createElement('li');
    const left = document.createElement('div');
    const nameEl = document.createElement('div');
    const nameStrong = document.createElement('strong');
    nameStrong.textContent = file.name;
    nameEl.append(nameStrong);
    const detail = document.createElement('div');
    detail.className = 'field-hint';
    detail.textContent = 'Processing…';
    const badgeRow = document.createElement('div');
    badgeRow.className = 'exr-badges';
    const findings = document.createElement('div');
    findings.className = 'exr-findings';
    left.className = 'exr-item';
    left.append(nameEl, findings, detail, badgeRow);
    li.append(left);
    resultsList.append(li);
    clearBtn.disabled = false;

    const fail = (message: string): void => {
      detail.textContent = message;
      detail.className = 'field-error';
      badgeRow.append(badge('Skipped', 'danger'));
    };

    try {
      if (file.size === 0) {
        fail('Empty file (0 bytes), so there is nothing to clean.');
        return;
      }
      const type = detectType(file);
      if (!type) {
        fail(`Unsupported format${file.type ? ` (${file.type})` : ''}. This tool cleans JPEG, PNG and WebP only.`);
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        fail(`${formatBytes(file.size)} is over the 50 MB per-photo limit.`);
        return;
      }

      // Read what the original carries first, so it can be shown before it is gone.
      const parse = await loadParser();
      const original = parse ? await tryParse(file, parse) : undefined;
      if (parse) renderFindings(findings, original);
      detail.textContent = 'Cleaning…';

      let bitmap: ImageBitmap;
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        fail('Could not decode this file. It may be corrupt, truncated, or not really a JPEG/PNG/WebP.');
        return;
      }

      if (bitmap.width > MAX_SIDE || bitmap.height > MAX_SIDE) {
        const dims = `${bitmap.width} × ${bitmap.height}`;
        bitmap.close();
        fail(`${dims}px exceeds the browser's ${MAX_SIDE}px canvas limit, so resize the image first.`);
        return;
      }

      const encoded = await encodeCanvas(bitmap, type);
      bitmap.close();
      if (!encoded || encoded.size === 0) {
        fail('This browser could not re-encode the image on a canvas.');
        return;
      }
      const blob = await stripBrowserProfile(encoded);

      // Safari can silently fall back to PNG when asked to encode WebP.
      const outType = EXT_BY_TYPE[blob.type] ? blob.type : 'image/png';
      const fellBack = outType !== type;
      const outName = cleanName(file.name, outType);

      const delta = ((blob.size - file.size) / file.size) * 100;
      const deltaText = `${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}%`;
      detail.textContent =
        `${formatBytes(file.size)} to ${formatBytes(blob.size)} (${deltaText})` +
        (fellBack ? ' · saved as PNG because this browser cannot encode WebP' : '');
      detail.className = 'field-hint';

      // Prove it worked: parse the output with exifr and show the result.
      if (parse) {
        const before = metadataSummary(original);
        const after = metadataSummary(await tryParse(blob, parse));
        if (before.count > 0) {
          badgeRow.append(
            badge(
              `Removed ${before.count} metadata field${before.count === 1 ? '' : 's'}${before.hasGps ? ', including GPS' : ''}`,
              'warn'
            )
          );
        } else {
          badgeRow.append(badge('No metadata found in original', ''));
        }
        if (after.count === 0) {
          badgeRow.append(badge('Output verified: no metadata found', 'ok'));
        } else {
          // Should be unreachable with a canvas re-encode; surface it honestly.
          badgeRow.append(badge(`${after.count} field${after.count === 1 ? '' : 's'} still present; do not rely on this file`, 'danger'));
        }
      } else {
        badgeRow.append(badge('Verification unavailable (metadata still stripped by the re-encode)', 'warn'));
      }

      const downloadBtn = document.createElement('button');
      downloadBtn.type = 'button';
      downloadBtn.className = 'btn btn-ghost btn-sm';
      downloadBtn.textContent = 'Download';
      downloadBtn.setAttribute('aria-label', `Download ${outName}`);
      downloadBtn.addEventListener('click', () => downloadBlob(blob, outName));
      li.append(downloadBtn);

      results.push({ name: outName, blob });
      cleanedCount++;
      totalBefore += file.size;
      totalAfter += blob.size;
      updateStats();
    } catch {
      fail('Unexpected error while processing this photo.');
    }
  }

  // Process drops sequentially so a folder of photos never decodes all at once.
  let queue: Promise<void> = Promise.resolve();
  wireDropzone(
    dropzone,
    (files) => {
      errorEl.textContent = '';
      for (const file of files) {
        queue = queue.then(() => processOne(file));
      }
    },
    'image/jpeg,image/png,image/webp'
  );

  if (typeof createImageBitmap !== 'function') {
    errorEl.textContent = 'This browser does not support the image APIs this tool needs (createImageBitmap).';
  }

  // ---------- Toolbar ----------

  downloadAllBtn.addEventListener('click', async () => {
    if (results.length === 0) return;
    downloadAllBtn.disabled = true;
    try {
      for (const r of results) {
        downloadBlob(r.blob, r.name);
        // Space the clicks out — rapid successive downloads get dropped.
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      if (results.length > 1) showToast(`Started ${results.length} downloads`);
    } finally {
      downloadAllBtn.disabled = false;
    }
  });

  clearBtn.addEventListener('click', () => {
    results.length = 0;
    cleanedCount = 0;
    totalBefore = 0;
    totalAfter = 0;
    resultsList.textContent = '';
    errorEl.textContent = '';
    statCount.textContent = '–';
    statBefore.textContent = '–';
    statAfter.textContent = '–';
    downloadAllBtn.disabled = true;
    clearBtn.disabled = true;
  });
}
