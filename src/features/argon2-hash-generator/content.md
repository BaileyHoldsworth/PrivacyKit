---
name: Argon2 Hash Generator
title: "Argon2 Hash Generator: Argon2id Hash & Verify | PrivacyKit"
description: Argon2 hash generator for Argon2id, Argon2i and Argon2d with OWASP presets, random or custom salt and a verify mode. Hashing runs in your browser.
category: crypto
keywords:
  - argon2 hash generator
  - argon2id generator
  - argon2 online
  - argon2 verify
  - argon2 password hash
  - argon2id parameters
  - phc string
  - password hashing argon2
  - argon2i
icon: lock-cog
related:
  - bcrypt-generator
  - hash-generator
  - hmac-generator
  - password-generator
  - password-strength-checker
  - key-generator
  - hash-identifier
  - htpasswd-generator
privacy: local
affiliateGroup: passwords
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: "What are the recommended Argon2id parameters?"
    a: >-
      The recommended Argon2id parameters in the
      [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
      are 19 MiB of memory (m=19456), 2 iterations and 1 lane. OWASP treats
      46 MiB with 1 iteration, 12 MiB with 3, 9 MiB with 4 and 7 MiB with 5 as
      equally strong, so you can trade memory for passes. RFC 9106 asks for
      more where the server can afford it: 2 GiB, 1 pass and 4 lanes, or
      64 MiB, 3 passes and 4 lanes.
  - q: "What is the difference between Argon2id, Argon2i and Argon2d?"
    a: >-
      The three Argon2 variants differ in how they choose which memory block
      to read next. Argon2d picks blocks based on the password, which resists
      GPU cracking but can leak timing information. Argon2i picks blocks
      independently of the password, which is side-channel safe but weaker
      against trade-off attacks. Argon2id runs the first half of the first
      pass like Argon2i and the rest like Argon2d, and it is the variant to
      use for passwords.
  - q: "How do I verify a password against an Argon2 hash?"
    a: >-
      Verifying a password against an Argon2 hash means re-running Argon2 with
      the variant, memory, iterations, lanes and salt stored in the encoded
      string, then comparing the result with the stored hash. The **Verify**
      tab does exactly that. In code, the same check is `argon2.verify(hash,
      password)` in Node's argon2 package, `PasswordHasher().verify()` in
      Python's argon2-cffi and `password_verify()` in PHP.
  - q: "Why does the same password give a different Argon2 hash each time?"
    a: >-
      The same password gives a different Argon2 hash each time because every
      hash gets a fresh random 16-byte salt, and the salt is mixed into the
      very first block. The salt is stored in plain sight in the encoded
      string, so verification still works. Choose **My own salt** to get a
      repeatable result for test fixtures.
  - q: "Is Argon2 better than bcrypt?"
    a: >-
      Argon2id is the stronger choice for new systems because it is
      memory-hard: each guess at the OWASP setting needs 19 MiB of RAM, while
      bcrypt needs about 4 KiB, which lets a GPU run far more bcrypt guesses
      in parallel. Argon2 also has no 72-byte password limit. bcrypt is still
      acceptable for existing systems, and OWASP lists it after Argon2id and
      scrypt.
  - q: "What does m=19456,t=2,p=1 mean in an Argon2 hash?"
    a: >-
      In an Argon2 hash, `m=19456` is the memory cost in KiB (19,456 KiB is
      19 MiB), `t=2` is the number of passes over that memory, and `p=1` is
      the number of lanes that can be computed in parallel. The `v=19` before
      them marks Argon2 version 1.3, and the two Base64 fields after them are
      the salt and the hash.
  - q: "Why is Argon2 slower in the browser than on my server?"
    a: >-
      Argon2 is slower in the browser because this page runs it as
      single-threaded WebAssembly, so 4 lanes take four times as long as one,
      while a native library on a server fills lanes on separate cores and
      uses vector instructions. Treat the timings here as an upper bound and
      benchmark the final parameters on the machine that will do the hashing.
---

This Argon2 hash generator turns a password into the encoded `$argon2id$…` string that password libraries store, using the same memory, iteration and lane settings your server would. It can also check a password against an existing hash, so you can confirm a stored value or a test fixture without writing code.

## How to use

1. Type the password. With light settings the hash recomputes as you type; heavier ones wait for **Hash password**.
2. Pick a **Preset**. The default is OWASP's 19 MiB, 2-iteration setting for Argon2id. Editing memory, iterations or parallelism switches the menu to Custom.
3. Leave the salt on **Random 16 bytes** for real use, or choose **My own salt** and enter text, hex or Base64 to reproduce a known hash.
4. Copy the encoded string for your database, or the raw hex if a library wants bytes. The list underneath explains each part of the string.
5. To check a hash, open **Verify**, paste the password and the encoded string, and press **Verify**.

## How it works

Argon2 hashes a password by filling a large block of memory with 1 KiB blocks derived from the password and salt, mixing that memory for several passes, then compressing the final blocks into a short tag. It is specified in [RFC 9106](https://www.rfc-editor.org/rfc/rfc9106) and won the Password Hashing Competition in 2015. The memory is the point: an attacker must spend that much RAM on every guess, which caps how many guesses a GPU can run at once.

A worked example. Hash the password `kookaburra-Fern-1203` with Argon2id, m=19456, t=2, p=1, a 32-byte output and the salt `a3f19c04d2e8b7561f0a9c3e7d2b4815` (hex). Argon2 first condenses every input, including the parameters, into a 64-byte seed with BLAKE2b. From that seed it writes the first two blocks of the lane, then fills the remaining 19,454 blocks, each computed from the previous block and one earlier block chosen by the algorithm. The second pass recomputes all 19,456 blocks and XORs each new value into the old one. The last block, run through BLAKE2b once more, becomes this hash:

```
$argon2id$v=19$m=19456,t=2,p=1$o/GcBNLot1YfCpw+fStIFQ$asAK1ZktzxZt3TFq+2p08N8Enr5WSdSi7Gip6gyfa/M
```

The Base64 field `o/GcBNLot1YfCpw+fStIFQ` is the salt and `asAK1Zkt…` is the 32-byte tag, whose hex form starts `6ac00ad5992dcf16`. Enter the same password and hex salt under **My own salt** and you get this exact string.

| Preset | Memory | Iterations | Lanes | Source |
|---|---|---|---|---|
| Default | 19 MiB (m=19456) | 2 | 1 | OWASP |
| Memory-heavy | 46 MiB (m=47104) | 1 | 1 | OWASP |
| Balanced | 12 MiB (m=12288) | 3 | 1 | OWASP |
| Low memory | 9 MiB (m=9216) | 4 | 1 | OWASP |
| Minimum memory | 7 MiB (m=7168) | 5 | 1 | OWASP |
| Server class | 64 MiB (m=65536) | 3 | 4 | RFC 9106 |

## Use cases & limitations

Developers use this to seed a test database with known hashes, check that a hash pulled from production matches the password a user says they set, and get a feel for how memory and passes change the cost before settling on parameters. If you are choosing between algorithms, the [bcrypt generator](/tools/bcrypt-generator/) shows the older design side by side, and the [password generator](/tools/password-generator/) gives you something worth hashing.

What it can't do: the hashing runs on one thread, so extra lanes cost time here rather than saving it. Associated data (the `data=` field some libraries allow) is not supported, and neither are hashes from Argon2 version 1.0, which lack `v=19`. Memory is capped at 1 GiB, so RFC 9106's first recommendation of 2 GiB can't be reproduced here, and phones may refuse far less than that. And a hash made in a browser is for testing and checking; in production the server must hash the password it receives.

## Privacy note

The password, salt and secret stay in this tab. Hashing happens in a Web Worker running hash-wasm's WebAssembly build, which this site serves itself, and no request carries your input anywhere. Nothing is saved, so reloading the page clears it all.
