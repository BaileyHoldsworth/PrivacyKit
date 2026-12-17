---
title: UUID v4 vs v7 vs ULID
description: RFC 9562 bit layouts for UUID v4 and v7 beside ULID, with measured B-tree write costs, real collision odds and the creation time a v7 or ULID gives away.
tools:
  - uuid-generator
  - unix-timestamp-converter
  - key-generator
relatedGuides:
  - csprng-vs-math-random
  - password-entropy
updated: 2026-12-17
---

Use UUIDv7 for database primary keys and anything you want sorted by creation time; use UUIDv4 when the identifier must not reveal when it was made, especially if outsiders will see it. ULID is the same idea as v7 in a different wrapper (a 48-bit millisecond timestamp plus 80 random bits, written as 26 Base32 characters), but it is not a standard UUID. Generated from a proper random source, none of the three will collide in any realistic system.

## Three ways to fill 128 bits

RFC 9562, published in May 2024, replaced RFC 4122 and added versions 6, 7 and 8. Every UUID is 128 bits with a 4-bit version field and a 2-bit variant field in fixed places; the versions differ in what fills the other 122 bits. Here is version 4, straight from the RFC:

```
 0                   1                   2                   3
 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                           random_a                            |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|          random_a             |  ver  |       random_b        |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|var|                       random_c                            |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                           random_c                            |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
```

That is 122 random bits with nothing else in them. Version 7 moves a Unix timestamp in milliseconds into the top 48 bits:

```
 0                   1                   2                   3
 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                           unix_ts_ms                          |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|          unix_ts_ms           |  ver  |       rand_a          |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|var|                        rand_b                             |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
|                            rand_b                             |
+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+-+
```

The remaining 74 bits are random, although the RFC lets an implementation spend some of them on a sub-millisecond fraction or a counter so that IDs from one generator always increase. PostgreSQL 18's built-in `uuidv7()` does the former.

ULID comes from a community specification rather than the IETF. It has no version or variant bits at all:

```
| 48-bit Unix time in ms | 80 bits of randomness |
```

Its text form is 26 characters of Crockford's Base32, which drops I, L, O and U to avoid misreading, so it is shorter than the 36-character UUID form and sorts correctly as plain text.

## One instant, written both ways

Take 09:30:00.250 UTC on 17 December 2026. In Unix milliseconds that is 1,797,499,800,250, or `01a283564aba` as 48-bit hex. Add ten random bytes, `c41e9a07f35b2d6e8814`, and encode:

```
UUIDv7: 01a28356-4aba-741e-9a07-f35b2d6e8814
ULID:   01MA1NCJNTRGF9M1ZKBCPPX20M
```

In the UUID, the 13th hex digit has been overwritten with `7`, the version, replacing the random `c`; the variant needs the top two bits of byte 8 to be `10`, and `9a` already had them, so it survived. The ULID keeps all 80 random bits; its first ten characters, `01MA1NCJNT`, are the timestamp.

The ULID's 16 bytes written as hex are `01a28356-4aba-c41e-9a07-f35b2d6e8814`. A PostgreSQL `uuid` column will store that without complaint, since it accepts any 128 bits, but the version digit reads `c`, and Python's `uuid` module reports it as version 12. A ULID in a UUID column works; it just isn't a UUID.

Reading the time back out of either takes one line:

```
$ python3 -c "import datetime; print(datetime.datetime.fromtimestamp(int('01a283564aba', 16) / 1000, datetime.timezone.utc))"
2026-12-17 09:30:00.250000+00:00
```

## Why a B-tree prefers v7

Most database indexes are B-trees: keys kept in sorted order across fixed-size pages. A v7 or ULID key is always larger than the one before it, so new rows land on the last page or two. A v4 key lands on a random page anywhere in the index, so a batch of inserts touches pages all over it, each of which has to be read into memory, modified and written back.

To put numbers on it, a SQLite 3.54 table keyed by a 16-byte BLOB was filled with 1,000,000 rows of each kind (4 KB pages, roughly 145 to 150 rows per leaf page). Then one more transaction of 10,000 rows was committed in write-ahead-log mode, and the WAL file showed how many pages that single commit wrote:

| Key | Leaf pages before | Pages written by one 10,000-row commit | Bytes written |
|---|---|---|---|
| UUIDv4 | 6,720 | 5,539 | 22.8 MB |
| UUIDv7 | 6,935 | 75 | 0.31 MB |

The v4 figure is close to what probability predicts. Ten thousand random keys spread over 6,720 leaves hit about 6,720 × (1 − e^(−10,000/6,720)) ≈ 5,200 distinct pages, plus page splits and their parents. The v7 keys fill about 70 consecutive leaves at the end. That is a 74-fold difference in write volume for the same rows. The finished files were similar in size (27.7 MB against 28.6 MB), so in SQLite the cost is write amplification and cache pressure rather than wasted space. RFC 9562 puts the real-world gap at "one order of magnitude or more", and the penalty is heaviest when the index is too large to stay cached in memory.

## Collision odds, with numbers

For random IDs the birthday approximation applies: with n IDs drawn from N possible values, the chance of any duplicate is about n²/2N.

- **v4**, N = 2¹²² ≈ 5.3 × 10³⁶. A billion IDs: 9.4 × 10⁻²⁰. A quadrillion (10¹⁵, a million a second for 32 years): 9.4 × 10⁻⁸. Even odds arrive only at about 2.7 × 10¹⁸ IDs.
- **v7**, 74 random bits, and two IDs can only collide if they share a millisecond. At 1,000 IDs per millisecond (a million a second) for a full year, the chance of any duplicate is about 8.3 × 10⁻⁷. At 10 per millisecond it is 7.5 × 10⁻¹¹.
- **ULID**, 80 random bits, same rule: 1.3 × 10⁻⁸ for that million-a-second year.

Real duplicates come from broken randomness, not arithmetic: a non-cryptographic generator, or two processes that inherited the same generator state through a fork or a VM snapshot. RFC 9562 section 6.9 asks for a CSPRNG and reseeding after a fork for exactly this reason. The monotonic modes (RFC counters, ULID's increment-by-one within a millisecond) remove duplicates within one generator, at the price of making later IDs from the same generator partly predictable from earlier ones.

## What the timestamp gives away

Anyone who sees a v7 UUID or a ULID can read off when it was created, to the millisecond. A user ID in a profile URL dates the account; an order ID on a receipt dates the order; a run of IDs shows activity patterns. RFC 9562 calls this "a very small attack surface" but is blunt about the conclusion: "If UUIDs are required for use with any security operation within an application context in any shape or form, then UUIDv4 SHOULD be utilized." It also says UUIDs "MUST NOT be used as security capabilities", meaning identifiers whose mere possession grants access.

## Which one to pick

- **Primary keys inside your own database:** v7. It sorts, it indexes cheaply, it is a standard UUID, and PostgreSQL 18 and most language libraries generate it natively.
- **Identifiers outsiders see, where creation time is sensitive:** v4. A common pattern is a v7 primary key internally and a separate v4 public ID.
- **Secrets such as reset links or API keys:** neither. Draw a dedicated random token, for example from the [key generator](/tools/key-generator/), and treat it as a credential.
- **ULID:** a sound choice where it already exists, or where a short, case-insensitive, sortable string matters more than a native UUID type. For new systems v7 gives the same ordering with a standard behind it.

The [UUID generator](/tools/uuid-generator/) makes v4 and v7 values in the browser. To see what one of its v7 values reveals, convert the first 12 hex digits to decimal and paste the result into the [Unix timestamp converter](/tools/unix-timestamp-converter/), which recognises a 13-digit number as milliseconds.

## Sources

- [RFC 9562: Universally Unique IDentifiers (UUIDs)](https://www.rfc-editor.org/rfc/rfc9562), sections 5.4, 5.7, 6.2, 6.9, 6.11 and 8
- [ULID specification](https://github.com/ulid/spec)
- [PostgreSQL 18 documentation: UUID functions](https://www.postgresql.org/docs/18/functions-uuid.html)
- [SQLite: Write-Ahead Logging](https://www.sqlite.org/wal.html)
