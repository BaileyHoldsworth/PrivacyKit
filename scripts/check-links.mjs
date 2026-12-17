#!/usr/bin/env node
/**
 * Internal link check over dist/ (strict; --allow-missing downgrades to a
 * report). Every href/src in every built HTML page that points inside the
 * site is resolved against the files on disk: "/x/" must have dist/x/index.html,
 * "/a.png" must exist, and "#id" fragments on internal pages must match an
 * element id. External URLs are skipped.
 *
 * This replaced a linkinator crawl: at ~4,000 links its local server began
 * dropping requests (status 0), and reading the files directly is both exact
 * and fast.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative, sep } from 'node:path';
import { parse } from 'node-html-parser';

const DIST = join(process.cwd(), 'dist');
const ALLOW_MISSING = process.argv.includes('--allow-missing');

if (!existsSync(DIST)) {
  console.error('check-links: dist/ not found — run `npx astro build` first.');
  process.exit(1);
}

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith('.html')) out.push(p);
  }
  return out;
}

const route = (file) => '/' + relative(DIST, file).split(sep).join('/').replace(/index\.html$/, '');

/** Resolve a site path to a file in dist, or null. */
function resolveFile(pathname) {
  let p;
  try {
    p = decodeURIComponent(pathname);
  } catch {
    p = pathname;
  }
  const abs = join(DIST, p);
  if (p.endsWith('/')) return existsSync(join(abs, 'index.html')) ? join(abs, 'index.html') : null;
  if (existsSync(abs) && statSync(abs).isFile()) return abs;
  if (existsSync(join(abs, 'index.html'))) return join(abs, 'index.html');
  return null;
}

const idCache = new Map();
function idsOf(file) {
  if (!idCache.has(file)) {
    const root = parse(readFileSync(file, 'utf8'));
    idCache.set(file, new Set(root.querySelectorAll('[id]').map((el) => el.getAttribute('id'))));
  }
  return idCache.get(file);
}

const pages = walk(DIST);
const broken = [];
let checked = 0;

for (const file of pages) {
  const from = route(file);
  const root = parse(readFileSync(file, 'utf8'));
  const refs = [
    ...root.querySelectorAll('a[href]').map((el) => el.getAttribute('href')),
    ...root.querySelectorAll('link[href]').map((el) => el.getAttribute('href')),
    ...root.querySelectorAll('script[src], img[src], source[src], iframe[src]').map((el) => el.getAttribute('src')),
  ];
  for (const raw of refs) {
    if (!raw || /^(https?:|mailto:|tel:|data:|javascript:|blob:)/i.test(raw) || raw.startsWith('//')) continue;
    checked++;
    const url = new URL(raw, `http://site${from}`);
    const target = url.pathname === from && raw.startsWith('#') ? file : resolveFile(url.pathname);
    if (!target) {
      broken.push(`  ✗ 404 ${url.pathname} (linked from ${from})`);
      continue;
    }
    const frag = url.hash.slice(1);
    if (frag && frag !== 'top' && target.endsWith('.html')) {
      let id = frag;
      try {
        id = decodeURIComponent(frag);
      } catch {}
      if (!idsOf(target).has(id)) broken.push(`  ✗ #${frag} missing on ${route(target)} (linked from ${from})`);
    }
  }
}

for (const line of broken) console.log(line);
console.log(
  `check-links: ${checked} internal link(s) in ${pages.length} page(s) checked — ${broken.length} broken` +
    (ALLOW_MISSING && broken.length > 0 ? ' (--allow-missing: report-only)' : '') +
    '.',
);
process.exit(broken.length > 0 && !ALLOW_MISSING ? 1 : 0);
