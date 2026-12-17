---
name: Caesar Cipher Decoder
title: Caesar Cipher Decoder & ROT13 with Brute Force | PrivacyKit
description: Caesar cipher decoder and encoder with one-click ROT13. Brute-forces all 25 shifts and ranks them by English letter frequency to find the key for you.
category: encoding
keywords:
  - caesar cipher decoder
  - caesar cipher
  - rot13
  - rot13 decoder
  - caesar shift
  - caesar cipher encoder
  - shift cipher
  - caesar cipher solver
  - decode caesar cipher without key
  - caesar cipher brute force
icon: rotate-clockwise
related:
  - morse-code-translator
  - nato-phonetic-alphabet
  - text-to-binary
  - hex-to-text
  - text-encryption
  - case-converter
  - hash-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do you decode a Caesar cipher without the key?"
    a: >-
      A Caesar cipher without a known key is decoded by trying every shift
      and keeping the one that reads as real language. There are only 25
      possible shifts, so this brute force always succeeds; the list under
      the tool decodes all of them and sorts them by how English each looks.
      Pasting `Hmrriv ex imklx`, for instance, puts shift 4, `Dinner at
      eight`, at the top.
  - q: "What is ROT13?"
    a: >-
      ROT13 is a Caesar cipher with a shift of 13, exactly half of the
      26-letter alphabet, so encoding and decoding are the same operation and
      applying it twice returns the original text. `Spoiler` becomes
      `Fcbvyre` and back again. Usenet groups used it to hide punchlines and
      spoilers, and geocaching sites still use it for cache hints.
  - q: "What shift did Julius Caesar use?"
    a: >-
      Julius Caesar used a shift of three, according to the Roman historian
      Suetonius: each letter was replaced by the one three places later, so A
      became D and the alphabet wrapped round at the end. Suetonius adds that
      Augustus used a shift of one. Three is why this tool opens on shift 3.
  - q: "How does the chi-squared test find the right shift?"
    a: >-
      The chi-squared test scores each candidate decryption by comparing its
      letter counts with the counts English text of the same length would
      have, adding up (observed minus expected) squared divided by expected
      across all 26 letters. A lower score means closer to English. For the
      38-letter sample message the correct shift scores about 32 and the
      runner-up about 128, a clear win.
  - q: "Why can the brute force pick the wrong shift for a short message?"
    a: >-
      Brute-force ranking can pick the wrong shift for a short message
      because a handful of letters is too few for English frequencies to
      show. `Rain by noon` shifted by 9 decodes correctly at about 24.8, but a
      wrong shift scores 26.2, nearly a tie. Below 20 letters the tool says
      so, and you should read the top few rows rather than trust the first.
  - q: "Is the Caesar cipher secure?"
    a: >-
      The Caesar cipher is not secure in any modern sense: it has only 25
      keys, and frequency analysis picks the right one automatically, as the
      list above shows in milliseconds. It suits puzzles, games and teaching.
      To protect a real message, use proper encryption such as the
      [AES-256-GCM text encryption tool](/tools/text-encryption/).
  - q: "Does a Caesar cipher change numbers and punctuation?"
    a: >-
      A Caesar cipher in its classic form changes only the letters A to Z,
      and this tool keeps each letter's case while leaving digits, spaces,
      punctuation, accented letters and emoji exactly as they were. Some
      variants also rotate digits (ROT5) or every printable ASCII character
      (ROT47); those are not applied here.
---

This Caesar cipher decoder moves every letter a fixed number of places along the alphabet in either direction, and when the shift is unknown it tries all 25 and ranks them by how closely each matches English.

## How to use

1. Paste the message into **Text or ciphertext**.
2. Choose **Decode** (letters move back) or **Encode** (letters move forward) and drag **Shift** anywhere from 1 to 25. The two rows of letters under the controls show where each letter goes.
3. Press **ROT13** to jump straight to a shift of 13.
4. If the shift is unknown, read the **Brute force** list. Every shift is decoded, scored and sorted, with the best guess highlighted; **Use** on any row loads that shift into the decoded box.
5. **Copy** the result, or **Swap** it into the input to reverse the operation.

## How it works

A Caesar cipher replaces each letter with the one a fixed number of places further along the alphabet, wrapping from Z back to A. Number the letters A = 0 to Z = 25 and encoding with shift k is (x + k) mod 26, while decoding is (x − k) mod 26. Upper and lower case are handled separately so capitals stay capitals; anything outside A to Z passes through.

Cracking it without the key relies on letter frequency. In English, E makes up about 12.7% of letters, T 9.1% and A 8.2%, while Q, J and Z each sit well under 0.2% (figures from Robert Lewand's widely used table). For each of the 25 shifts the tool counts the letters of the decoded text, works out how many of each English would produce at that length, and adds up (observed − expected)² ÷ expected for all 26 letters. That sum is the chi-squared statistic, and the lowest one wins. Counting happens once: decoding by k only relabels the counts, so all 25 scores cost about the same as one.

Take `Hmrriv ex imklx`, 13 letters. Shift 4 gives `Dinner at eight`. E appears twice where English predicts 13 × 0.127 = 1.65, adding (2 − 1.65)² ÷ 1.65 = 0.07. G appears once against an expected 0.26, adding 2.08. Every absent letter adds its full expected count, and the total is 10.9. Shift 19 gives `Otyypc le ptrse`, where P and Y each turn up twice against an expected 0.25; those two letters alone add 12.2 and 11.8.

| Shift | Decoded | χ² |
|---|---|---|
| 4 | Dinner at eight | 10.9 |
| 19 | Otyypc le ptrse | 32.6 |
| 23 | Kpuuly ha lpnoa | 42.8 |
| 6 | Bgllcp yr cgefr | 43.2 |

## Use cases & limitations

Puzzle hunts, escape rooms and beginner capture-the-flag challenges lean on Caesar shifts constantly, and geocachers decode ROT13 hints in the field. Teachers use the brute-force list to show in one screen why a cipher with 25 keys protects nothing. When a puzzle stacks encodings, the [Morse code translator](/tools/morse-code-translator/) and [text to binary converter](/tools/text-to-binary/) handle the other layers.

The scoring assumes English. A French or German message usually still ranks first once it is a sentence or two long, but short non-English text can lose to a wrong shift. Only the 26 basic Latin letters move, so a cipher that also shifts accented letters or digits will not decode cleanly. And a list of 25 rows that are all gibberish means the text is not a Caesar shift at all; Vigenère and general substitution ciphers need different tools.
