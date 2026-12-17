/** Snowflake ID layouts and BigInt helpers. */

export interface Field {
  name: string;
  bits: number;
}

export interface Layout {
  id: string;
  label: string;
  epoch: bigint;
  /** Bits used by the timestamp. */
  tsBits: number;
  /** Fields below the timestamp, most significant first. */
  fields: Field[];
  /** Short source note shown under the preset. */
  note: string;
}

export const LAYOUTS: Layout[] = [
  {
    id: 'discord',
    label: 'Discord',
    epoch: 1420070400000n,
    tsBits: 42,
    fields: [
      { name: 'Internal worker ID', bits: 5 },
      { name: 'Internal process ID', bits: 5 },
      { name: 'Increment', bits: 12 },
    ],
    note: 'Epoch 1 January 2015 (1420070400000 ms). 42-bit timestamp, then 5-bit worker, 5-bit process and 12-bit increment.',
  },
  {
    id: 'twitter',
    label: 'Twitter / X',
    epoch: 1288834974657n,
    tsBits: 41,
    fields: [
      { name: 'Datacenter ID', bits: 5 },
      { name: 'Worker ID', bits: 5 },
      { name: 'Sequence', bits: 12 },
    ],
    note: 'Epoch 4 November 2010, 01:42:54.657 UTC (1288834974657 ms). Sign bit, 41-bit timestamp, 5-bit datacenter, 5-bit worker and 12-bit sequence.',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    epoch: 1314220021721n,
    tsBits: 41,
    fields: [
      { name: 'Shard ID', bits: 13 },
      { name: 'Sequence', bits: 10 },
    ],
    note: 'Epoch 1314220021721 ms (24 August 2011), from Instagram’s 2012 sharding write-up: 41-bit timestamp, 13-bit shard ID and 10-bit sequence.',
  },
  {
    id: 'mastodon',
    label: 'Mastodon',
    epoch: 0n,
    tsBits: 48,
    fields: [{ name: 'Sequence (hashed)', bits: 16 }],
    note: 'Unix epoch. The top 48 bits are milliseconds since 1970; the low 16 bits mix a hash with a per-millisecond counter.',
  },
  {
    id: 'custom',
    label: 'Custom epoch',
    epoch: 1288834974657n,
    tsBits: 41,
    fields: [
      { name: 'Machine ID', bits: 10 },
      { name: 'Sequence', bits: 12 },
    ],
    note: 'Classic layout (41-bit timestamp, 10-bit machine ID, 12-bit sequence) with the epoch you enter. Most snowflake libraries use this split.',
  },
];

export const MAX_I64 = (1n << 63n) - 1n;

export function shiftOf(l: Layout): number {
  return l.fields.reduce((a, f) => a + f.bits, 0);
}

export interface Decoded {
  id: bigint;
  ms: bigint;
  sinceEpoch: bigint;
  fields: { name: string; bits: number; value: bigint }[];
}

export function decode(id: bigint, l: Layout, epoch: bigint): Decoded {
  const shift = BigInt(shiftOf(l));
  const sinceEpoch = id >> shift;
  let remaining = Number(shift);
  const fields = l.fields.map((f) => {
    remaining -= f.bits;
    return { name: f.name, bits: f.bits, value: (id >> BigInt(remaining)) & ((1n << BigInt(f.bits)) - 1n) };
  });
  return { id, ms: sinceEpoch + epoch, sinceEpoch, fields };
}

export function build(ms: bigint, l: Layout, epoch: bigint): { min: bigint; max: bigint } | string {
  const since = ms - epoch;
  if (since < 0n) return 'That moment is before this layout’s epoch, so no snowflake can represent it.';
  if (since >= 1n << BigInt(l.tsBits)) return `That moment is past the last date a ${l.tsBits}-bit timestamp can hold for this epoch.`;
  const shift = BigInt(shiftOf(l));
  return { min: since << shift, max: (since << shift) | ((1n << shift) - 1n) };
}

/** 64-bit binary split into its segments, most significant first. */
export function segments(d: Decoded, l: Layout): { name: string; bits: string; value: string }[] {
  const bin = d.id.toString(2).padStart(64, '0');
  const out: { name: string; bits: string; value: string }[] = [];
  const unused = 64 - l.tsBits - shiftOf(l);
  let pos = 0;
  if (unused > 0) {
    out.push({ name: unused === 1 ? 'Sign bit (unused)' : 'Unused high bits', bits: bin.slice(0, unused), value: BigInt('0b' + bin.slice(0, unused)).toString() });
    pos = unused;
  }
  out.push({ name: `Timestamp (ms since epoch)`, bits: bin.slice(pos, pos + l.tsBits), value: d.sinceEpoch.toString() });
  pos += l.tsBits;
  for (const f of d.fields) {
    out.push({ name: f.name, bits: bin.slice(pos, pos + f.bits), value: f.value.toString() });
    pos += f.bits;
  }
  return out;
}
