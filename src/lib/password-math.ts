/**
 * Build-time maths for the /password-generator/<preset>/ pages: keyspace,
 * brute-force times at several attacker speeds, the cost of requiring every
 * character class, policy checks and an equivalent passphrase. All figures
 * come from the preset's length and character sets.
 */

export interface CharSets {
  lower: boolean;
  upper: boolean;
  numbers: boolean;
  symbols: boolean;
}

/** Pool sizes, matching src/features/password-generator/client.ts. */
export const CLASS_SIZES = { lower: 26, upper: 26, numbers: 10, symbols: 32 } as const;
export const CLASS_NAMES: Record<keyof CharSets, string> = {
  lower: 'lowercase letter',
  upper: 'capital letter',
  numbers: 'digit',
  symbols: 'symbol',
};

export const activeClasses = (sets: CharSets) =>
  (Object.keys(CLASS_SIZES) as (keyof CharSets)[]).filter((k) => sets[k]);
export const poolSize = (sets: CharSets) => activeClasses(sets).reduce((n, k) => n + CLASS_SIZES[k], 0);
export const bitsFor = (length: number, pool: number) => length * Math.log2(pool);

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (n: number) => String(n).split('').map((d) => (d === '-' ? '⁻' : SUP[Number(d)])).join('');

/** 3.7 × 10³¹ (2 significant figures), or a plain figure below a million. */
export function sci(x: number): string {
  if (x < 1e6) return Math.round(x).toLocaleString('en-AU');
  const e = Math.floor(Math.log10(x));
  let m = x / 10 ** e;
  let exp = e;
  if (+m.toFixed(1) >= 10) {
    m /= 10;
    exp += 1;
  }
  return `${m.toFixed(1)} × 10${sup(exp)}`;
}

/** Exact count of strings of `length` that contain at least one of every active class. */
export function validCount(length: number, sets: CharSets): bigint {
  const classes = activeClasses(sets);
  const pool = poolSize(sets);
  let total = 0n;
  for (let mask = 0; mask < 1 << classes.length; mask++) {
    let removed = 0;
    let size = 0;
    classes.forEach((c, i) => {
      if (mask & (1 << i)) {
        removed += CLASS_SIZES[c];
        size++;
      }
    });
    const term = BigInt(pool - removed) ** BigInt(length);
    total += size % 2 === 0 ? term : -term;
  }
  return total;
}

/** a / b for big integers, as a float. */
export function ratio(a: bigint, b: bigint): number {
  const scale = 10n ** 15n;
  return Number((a * scale) / b) / 1e15;
}

const YEAR = 365.25 * 86400;
const UNIVERSE_YEARS = 13.8e9;

/** Human duration for a number of seconds, from "under a second" to 10ⁿ years. */
export function duration(seconds: number): string {
  if (seconds < 1) return 'under a second';
  const fmt = (v: number, unit: string) => {
    const shown = v >= 100 ? Math.round(v).toLocaleString('en-AU') : String(+v.toPrecision(2));
    return `${shown} ${shown === '1' ? unit.replace(/s$/, '') : unit}`;
  };
  if (seconds < 60) return fmt(seconds, 'seconds');
  if (seconds < 3600) return fmt(seconds / 60, 'minutes');
  if (seconds < 86400) return fmt(seconds / 3600, 'hours');
  if (seconds < YEAR) return fmt(seconds / 86400, 'days');
  const years = seconds / YEAR;
  if (years < 1000) return fmt(years, 'years');
  if (years < 1e6) return fmt(years / 1e3, 'thousand years');
  if (years < 1e9) return fmt(years / 1e6, 'million years');
  if (years < 1e12) return fmt(years / 1e9, 'billion years');
  return `${sci(years)} years`;
}

export const yearsOf = (seconds: number) => seconds / YEAR;
export const universes = (seconds: number) => seconds / YEAR / UNIVERSE_YEARS;

export interface Attacker {
  label: string;
  rate: number;
  rateText: string;
}

/** Guess rates, ordered slow to fast. Rough orders of magnitude, stated as such on the page. */
export const ATTACKERS: Attacker[] = [
  { label: 'Rate-limited login', rate: 100 / 3600, rateText: '100 an hour' },
  { label: 'Unlimited login', rate: 1e3, rateText: '1,000/s' },
  { label: 'bcrypt (cost 12), 8 GPUs', rate: 1e4, rateText: '~10,000/s' },
  { label: 'Generic offline estimate', rate: 1e10, rateText: '10¹⁰/s' },
  { label: 'MD5 or NTLM, GPU cluster', rate: 1e12, rateText: '~10¹²/s' },
];

/** Average time to find the password: half the keyspace at the given rate. */
export const averageSeconds = (bits: number, rate: number) => 2 ** bits / 2 / rate;

export interface PolicyCheck {
  rule: string;
  /** The rule's name mid-sentence. */
  inline?: string;
  requirement: string;
  verdict: string;
  ok: boolean;
}

export function policyChecks(length: number, sets: CharSets): PolicyCheck[] {
  const chars = (k: number) => (k === 1 ? 'one character' : `${k} characters`);
  const atLeast = (rule: string, n: number, requirement = `At least ${n} characters`, extraOk = true, extraFail = ''): PolicyCheck => {
    if (length < n) return { rule, requirement, verdict: `Short by ${n - length}`, ok: false };
    if (!extraOk) return { rule, requirement, verdict: extraFail, ok: false };
    return { rule, requirement, verdict: length === n ? 'Passes, exactly' : `Passes by ${length - n}`, ok: true };
  };
  const between = (rule: string, lo: number, hi: number): PolicyCheck => {
    const requirement = `${lo} to ${hi}`;
    if (length > hi) return { rule, requirement, verdict: `Too long by ${chars(length - hi)}`, ok: false };
    if (length < lo) return { rule, requirement, verdict: `Too short by ${chars(lo - length)}`, ok: false };
    return { rule, requirement, verdict: `Fits, ${hi - length} spare`, ok: true };
  };
  const letters = sets.lower || sets.upper;
  return [
    { ...atLeast('NIST SP 800-63B, password alone', 15, '15 or more'), inline: "NIST's 15-character rule for a password used alone" },
    { ...atLeast('NIST SP 800-63B, with MFA', 8, '8 or more'), inline: "NIST's 8-character rule with MFA" },
    { ...atLeast('PCI DSS 4.0 (8.3.6)', 12, '12 or more, letters and digits', letters && sets.numbers, 'Fails: needs letters and digits'), inline: 'PCI DSS 4.0' },
    { ...atLeast('CIS Controls 5.2, no MFA', 14, '14 or more'), inline: "CIS Controls' 14 characters without MFA" },
    { ...between('Microsoft Entra ID', 8, 256), inline: "Microsoft Entra ID's 8 to 256" },
    { ...between('WPA2 Wi-Fi passphrase', 8, 63), inline: "WPA2's 63-character passphrase limit" },
    {
      rule: 'bcrypt hashing',
      inline: "bcrypt's 72-byte input",
      requirement: 'First 72 bytes only',
      verdict: length <= 72 ? `Hashed in full, ${72 - length} spare` : `Last ${chars(length - 72)} ignored`,
      ok: length <= 72,
    },
    {
      rule: 'Symbol-required sites',
      inline: 'sites that insist on a symbol',
      requirement: 'One or more symbols',
      verdict: sets.symbols ? 'Passes, one is always included' : 'Rejected: no symbols',
      ok: sets.symbols,
    },
  ];
}

/** EFF long wordlist: 7,776 words, so log2(7776) ≈ 12.92 bits a word. */
export const EFF_WORDS = 7776;
export const BITS_PER_WORD = Math.log2(EFF_WORDS);
