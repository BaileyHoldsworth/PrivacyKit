---
name: Unicode Character Lookup
title: 'Unicode Character Lookup: Code Points, Names, UTF-8 | PrivacyKit'
description: Unicode character lookup for pasted text, showing code points, names, categories, UTF-8 and UTF-16 bytes, escapes, emoji graphemes and NFC or NFKC forms.
category: encoding
keywords:
  - unicode character lookup
  - unicode lookup
  - what character is this
  - unicode code point finder
  - character identifier
  - find invisible characters
  - zero width space detector
  - utf-8 bytes of a character
  - emoji code points
  - unicode normalization nfc nfd
icon: letter-case
related:
  - string-escape
  - html-entities
  - url-encoder-decoder
  - base64-encoder-decoder
  - word-counter
  - text-diff
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: 'How do I find out what a Unicode character is?'
    a: >-
      To identify a Unicode character, paste it into the text box: the table
      shows its code point (such as U+00E9), its official name (LATIN SMALL
      LETTER E WITH ACUTE), its block and its general category. To go the
      other way, type a code point like `U+2603` or a word like `snowman`
      into the lookup field and press **Add** to drop the character into the
      text.
  - q: 'Why does one emoji count as several characters?'
    a: >-
      Many emoji are sequences of several code points that fonts draw as a
      single picture. The woman technologist with a medium skin tone is four
      code points (woman, skin-tone modifier, zero width joiner, personal
      computer), 15 UTF-8 bytes and 7 UTF-16 units, so JavaScript's
      `.length` reports 7. The tool groups code points into grapheme
      clusters with `Intl.Segmenter`, the same rules a cursor follows, so the
      sequence shows as one character above its four rows.
  - q: 'How can I find invisible or zero-width characters in text?'
    a: >-
      Paste the text and look for rows shaded in amber: zero width spaces,
      joiners, byte order marks, bidirectional controls, non-breaking spaces
      and other format characters are flagged and listed in a note above the
      table. Each one shows a short label such as `[ZWSP]` or `[NBSP]`
      instead of a blank cell. A stray U+200B or U+FEFF is a common cause of
      a password, URL or variable name that looks right but will not match.
  - q: 'What is the difference between NFC, NFD, NFKC and NFKD?'
    a: >-
      NFC and NFD are canonical forms: NFC combines a letter and accent into
      one code point where Unicode has one (e plus U+0301 becomes é), and NFD
      splits them apart. NFKC and NFKD also apply compatibility mappings,
      which change appearance-level variants into plain ones: the ligature ﬁ
      becomes f and i, and ½ becomes 1, U+2044 and 2. Compare strings after
      NFC; use NFKC for search keys and usernames, where look-alikes should
      collide.
  - q: 'How many characters does Unicode have?'
    a: >-
      Unicode 17.0, released in September 2025, encodes 159,801 graphic and
      format characters plus 65 control codes, out of 1,114,112 possible code
      points (U+0000 to U+10FFFF). About 102,000 of them are CJK unified
      ideographs. Most of the remaining space is
      unassigned, and 66 code points are permanent noncharacters, reserved
      for internal use. This tool names characters from the 17.0 data and
      asks the browser for each one's category.
  - q: 'Why does a character show no name?'
    a: >-
      Names are bundled for 10,638 code points in 78 common blocks, plus
      names derived by rule for Hangul syllables, CJK ideographs, variation
      selectors, regional indicators, tags and Braille. A character outside
      those, for example in Bengali or Ethiopic, still gets its block,
      category, bytes and escapes, but the name cell says it is not
      bundled. Unassigned and private-use code points are labelled as such
      rather than named.
---

Paste any text into this Unicode character lookup and every code point in it is laid out in a table: name, block, category, its UTF-8 and UTF-16 encodings, and the escapes you would type in HTML, JavaScript or CSS.

## How to use

1. Paste or type into **Text to inspect**. The example already there mixes a decomposed accent, a skin-toned emoji, a ligature, a flag, the ohm sign and a hidden zero width space.
2. Read the counts: characters as a reader sees them, code points, UTF-16 units (what JavaScript's `.length` returns) and UTF-8 bytes. If any invisible characters are present, a note lists them.
3. Scan the table. Rows are grouped by what you see on screen, so a multi-part emoji or an accented letter built from two code points gets a header row of its own. On a phone, swipe the table sideways.
4. To identify a single character, or to find one by name, use **Look up a character**: `U+1F600`, `1F600`, `&#169;`, `é` or words like `black heart` all work.
5. Check **Normalisation forms** to see whether NFC, NFD, NFKC or NFKD would change the text, and copy any of them.

## How it works

Unicode text is a sequence of code points, numbers from 0 to 10FFFF in hexadecimal, and this tool reads them one by one, then groups them by the [Unicode text segmentation rules (UAX #29)](https://www.unicode.org/reports/tr29/) using the browser's `Intl.Segmenter`. Names come from a table built from the [Unicode 17.0 Character Database](https://www.unicode.org/Public/17.0.0/ucd/), compressed to about 38 KB and loaded after the page. The general category is asked of the browser's own regular expression engine (`\p{gc=Lu}` and friends), so it reflects the Unicode version your browser implements.

A worked example: the emoji 👩🏽‍💻 looks like one character, but the table shows four code points.

| Code point | Name | UTF-8 | UTF-16 |
|---|---|---|---|
| U+1F469 | WOMAN | F0 9F 91 A9 | D83D DC69 |
| U+1F3FD | EMOJI MODIFIER FITZPATRICK TYPE-4 | F0 9F 8F BD | D83C DFFD |
| U+200D | ZERO WIDTH JOINER | E2 80 8D | 200D |
| U+1F4BB | PERSONAL COMPUTER | F0 9F 92 BB | D83D DCBB |

Code points above U+FFFF need four UTF-8 bytes and a UTF-16 surrogate pair; the joiner, at U+200D, fits in three bytes and one unit. That adds up to 15 bytes and 7 units for a single visible character, which is why a database column sized in bytes or a JavaScript `slice()` can cut an emoji in half.

## Use cases & limitations

The usual reason to open it is finding out why two strings that look identical do not compare equal (often a decomposed accent or a stray zero width space), to check whether a username contains look-alike letters from another script, to get the exact escape for a symbol before putting it in CSS or a string literal (the [string escape tool](/tools/string-escape/) handles whole strings), or to find the HTML entity for a character, which the [HTML entity encoder](/tools/html-entities/) applies to whole passages.

Limits: names are bundled for common blocks only, as described in the FAQ, so a rare script shows its block and category but no name. Analysis stops after 20,000 UTF-16 units and the table lists up to 5,000 code points, 200 at a time, so a long paste never stalls the page. How a character looks depends on your fonts; an empty box means no installed font has it, not that the text is broken. Grapheme grouping needs `Intl.Segmenter`, which every current browser has; older ones fall back to one row group per code point.
