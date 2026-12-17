---
name: Hash Identifier
title: "Hash Identifier: What Type of Hash Is This? | PrivacyKit"
description: Hash identifier that names the likely algorithm behind a hash (MD5, SHA-256, NTLM, bcrypt, Argon2, sha512crypt and more), ranked with reasons and hashcat modes.
category: crypto
keywords:
  - hash identifier
  - what type of hash is this
  - hash type identifier
  - identify hash type
  - hash analyzer
  - detect hash algorithm
  - hashcat mode lookup
  - which hash algorithm
  - hash format checker
icon: file-search
related:
  - hash-generator
  - bcrypt-generator
  - argon2-hash-generator
  - hmac-generator
  - jwt-decoder
  - password-leak-checker
  - htpasswd-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: "How can I tell what type of hash I have?"
    a: >-
      You can tell a hash's type from three clues: its prefix, its length and
      the characters it uses. A prefix such as `$2b$` (bcrypt), `$6$`
      (sha512crypt) or `$argon2id$` names the algorithm outright. Without
      one, length narrows it down: 32 hex characters is a 128-bit digest such
      as MD5, 40 is SHA-1 and 64 is SHA-256. Paste the hash above and the
      tool applies all of these rules and explains which one matched.
  - q: "Can a hash identifier tell MD5 and NTLM apart?"
    a: >-
      No hash identifier can tell MD5 from NTLM by looking, because both are
      32 hexadecimal characters with no marker. The only reliable test is to
      recompute both from a known plaintext. Type a password you know into
      **Known plaintext** and the tool runs MD5, NTLM, MD4 and the other
      candidates, then marks the one that matches.
  - q: "What hash starts with $2y$, $2a$ or $2b$?"
    a: >-
      A hash starting with `$2y$`, `$2a$` or `$2b$` is bcrypt. The two digits
      after the prefix are the cost, so `$2y$12$` means 2^12 = 4,096 rounds,
      and the remaining 53 characters are a 22-character salt and a
      31-character hash, 60 characters in all. `$2y$` comes from PHP, `$2b$`
      from OpenBSD and most current libraries.
  - q: "What kind of hash starts with $6$ or $y$?"
    a: >-
      A hash starting with `$6$` is SHA-512 crypt, and one starting with `$y$`
      is yescrypt; both are Linux /etc/shadow formats. `$y$` is the newer
      default on Debian, Ubuntu and Fedora, while `$6$` is still common on
      older and enterprise systems. `$5$` is the SHA-256 version and `$1$` is
      the old MD5 crypt.
  - q: "Which hashcat mode do I use for my hash?"
    a: >-
      The hashcat mode depends on the algorithm, and the tool prints it next
      to each candidate as `hashcat -m`. Common ones: MD5 is 0, SHA-1 is 100,
      SHA-256 is 1400, NTLM is 1000, bcrypt is 3200, sha512crypt is 1800,
      md5crypt is 500 and Django PBKDF2-SHA256 is 10000. For a bare hex
      digest, confirm the algorithm first, or you will run the wrong mode.
  - q: "Can I decrypt a hash once I know what type it is?"
    a: >-
      Knowing a hash's type does not let you decrypt it, because hashes are
      one-way. It only tells you how to test guesses: hash each candidate
      password the same way and compare. That is quick for MD5 and SHA-1,
      which is why they are unsafe for passwords, and slow by design for
      bcrypt, scrypt and Argon2.
---

A hash identifier answers a narrow question, which algorithm made this string, using the only evidence a hash carries: its prefix, its length and the characters it uses. Paste one hash or a few hundred, and each line gets a ranked list of candidates with the reason each one fits and the hashcat mode to use.

## How to use

1. Paste hashes into the box, one per line. Whole lines from `/etc/shadow`, `.htpasswd` or a pwdump file are fine; the tool finds the hash inside.
2. Read the candidates under each line. **Certain** means the hash names its own format; **Likely** and **Possible** mean only the length and characters fit.
3. If you know the password behind a hash, type it into **Known plaintext**. Every candidate that can be recomputed here is tested, and a match moves to the top.
4. Use the hashcat mode shown beside a confirmed candidate, or the explanation, to pick the right library or migration path.

## How it works

The identifier checks each line against a list of self-describing formats first, and only then falls back to matching bare hex or Base64 digests by their length. Take the sample line `$2b$10$caGoVh5/BZKYroOCFWiJWun2v48LmafHW8FR/LlPEJdorM5nshRRe`. It begins with `$2b$`, the bcrypt tag, and `10` is the cost, so the hash ran 2^10 = 1,024 rounds. After that comes a 22-character salt, `caGoVh5/BZKYroOCFWiJWu`, then 31 characters of hash. That is certain, because nothing else uses that layout.

Now take `867cd780e4d7c128f50fcc1101fb8131`. It is 32 characters, all hexadecimal, so it holds 16 bytes. MD5, NTLM, MD4 and LM all produce exactly 16 bytes, and nothing in the string says which one made it. The tool ranks MD5 first because it is the most common, but enter the known plaintext `marlin-Ochre-907` and only MD5 reproduces those bytes. The very next sample, `B410E2E4FAC7B894EBBEFD863D531CF6`, has the same shape and turns out to be NTLM.

| Starts with or looks like | Algorithm | hashcat mode |
|---|---|---|
| `$2a$`, `$2b$`, `$2y$` + 53 characters | bcrypt | 3200 |
| `$argon2id$v=19$m=…` | Argon2 | none listed |
| `$6$` / `$5$` / `$1$` | sha512crypt / sha256crypt / md5crypt | 1800 / 7400 / 500 |
| `$y$` | yescrypt | none listed |
| `$apr1$` | Apache MD5 (.htpasswd) | 1600 |
| `$P$` or `$H$` | phpass (WordPress, phpBB) | 400 |
| `pbkdf2_sha256$` | Django PBKDF2 | 10000 |
| `*` + 40 hex | MySQL 4.1+ | 300 |
| 32 hex | MD5, NTLM, MD4 | 0, 1000, 900 |
| 40 hex | SHA-1, RIPEMD-160 | 100, 6000 |
| 64 hex | SHA-256, SHA3-256, Keccak-256 | 1400, 17400, 17800 |
| 128 hex | SHA-512, SHA3-512, BLAKE2b | 1700, 17600 |

The confirmation step recomputes each candidate in your browser: MD5, SHA and Keccak digests through hash-wasm, NTLM as MD4 over the UTF-16LE password, PBKDF2 formats through the Web Crypto API, and bcrypt through bcryptjs.

## Use cases & limitations

Security testers use this to sort a dump before choosing a cracking mode, developers to work out what an inherited user table contains before migrating it to a modern hash, and CTF players to stop guessing. If the answer turns out to be a weak fast hash, the [bcrypt generator](/tools/bcrypt-generator/) and the [Argon2 hash generator](/tools/argon2-hash-generator/) show what a replacement looks like.

The limits are real. A bare digest can never be identified with certainty from its shape. Home-made schemes such as MD5 of an MD5, or SHA-1 with a salt glued on, look exactly like the plain algorithm. Some formats are recognised but not recomputed here: sha512crypt, yescrypt, scrypt and Argon2 need their own implementations, so the known-plaintext test skips them. And this is an identifier, not a cracker; it never tries guesses on its own.

## Privacy note

Hashes and any plaintext you type stay in this tab. Identification is pattern matching in the page, the confirmation libraries are served from this site, and nothing is uploaded or stored.
