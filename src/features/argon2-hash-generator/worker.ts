/// <reference lib="webworker" />
/*
 * Argon2 runs here, off the main thread: at 64 MiB and above a single hash can
 * take seconds, and the page must keep responding meanwhile. hash-wasm's
 * WebAssembly build does the memory-hard work; this file only relays messages.
 */
import { argon2d, argon2i, argon2id, argon2Verify } from 'hash-wasm';

export type Variant = 'argon2id' | 'argon2i' | 'argon2d';

export type WorkerRequest =
  | {
      id: number;
      op: 'hash';
      variant: Variant;
      password: Uint8Array;
      salt: Uint8Array;
      secret: Uint8Array;
      memory: number;
      iterations: number;
      parallelism: number;
      hashLength: number;
    }
  | { id: number; op: 'verify'; password: Uint8Array; encoded: string; secret: Uint8Array };

export type WorkerResponse =
  | { id: number; ok: true; op: 'hash'; encoded: string; raw: Uint8Array; ms: number }
  | { id: number; ok: true; op: 'verify'; match: boolean; ms: number }
  | { id: number; ok: false; message: string };

const FN = { argon2id, argon2i, argon2d } as const;

self.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  const t0 = performance.now();
  try {
    if (req.op === 'hash') {
      const opts = {
        password: req.password,
        salt: req.salt,
        secret: req.secret.length ? req.secret : undefined,
        memorySize: req.memory,
        iterations: req.iterations,
        parallelism: req.parallelism,
        hashLength: req.hashLength,
      };
      // One computation gives both forms: the encoded string carries the raw
      // tag in unpadded Base64, decoded below rather than hashing twice.
      const encoded = await FN[req.variant]({ ...opts, outputType: 'encoded' });
      const tagB64 = encoded.slice(encoded.lastIndexOf('$') + 1);
      const bin = atob(tagB64 + '='.repeat((4 - (tagB64.length % 4)) % 4));
      const raw = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const msg: WorkerResponse = { id: req.id, ok: true, op: 'hash', encoded, raw, ms: performance.now() - t0 };
      self.postMessage(msg);
    } else {
      const match = await argon2Verify({
        password: req.password,
        hash: req.encoded,
        secret: req.secret.length ? req.secret : undefined,
      });
      const msg: WorkerResponse = { id: req.id, ok: true, op: 'verify', match, ms: performance.now() - t0 };
      self.postMessage(msg);
    }
  } catch (err) {
    const msg: WorkerResponse = { id: req.id, ok: false, message: err instanceof Error ? err.message : String(err) };
    self.postMessage(msg);
  }
};
