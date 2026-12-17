---
name: Text to Binary Converter
title: Text to Binary Converter & Binary to Text | PrivacyKit
description: Text to binary converter that also turns binary back into text. UTF-8 based, so emoji and accents work, with separator and padding options and a byte table.
category: encoding
keywords:
  - text to binary
  - binary to text
  - binary translator
  - binary code translator
  - text to binary converter
  - convert binary to text
  - ascii to binary
  - binary to ascii
  - letters to binary
  - utf-8 to binary
icon: binary
related:
  - hex-to-text
  - number-base-converter
  - base64-encoder-decoder
  - morse-code-translator
  - caesar-cipher
  - url-encoder-decoder
  - html-entities
  - hash-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do you convert text to binary?"
    a: >-
      Converting text to binary means encoding each character as bytes and
      writing every byte as eight 0s and 1s. With UTF-8, the encoding used
      here, the capital letter `K` is byte 75, which is `01001011`, and a
      word is just those groups in a row: `OK` becomes `01001111 01001011`.
      Letters outside ASCII take two to four bytes, so `ñ` becomes
      `11000011 10110001`.
  - q: "How do I convert binary to text?"
    a: >-
      Binary converts to text by cutting the digits into 8-bit bytes,
      reading each byte as a number and decoding the bytes as UTF-8. Paste
      the digits into the **Binary** box and the **Text** box fills in as
      you type: `01001110 01101111` reads as `No` (bytes 78 and 111). Spaces,
      commas, line breaks, `0b` prefixes and dropped leading zeros are all
      accepted, and an unbroken run is cut every 8 digits.
  - q: "What is the letter A in binary?"
    a: >-
      Capital A in binary is `01000001`, decimal 65, and lowercase a is
      `01100001`, decimal 97. The two differ in a single bit, the one worth
      32, which is how ASCII separates upper and lower case for every letter
      from A to Z. Both are one byte in UTF-8, so they match any ASCII
      binary chart.
  - q: "Why does an emoji take 32 bits in binary?"
    a: >-
      An emoji takes 32 bits because UTF-8 stores every code point above
      U+FFFF in four bytes. The waving hand 👋 is U+1F44B, which UTF-8 writes
      as `11110000 10011111 10010001 10001011`: the leading `11110` marks a
      four-byte character and each following byte starts with `10`. Skin-tone
      and flag emoji join two or more code points, so they can take 8 bytes
      or more.
  - q: "Is binary code the same as ASCII?"
    a: >-
      Binary code and ASCII are different things: binary is a way of writing
      numbers, while ASCII is a table that assigns the numbers 0 to 127 to
      characters. For plain English text, UTF-8 produces exactly the ASCII
      bytes, so the output matches ASCII binary charts. The two only part
      ways above 127: `é` is two bytes in UTF-8 (`11000011 10101001`) but one
      byte (`11101001`) in the older Latin-1 encoding.
  - q: "Why does it say my binary does not split into 8-bit bytes?"
    a: >-
      That error means an unbroken run of digits has a length that is not a
      multiple of 8, so the converter cannot tell where one byte ends and the
      next begins. A run of 23 digits, for example, is one digit short of 3
      bytes. Look for a dropped or doubled digit, or put spaces between the
      bytes; separated groups may be shorter than 8 digits because missing
      leading zeros are assumed.
  - q: "What does “not valid UTF-8” mean when decoding binary?"
    a: >-
      A “not valid UTF-8” warning means some bytes break UTF-8's rules, so
      they cannot belong to any character. `11111111` (0xFF) never appears in
      UTF-8, and a byte starting `10` is only allowed straight after a lead
      byte. Each bad byte shows as � in the text and the warning gives the
      position of the first one, which usually means the binary came from a
      different encoding such as Latin-1 or UTF-16.
---

This text to binary converter writes any string as the bytes a computer stores for it, eight binary digits per byte, and reads pasted binary back into words.

## How to use

1. Type in the **Text** box. The **Binary** box underneath updates with every keystroke, one 8-digit group per byte.
2. To decode instead, paste binary into the **Binary** box and the **Text** box above turns it into readable characters. Separators, `0b` prefixes and missing leading zeros are tolerated.
3. Pick what goes **Between bytes** (a space, nothing, a comma or a new line) and whether to **Pad every byte to 8 bits**.
4. Tick **Show decimal and hex for each byte** to get a table of every byte with its character, Unicode code point, decimal and hexadecimal value.
5. **Copy** either box, or **Download** the binary as a `.txt` file.

## How it works

Text becomes binary in two steps: UTF-8 maps each character to between one and four bytes, and every byte is then written as eight binary digits. UTF-8, defined in [RFC 3629](https://www.rfc-editor.org/rfc/rfc3629), keeps the 128 ASCII characters as single bytes, so English letters, digits and punctuation cost 8 bits each. Anything else gets a multi-byte pattern whose first byte announces the length (`110` for two bytes, `1110` for three, `11110` for four) and whose remaining bytes each begin with `10`.

Here is `Go €5` taken apart:

| Character | Code point | Bytes (hex) | Binary |
|---|---|---|---|
| G | U+0047 | 47 | `01000111` |
| o | U+006F | 6F | `01101111` |
| space | U+0020 | 20 | `00100000` |
| € | U+20AC | E2 82 AC | `11100010 10000010 10101100` |
| 5 | U+0035 | 35 | `00110101` |

The euro sign is the interesting row. Its code point, 0x20AC, is the 16 bits `0010 000010 101100`. A three-byte UTF-8 character has the template `1110xxxx 10xxxxxx 10xxxxxx`, room for exactly 16 bits, and filling the slots in order gives `11100010 10000010 10101100`, or E2 82 AC. Five characters therefore come out as 7 bytes and 56 bits, which is what the stats row reports.

Decoding runs the same path backwards. The parser splits the input at spaces, commas, semicolons, pipes and line breaks, cuts any unbroken run into 8-digit slices, and reads each group as a number. If every group is exactly 4 digits long, it treats them as half-bytes and pairs them up. The bytes are then checked against UTF-8's rules one sequence at a time; a byte that cannot start or continue a character, such as `11111111`, becomes � and its position is reported rather than silently dropped.

## Use cases & limitations

Students use it to see how a computer actually stores a sentence, puzzle and escape-room makers hide clues in rows of digits, and developers check what bytes a string really produces, such as why a 10-letter surname with accents overflows a 12-byte database column. For a single number rather than text, the [number base converter](/tools/number-base-converter/) is the better fit, and when bytes need to travel through email or JSON, [Base64](/tools/base64-encoder-decoder/) packs them far more compactly than binary does. Byte-level debugging usually happens in hexadecimal, which the [hex to text converter](/tools/hex-to-text/) reads and writes.

The main limit is that only UTF-8 is spoken. Binary produced by a system using Latin-1 or UTF-16 decodes as invalid bytes instead of the intended letters. Text input is capped at 100,000 characters, binary input at one million digits, and the byte table lists the first 256 bytes. This is also binary for text only: it does not show how a number is stored as a 32-bit integer or a floating-point value.
