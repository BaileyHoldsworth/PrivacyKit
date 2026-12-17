---
name: ULID Generator
title: "ULID Generator: Bulk ULIDs, Decoder & NanoID | PrivacyKit"
description: ULID generator for up to 1,000 sortable IDs at once, with monotonic mode and a decoder that reads the timestamp back. Also makes NanoIDs from any alphabet.
category: crypto
keywords:
  - ulid generator
  - generate ulid
  - ulid decoder
  - ulid to timestamp
  - ulid to uuid
  - monotonic ulid
  - nanoid generator
  - nano id
  - sortable unique id
  - short unique id generator
icon: sort-ascending-2
related:
  - uuid-generator
  - key-generator
  - unix-timestamp-converter
  - random-number-generator
  - password-generator
  - hash-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What is a ULID?"
    a: >-
      A ULID (Universally Unique Lexicographically Sortable Identifier) is a
      128-bit ID written as 26 characters of Crockford Base32. The first 10
      characters hold a 48-bit timestamp in milliseconds and the last 16 hold
      80 random bits, so ULIDs sort by creation time as plain text. The
      format is defined in the [ULID specification](https://github.com/ulid/spec).
  - q: "Should I use a ULID or a UUID?"
    a: >-
      A ULID and a UUIDv7 solve the same problem: both are 128 bits with a
      millisecond timestamp first, so new rows land at the end of a database
      index. UUIDv7, standardised in
      [RFC 9562](https://www.rfc-editor.org/rfc/rfc9562) in 2024, fits native
      `uuid` columns. A ULID is shorter as text (26 characters against 36) and
      case-insensitive. Random UUIDv4 values do not sort at all.
  - q: "How do I get the timestamp from a ULID?"
    a: >-
      The timestamp of a ULID is its first 10 characters read as a Base32
      number, which gives milliseconds since 1 January 1970 UTC. For
      `01ARYZ6S41TSV4RRFFQ69G5FAV` that is 1469918176385, or
      2016-07-30T22:36:16.385Z. Paste any ULID into **Decode a ULID** to get
      the UTC time, your local time, the random part and the UUID form.
  - q: "What is a monotonic ULID?"
    a: >-
      A monotonic ULID generator handles IDs made in the same millisecond by
      adding 1 to the previous ID's random part instead of drawing new random
      bits, so every ID sorts after the one before it. The cost is that
      neighbouring IDs become guessable from each other. Turn **Monotonic**
      on for ordered bulk inserts and leave it off when IDs are visible to
      users.
  - q: "How long should a NanoID be?"
    a: >-
      A NanoID's safe length depends on how many IDs you will make. The
      default 21 characters from a 64-character alphabet carry 126 bits, and
      you would need about 1.3 quintillion IDs for a 1% chance of any repeat:
      149 billion years at 1,000 IDs an hour. Ten characters give 60 bits and
      reach that 1% chance after about 152 million IDs. The collision panel
      works this out for any alphabet and length.
  - q: "Can a ULID be used as a secret token?"
    a: >-
      A ULID makes a poor secret token: its first 10 characters reveal when it
      was created, it has only 80 random bits, and monotonic ULIDs can be
      guessed from their neighbours. Use a NanoID of 21 or more characters, or
      a key from a dedicated key generator, for password-reset links, API keys
      and invitation codes.
  - q: "Can I convert a ULID to a UUID?"
    a: >-
      A ULID converts to a UUID without loss because both are 128 bits; the
      decoder shows the same value in the 8-4-4-4-12 UUID layout. The result
      is not a valid version 4 or 7 UUID, because the version and variant
      positions hold timestamp and random bits, but databases that store
      `uuid` as 16 raw bytes accept it.
---

A ULID generator gives you IDs that are as unique as a random UUID but sort by the moment they were made, which keeps database indexes compact and log lines in order. This one makes up to 1,000 at once, reads the timestamp back out of any ULID you paste, and has a NanoID mode for short, URL-safe IDs from an alphabet you pick.

## How to use

1. Leave the tab on **ULID** and set **How many**. Ten appear when the page opens.
2. Tick **Monotonic** if the IDs must sort in the order they were created, even within one millisecond; without it, IDs from the same millisecond get independent random parts. Tick **Lowercase** if your system prefers it.
3. To backfill old records, set **Timestamp** to a date and time you choose; every ID then carries that moment.
4. Copy or download the list. The decoder underneath shows the first ID; paste any other ULID there to read it.
5. For NanoIDs, switch tabs, pick an alphabet and length, and check the collision panel against how many IDs you expect to create per hour.

## How it works

A ULID packs a 48-bit millisecond timestamp and 80 random bits into 128 bits and writes them in Crockford's Base32, an alphabet of digits and capitals that leaves out I, L, O and U so nobody misreads them.

Take 17 December 2026 at 09:30:00.000 UTC, which is 1,797,499,800,000 ms after the Unix epoch. Dividing by 32 repeatedly gives the remainders 0, 14, 18 and so on, which map to the characters `0`, `E`, `J`. Read in reverse, the ten characters are `01MA1NCJE0`. For the random half, the browser supplies 10 bytes such as `3f a0 1c 77 92 05 e8 4b d1 6c`; cut into 5-bit groups they become `7YG1RXWJ0QM4QMBC`. The full ULID is:

| Part | Characters | Bits | Example |
|---|---|---|---|
| Timestamp | 1 to 10 | 48 | `01MA1NCJE0` |
| Randomness | 11 to 26 | 80 | `7YG1RXWJ0QM4QMBC` |

Because the timestamp comes first and the alphabet is in ASCII order, sorting ULIDs as text sorts them by time.

NanoID has no timestamp; every character is random. The trick is avoiding bias. With the 36-character lowercase alphabet, each random byte is masked to its lowest 6 bits (0 to 63), and anything 36 or above is thrown away and redrawn. The byte `0xD7` masks to 23, the letter `n`; the byte `0x6E` masks to 46 and is discarded. Taking the remainder after dividing by 36 instead would make the first 28 characters twice as likely as the last 8, which is why the tool rejects and redraws.

## Use cases & limitations

| ID type | Text length | Random bits | Sorts by time |
|---|---|---|---|
| ULID | 26 | 80 | Yes |
| UUIDv7 | 36 | 74 | Yes |
| UUIDv4 | 36 | 122 | No |
| NanoID (default) | 21 | 126 | No |

ULIDs suit primary keys, event IDs and file names that should list in creation order. NanoIDs suit short links, public slugs and anything that appears in a URL. For standard random UUIDs, the [UUID generator](/tools/uuid-generator/) is the better fit, and the [Unix timestamp converter](/tools/unix-timestamp-converter/) helps when you need to work with the time inside a ULID.

Limits worth knowing: a ULID's timestamp is only as right as your device's clock, and monotonic ordering holds within one batch from this page, not across separate machines. The collision figures assume perfectly uniform randomness, which this page provides, but they cannot check your new IDs against ones already in your database.

## Privacy note

Every ID is generated in this tab from `crypto.getRandomValues`, through one audited helper, and nothing is sent anywhere or stored. Decoding a pasted ULID is pure arithmetic in the page.
