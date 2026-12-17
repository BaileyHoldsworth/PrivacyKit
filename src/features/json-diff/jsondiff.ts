import { diffArrays } from 'diff';

/**
 * Semantic JSON comparison. Both inputs are parsed values, so whitespace and
 * key order never register; only data does. Paths are RFC 6901 JSON Pointers.
 *
 * Arrays are matched with a longest-common-subsequence pass over each
 * element's canonical form, so inserting one item at the front reports one
 * addition, not a change at every index. Removed and added runs that sit at
 * the same position are paired and compared deeply, which is how an edited
 * object inside a list shows its individual field changes. With ignoreOrder,
 * arrays are compared as multisets instead: an item counts as unchanged if an
 * equal item exists anywhere on the other side.
 */

export type Kind = 'added' | 'removed' | 'changed';

export interface Difference {
  kind: Kind;
  path: string;
  before?: unknown;
  after?: unknown;
}

export interface PatchOp {
  op: 'add' | 'remove' | 'replace';
  path: string;
  value?: unknown;
}

export interface DiffResult {
  differences: Difference[];
  /** RFC 6902 operations that turn the first document into the second, in order. */
  patch: PatchOp[];
  /** Scalar values present, and equal, on both sides. */
  unchanged: number;
}

type Obj = Record<string, unknown>;

export const typeOf = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

export const escapePointer = (key: string): string => key.replace(/~/g, '~0').replace(/\//g, '~1');

const has = (o: Obj, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Compact JSON with keys sorted at every level (and arrays sorted when order is ignored). */
export function makeCanonical(ignoreOrder: boolean): (v: unknown) => string {
  const cache = new WeakMap<object, string>();
  const canon = (v: unknown): string => {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    const hit = cache.get(v);
    if (hit !== undefined) return hit;
    let out: string;
    if (Array.isArray(v)) {
      const parts = v.map(canon);
      if (ignoreOrder) parts.sort();
      out = `[${parts.join(',')}]`;
    } else {
      const o = v as Obj;
      out = `{${Object.keys(o)
        .sort()
        .map((k) => `${JSON.stringify(k)}:${canon(o[k])}`)
        .join(',')}}`;
    }
    cache.set(v, out);
    return out;
  };
  return canon;
}

/** The value with keys sorted (and arrays sorted when order is ignored), for display. */
export function sortDeep(v: unknown, canon: (v: unknown) => string, ignoreOrder: boolean): unknown {
  if (Array.isArray(v)) {
    const items = v.map((x) => sortDeep(x, canon, ignoreOrder));
    if (ignoreOrder) {
      const keyed = v.map((x, i) => [canon(x), items[i]] as const);
      keyed.sort((p, q) => (p[0] < q[0] ? -1 : p[0] > q[0] ? 1 : 0));
      return keyed.map((p) => p[1]);
    }
    return items;
  }
  if (v !== null && typeof v === 'object') {
    const o = v as Obj;
    const out: Obj = {};
    for (const k of Object.keys(o).sort()) out[k] = sortDeep(o[k], canon, ignoreOrder);
    return out;
  }
  return v;
}

function leafCount(v: unknown): number {
  if (v === null || typeof v !== 'object') return 1;
  let n = 0;
  for (const x of Array.isArray(v) ? v : Object.values(v as Obj)) n += leafCount(x);
  return n;
}

export function diffJson(a: unknown, b: unknown, ignoreOrder: boolean): DiffResult {
  const differences: Difference[] = [];
  const patch: PatchOp[] = [];
  let unchanged = 0;
  const canon = makeCanonical(ignoreOrder);

  const replace = (path: string, before: unknown, after: unknown) => {
    differences.push({ kind: 'changed', path, before, after });
    patch.push({ op: 'replace', path, value: after });
  };

  const walk = (x: unknown, y: unknown, path: string): void => {
    const tx = typeOf(x);
    if (tx !== typeOf(y)) {
      replace(path, x, y);
      return;
    }
    if (tx === 'object') {
      const ox = x as Obj;
      const oy = y as Obj;
      for (const k of Object.keys(ox)) {
        const p = `${path}/${escapePointer(k)}`;
        if (!has(oy, k)) {
          differences.push({ kind: 'removed', path: p, before: ox[k] });
          patch.push({ op: 'remove', path: p });
        }
      }
      for (const k of Object.keys(oy)) {
        const p = `${path}/${escapePointer(k)}`;
        if (!has(ox, k)) {
          differences.push({ kind: 'added', path: p, after: oy[k] });
          patch.push({ op: 'add', path: p, value: oy[k] });
        }
      }
      for (const k of Object.keys(ox)) {
        if (has(oy, k)) walk(ox[k], oy[k], `${path}/${escapePointer(k)}`);
      }
      return;
    }
    if (tx === 'array') {
      walkArray(x as unknown[], y as unknown[], path);
      return;
    }
    if (x === y) unchanged++;
    else replace(path, x, y);
  };

  const walkArray = (xs: unknown[], ys: unknown[], path: string): void => {
    const removed: number[] = [];
    const added: number[] = [];
    const pairs: [number, number][] = [];

    if (ignoreOrder) {
      const pool = new Map<string, number[]>();
      xs.forEach((v, i) => {
        const key = canon(v);
        const list = pool.get(key);
        if (list) list.push(i);
        else pool.set(key, [i]);
      });
      ys.forEach((v, j) => {
        const list = pool.get(canon(v));
        if (list && list.length) {
          list.shift();
          unchanged += leafCount(v);
        } else {
          added.push(j);
        }
      });
      for (const list of pool.values()) removed.push(...list);
      removed.sort((p, q) => p - q);
      for (const i of [...removed].reverse()) patch.push({ op: 'remove', path: `${path}/${i}` });
      for (const i of removed) differences.push({ kind: 'removed', path: `${path}/${i}`, before: xs[i] });
      for (const j of added) {
        differences.push({ kind: 'added', path: `${path}/${j}`, after: ys[j] });
        patch.push({ op: 'add', path: `${path}/-`, value: ys[j] });
      }
      return;
    }

    const chunks = diffArrays(xs.map(canon), ys.map(canon), { timeout: 400 });
    if (!chunks) {
      // Too many differences to align quickly: compare position by position.
      const n = Math.min(xs.length, ys.length);
      for (let k = 0; k < n; k++) pairs.push([k, k]);
      for (let k = n; k < xs.length; k++) removed.push(k);
      for (let k = n; k < ys.length; k++) added.push(k);
    } else {
      let i = 0;
      let j = 0;
      for (let c = 0; c < chunks.length; c++) {
        const ch = chunks[c]!;
        const count = ch.count ?? ch.value.length;
        if (!ch.added && !ch.removed) {
          for (let k = 0; k < count; k++) unchanged += leafCount(xs[i + k]);
          i += count;
          j += count;
        } else if (ch.removed) {
          const next = chunks[c + 1];
          if (next && next.added) {
            const nextCount = next.count ?? next.value.length;
            const paired = Math.min(count, nextCount);
            for (let k = 0; k < paired; k++) pairs.push([i + k, j + k]);
            for (let k = paired; k < count; k++) removed.push(i + k);
            for (let k = paired; k < nextCount; k++) added.push(j + k);
            i += count;
            j += nextCount;
            c++;
          } else {
            for (let k = 0; k < count; k++) removed.push(i + k);
            i += count;
          }
        } else {
          for (let k = 0; k < count; k++) added.push(j + k);
          j += count;
        }
      }
    }

    // Patch order matters for arrays: removals from the highest index down,
    // then insertions in ascending order, then edits at their final index.
    for (const i of [...removed].reverse()) patch.push({ op: 'remove', path: `${path}/${i}` });
    for (const i of removed) differences.push({ kind: 'removed', path: `${path}/${i}`, before: xs[i] });
    for (const j of added) {
      differences.push({ kind: 'added', path: `${path}/${j}`, after: ys[j] });
      patch.push({ op: 'add', path: `${path}/${j}`, value: ys[j] });
    }
    for (const [i, j] of pairs) walk(xs[i], ys[j], `${path}/${j}`);
  };

  walk(a, b, '');
  return { differences, patch, unchanged };
}
