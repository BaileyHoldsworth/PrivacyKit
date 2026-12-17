---
name: Random String Generator
title: "Random String Generator: Hex, Alphanumeric & Custom | PrivacyKit"
description: "A random string generator for alphanumeric, hex, Base32 or custom characters: up to 10,000 strings of 1 to 1,024 characters from your browser's secure RNG."
category: passwords
keywords:
  - random string generator
  - random alphanumeric string
  - random hex string generator
  - random character generator
  - generate random string
  - random letters and numbers
  - unique random strings
  - random token generator
  - random code generator
  - bulk random strings
icon: dice
related:
  - password-generator
  - uuid-generator
  - key-generator
  - random-number-generator
  - pin-generator
  - hash-generator
  - security-question-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: "How long should a random string be for an API key or token?"
    a: >-
      A random token should carry at least 128 bits of entropy, which takes
      32 hex characters, 26 Base32 characters or 22 letters and digits (131
      bits). Shorter tokens can be guessed in bulk when an attacker can test
      them offline. The Entropy per string figure above updates as you change
      the length and character set, so you can see when you cross 128.
  - q: "Are these random strings safe to use as passwords or secrets?"
    a: >-
      These random strings are safe for secrets, because every character
      comes from `crypto.getRandomValues()`, the browser's cryptographically
      secure generator, and never from `Math.random()`. They are made inside
      this tab and are not sent anywhere or stored. For a login password, the
      dedicated [password generator](/tools/password-generator/) adds a
      strength estimate; for a cryptographic key, use raw bytes from a key
      generator rather than text.
  - q: "How likely is a duplicate if Unique only is off?"
    a: >-
      The chance of a duplicate follows the birthday problem: for n strings
      drawn from N possibilities it is about 1 − e^(−n²/2N). Ten thousand
      strings of 8 hex characters (4.29 billion possibilities) collide about
      1.2% of the time, which surprises most people. The Chance of any repeat
      figure shows this for your settings, and Unique only removes the risk
      by redrawing any string already produced.
  - q: "When is Unique only impossible?"
    a: >-
      Unique only is impossible when you ask for more strings than can exist.
      A pool of N characters makes N^L different strings of length L, so two
      digits allow just 100 and three lowercase letters 17,576. The tool
      checks this before generating and explains the shortfall instead of
      returning fewer strings than you asked for.
  - q: "Why exclude lookalike characters?"
    a: >-
      Excluding lookalikes stops people confusing O with 0, I with l or 1, and
      | with any of them when a code is read aloud, printed on a voucher or
      typed from a screenshot. It costs a little strength: letters and digits
      drop from 62 to 57 characters, or 5.83 bits per character instead of
      5.95, so add one character to a 22-character token to keep it above
      128 bits.
  - q: "What is the difference between a random string and a UUID?"
    a: >-
      A random string has whatever length and alphabet you choose, while a
      version 4 UUID is a fixed 36-character format with 122 random bits,
      defined in [RFC 9562](https://www.rfc-editor.org/rfc/rfc9562). Use a
      UUID when a database or API expects one; use a random string for
      shorter codes, tokens in a given alphabet, or anything that must fit a
      length limit. The [UUID generator](/tools/uuid-generator/) makes the
      standard format.
  - q: "How do I generate a random string in code?"
    a: >-
      Generating a random string in code is a one-liner with a secure source:
      in Python, `secrets.token_hex(16)` gives 32 hex characters and
      `secrets.token_urlsafe(16)` about 22 URL-safe ones; in Node.js,
      `crypto.randomBytes(16).toString('hex')` does the same. Avoid
      `random.choice` in Python and `Math.random()` in JavaScript, which are
      predictable.
---

This random string generator builds strings from any set of characters you pick, in bulk, with the same secure randomness browsers use for encryption keys.

## How to use

1. Choose a **Preset**, such as letters and digits, lowercase hex or the Base32 alphabet, or tick the **Characters to use** yourself. Anything typed in **Custom characters** is added, with duplicates ignored.
2. Tick **Exclude lookalikes** if people will read or type the strings.
3. Set the **Length** (up to 1,024) and **How many** (up to 10,000). Tick **Unique only** if no two may match.
4. Press **Generate strings**. Changing any option generates a fresh batch.
5. Pick a **Separator**, then **Copy** or **Download .txt**. The stats show the pool size, the entropy of each string, how many strings are possible and the chance of a repeat.

## How it works

The generator picks every character independently and uniformly from your pool, using bytes from the browser's `crypto.getRandomValues()`. Turning a random byte (0 to 255) into a pool position by taking the remainder would be biased whenever 256 is not a multiple of the pool size, so bytes at or above the largest multiple are discarded first. For the 62 letters and digits that limit is 248: bytes 248 to 255 are thrown away (3.1% of draws), and the rest map evenly, each position receiving exactly 4 byte values. Pools larger than 256 characters use pairs of bytes the same way.

Worked example with the letters-and-digits pool, ordered A to Z (positions 0 to 25), a to z (26 to 51) and 0 to 9 (52 to 61). The bytes 0x4D, 0xF9, 0x2A and 0xC8 are 77, 249, 42 and 200. 77 mod 62 = 15, the letter P; 249 is rejected; 42 is the letter q; 200 mod 62 = 14, the letter O. Three characters, "PqO", from four bytes.

Strength is length × log₂(pool size). Sixteen characters from 62 give 16 × 5.954 = 95.3 bits, or about 4.8 × 10²⁸ possible strings.

| Alphabet | Pool | Bits per character | Length for 128 bits |
|---|---|---|---|
| Digits | 10 | 3.32 | 39 |
| Hex | 16 | 4.00 | 32 |
| Base32 ([RFC 4648](https://www.rfc-editor.org/rfc/rfc4648)) | 32 | 5.00 | 26 |
| Lowercase and digits | 36 | 5.17 | 25 |
| Letters and digits | 62 | 5.95 | 22 |
| URL-safe Base64 alphabet | 64 | 6.00 | 22 |
| Printable ASCII | 94 | 6.55 | 20 |

## Use cases & limitations

Developers fill test databases, seed fixtures and mock API keys; shops make voucher and invite codes; and admins need a batch of one-off identifiers for spreadsheets, file names or tracking codes. Hex suits anything that ends up in a URL or log, Base32 survives being read over the phone, and the 94-character set packs the most strength into the fewest characters.

The tool does not force at least one character from each set, so a short string may contain no digit; some password rules demand one, and the [password generator](/tools/password-generator/) handles those. Custom characters are counted per Unicode code point, so an emoji made of several code points, such as a flag, splits apart. The text box shows up to a million characters at a time; larger batches are complete in Copy and the download.

## Privacy note

Every string is generated in this tab and exists only on the page until you copy or download it. Nothing is sent to a server, saved in storage or reused between batches.
