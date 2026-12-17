/**
 * Argon2id parameter sets. The five OWASP rows come from the OWASP Password
 * Storage Cheat Sheet, which treats them as equal-strength trade-offs between
 * memory and passes; the last is RFC 9106 section 4's second recommendation (its first, 2 GiB,
 * is beyond what a browser tab can allocate).
 */
export interface Preset {
  id: string;
  label: string;
  memory: number;
  iterations: number;
  parallelism: number;
}

export const PRESETS: Preset[] = [
  { id: 'owasp-19', label: 'OWASP: 19 MiB, t=2, p=1', memory: 19456, iterations: 2, parallelism: 1 },
  { id: 'owasp-46', label: 'OWASP: 46 MiB, t=1, p=1', memory: 47104, iterations: 1, parallelism: 1 },
  { id: 'owasp-12', label: 'OWASP: 12 MiB, t=3, p=1', memory: 12288, iterations: 3, parallelism: 1 },
  { id: 'owasp-9', label: 'OWASP: 9 MiB, t=4, p=1', memory: 9216, iterations: 4, parallelism: 1 },
  { id: 'owasp-7', label: 'OWASP: 7 MiB, t=5, p=1', memory: 7168, iterations: 5, parallelism: 1 },
  { id: 'rfc-64', label: 'RFC 9106: 64 MiB, t=3, p=4', memory: 65536, iterations: 3, parallelism: 4 },
];
