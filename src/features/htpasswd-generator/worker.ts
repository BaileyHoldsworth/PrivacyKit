/// <reference lib="webworker" />
/*
 * Hashing for the htpasswd generator, off the main thread: bcrypt at cost 12
 * takes a noticeable fraction of a second per user, and the page must stay
 * responsive while a list of users is processed. Salts arrive from the page,
 * which draws them through src/lib/random.ts.
 */
import bcrypt from 'bcryptjs';
import { createMD5, createSHA1 } from 'hash-wasm';
import { md5crypt } from './apr1';

export type Alg = 'bcrypt' | 'apr1' | 'sha';

export interface Entry {
  user: string;
  password: string;
  /** bcrypt: 16 random bytes; apr1: 8 salt characters; sha: unused. */
  salt: Uint8Array | string;
}

export interface HtRequest {
  id: number;
  alg: Alg;
  cost: number;
  entries: Entry[];
}

export type HtResponse = { id: number; ok: true; lines: string[]; ms: number } | { id: number; ok: false; message: string };

const enc = new TextEncoder();

function b64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

self.onmessage = async (e: MessageEvent<HtRequest>) => {
  const { id, alg, cost, entries } = e.data;
  const t0 = performance.now();
  try {
    const lines: string[] = [];
    if (alg === 'bcrypt') {
      for (const en of entries) {
        // $2y$ is the tag Apache's own htpasswd -B writes; bcryptjs computes it exactly as $2b$.
        const salt = `$2y$${String(cost).padStart(2, '0')}$${bcrypt.encodeBase64(en.salt as Uint8Array, 16)}`;
        lines.push(`${en.user}:${bcrypt.hashSync(en.password, salt)}`);
      }
    } else if (alg === 'apr1') {
      const h = await createMD5();
      for (const en of entries) lines.push(`${en.user}:${md5crypt(enc.encode(en.password), en.salt as string, h)}`);
    } else {
      const h = await createSHA1();
      for (const en of entries) {
        h.init();
        h.update(enc.encode(en.password));
        lines.push(`${en.user}:{SHA}${b64(h.digest('binary'))}`);
      }
    }
    const res: HtResponse = { id, ok: true, lines, ms: performance.now() - t0 };
    self.postMessage(res);
  } catch (err) {
    const res: HtResponse = { id, ok: false, message: err instanceof Error ? err.message : String(err) };
    self.postMessage(res);
  }
};
