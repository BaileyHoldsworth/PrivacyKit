---
name: Hex to Text Converter
title: "Hex to Text Converter: Hex to ASCII & Text to Hex | PrivacyKit"
description: Hex to text converter that decodes hex to ASCII or UTF-8 and encodes text to hex. Accepts 0x, \x, spaces and colons, and flags bad bytes by offset.
category: encoding
keywords:
  - hex to text
  - hex to ascii
  - text to hex
  - hex decoder
  - hex to string
  - ascii to hex
  - hexadecimal to text
  - string to hex
  - hex to utf-8
  - hex converter
  - hex dump
icon: hexagon-letter-h
related:
  - text-to-binary
  - number-base-converter
  - base64-encoder-decoder
  - url-encoder-decoder
  - html-entities
  - hash-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I convert hex to text?"
    a: >-
      Hex converts to text by reading each pair of hex digits as one byte and
      decoding the bytes with a character encoding, almost always UTF-8
      today. Paste `54 61 63 6f` into the **Hex** box and the **Text** box
      shows `Taco`: 0x54 is T, 0x61 is a, 0x63 is c and 0x6f is o. Prefixes,
      commas, colons and line breaks between the bytes are all accepted.
  - q: "What is the difference between hex to ASCII and hex to UTF-8?"
    a: >-
      Hex to ASCII and hex to UTF-8 give identical results for bytes 00 to
      7f, because UTF-8 was designed so that every ASCII file is already
      valid UTF-8. They only differ above 7f: ASCII defines nothing there,
      while UTF-8 uses sequences of two to four bytes, so `c3 a9` is é. The
      stats row counts non-ASCII bytes, so a 0 there means the hex was plain
      ASCII.
  - q: "How do I convert text to hex?"
    a: >-
      Text converts to hex by encoding it as UTF-8 bytes and writing each
      byte as two hexadecimal digits, so `Hi!` becomes `48 69 21`. Type into
      the **Text** box and the hex follows as you type. **Hex format**
      switches between spaced, unbroken, colon-separated, `0x48, 0x69` for a
      C array and `\x48\x69` for a string literal.
  - q: "What does 0x mean in front of a hex number?"
    a: >-
      The `0x` prefix marks a number as hexadecimal in C, JavaScript, Python
      and most other languages, so `0x41` means 65 rather than forty-one.
      Inside a string literal the same byte is usually written `\x41`. The
      converter strips either form when decoding and can produce both when
      encoding.
  - q: "Why does my hex decode to strange symbols or �?"
    a: >-
      Hex decodes to � or odd symbols when the bytes are not valid UTF-8
      text. The usual causes are text saved in Latin-1 or Windows-1252
      (where é is the single byte e9), UTF-16 (where every English letter is
      followed by 00), or data that was never text at all, such as part of
      an image. The warning names the offset of the first bad byte so you
      can find it in the hex dump.
  - q: "Why must hex have an even number of digits?"
    a: >-
      Hex needs an even number of digits because each byte is exactly two
      hex digits, from 00 to ff. An odd count means a digit was dropped or
      doubled somewhere, and guessing where would quietly corrupt the data,
      so the converter names the group and character position instead. A
      lone single digit, as in `0x7`, is the one exception and reads as 07.
  - q: "How many bytes is a hex string?"
    a: >-
      A hex string holds half as many bytes as it has hex digits, because
      each digit carries 4 bits. A 64-digit SHA-256 hash from the
      [hash generator](/tools/hash-generator/) is therefore 32 bytes, and a
      32-digit MD5 hash is 16. Separators and prefixes don't count; the
      **Bytes** stat shows the true figure.
---

This hex to text converter decodes hexadecimal bytes into readable characters, ASCII or full UTF-8, and encodes any text back into hex, keeping both boxes in step as you type.

## How to use

1. Paste hex into the **Hex** box. Spaced (`48 65 78`), unbroken (`486578`), colon-separated, `0x48, 0x65` and `\x48\x65` all decode, and the result appears in the **Text** box above.
2. Or type into **Text** to see the bytes it produces.
3. Pick a **Hex format** for the output and tick **Uppercase A to F** if your target expects capitals.
4. Tick **Show hex dump with offsets** for the classic three-column view: offset, sixteen bytes, and the printable characters.
5. **Copy** any box, or **Download** the hex as a text file.

## How it works

Hex to text conversion reads every pair of hexadecimal digits as one byte (00 to ff, which is 0 to 255) and decodes the resulting bytes as UTF-8. Each hex digit stands for exactly 4 bits, which is why two of them make a byte. ASCII occupies 00 to 7f, so "hex to ASCII" is just the case where no byte is above 7f; beyond that, UTF-8 as defined in [RFC 3629](https://www.rfc-editor.org/rfc/rfc3629) spreads one character over two to four bytes.

Decoding `4e 61 c3 af 76 65` shows both cases:

| Offset | Hex | Bits | Meaning |
|---|---|---|---|
| 0 | 4e | `01001110` | N |
| 1 | 61 | `01100001` | a |
| 2 | c3 | `11000011` | starts a 2-byte character |
| 3 | af | `10101111` | completes it: U+00EF, ï |
| 4 | 76 | `01110110` | v |
| 5 | 65 | `01100101` | e |

The lead byte's `110` prefix announces two bytes, and its remaining five bits (`00011`) joined to the continuation byte's six (`101111`) give 0xEF, the code point of ï. The word is `Naïve`.

Now suppose the same word came from an old Latin-1 system: `4e 61 ef 76 65`. Here 0xEF begins with `1110`, which in UTF-8 promises a three-byte character, but the next byte, 0x76, does not start with `10`. The converter reports that the byte at offset 2 is not valid UTF-8, shows `Na�ve`, and carries on decoding from offset 3 instead of giving up on the rest.

Before any of that, the parser cleans the input. It drops `0x` and `\x`, treats spaces, commas, colons, semicolons, hyphens, pipes, percent signs and line breaks as gaps between bytes, and reads unbroken runs two digits at a time. An odd-length run stops with an error naming its position.

## Use cases & limitations

Developers reach for it when a log, packet capture or serial console prints bytes as hex, when a database returns a BLOB column, or when a string literal is full of `\x` escapes. Going the other way, the C array and escape formats are ready to paste into source code. A single integer written in hex belongs in the [number base converter](/tools/number-base-converter/) instead, while [text to binary](/tools/text-to-binary/) shows the same bytes one bit at a time.

Only UTF-8 is decoded, so Latin-1, Windows-1252 and UTF-16 hex shows replacement characters rather than the intended letters. Input is capped at 200,000 characters of text or 1.5 million characters of hex, and the hex dump lists the first 4,096 bytes. There is no file input; this reads hex you paste, not binary files.
