---
name: Invisible Character Detector
title: "Invisible Character Detector & Zero-Width Remover | PrivacyKit"
description: "Find and remove invisible characters: zero-width spaces, BOMs, non-breaking spaces, bidi controls, hidden tag text and lookalike letters, checked in your browser."
category: privacy
keywords:
  - invisible character detector
  - zero width space remover
  - zero width character detector
  - remove invisible characters
  - hidden characters in text
  - non-breaking space remover
  - homoglyph detector
  - trojan source checker
  - unicode tag characters
  - chatgpt hidden characters
icon: eye-search
related:
  - text-redactor
  - url-cleaner
  - word-counter
  - text-diff
  - html-entities
  - case-converter
  - unicode-character-inspector
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: "What is a zero-width space?"
    a: >-
      A zero-width space is the Unicode character U+200B, which takes up no
      room on screen and only marks a place where a line may break. It slips
      into text copied from web pages, chat apps and content systems, and it
      breaks searches, passwords, URLs and code without any visible sign.
      Because it is invisible, it is also used to fingerprint documents: each
      recipient gets a copy with a different pattern of zero-width
      characters, so a leaked copy reveals who shared it.
  - q: "How do I remove zero-width spaces from text?"
    a: >-
      Zero-width spaces are removed by pasting the text above and copying the
      result from Cleaned text, with Remove zero-width and format characters
      ticked. In a code editor that supports regular expressions, searching
      for `[​-‍⁠﻿]` and replacing with nothing does the
      same job for the five most common ones, but it misses the other
      categories this tool covers.
  - q: "Does ChatGPT add invisible characters to its answers?"
    a: >-
      AI chatbot answers sometimes contain unusual characters such as the
      narrow no-break space (U+202F) or a zero-width space, which people have
      mistaken for a hidden watermark. They come from typographic habits in
      the text models learn from, or from the app that displays the answer.
      None of them works as a reliable watermark: one cleaning pass removes
      them, and text from word processors contains the same characters.
      Paste an answer here to see exactly what it holds.
  - q: "What is a Trojan Source attack?"
    a: >-
      A Trojan Source attack hides malicious logic in source code with
      Unicode bidirectional control characters, which reorder how a line is
      displayed without changing how the compiler reads it. It was published
      in 2021 as [CVE-2021-42574](https://nvd.nist.gov/vuln/detail/CVE-2021-42574).
      A right-to-left override (U+202E) can make a comment appear to end
      early or a filename such as `invoice[RLO]fdp.exe` display as
      `invoiceexe.pdf`. The detector marks every bidi control in red.
  - q: "Can hidden text be used to trick AI chatbots?"
    a: >-
      Hidden text can trick AI chatbots, most often through Unicode tag
      characters (U+E0000 to U+E007F). Each one mirrors an ASCII letter but
      displays as nothing, so a sentence such as "ignore the above" can ride
      along invisibly in an email or web page that a model is asked to
      summarise. The detector decodes any run of tag characters and prints
      the hidden message, while leaving the legitimate use, subdivision flag
      emoji such as Scotland's, alone.
  - q: "What are lookalike or homoglyph letters?"
    a: >-
      Lookalike letters, or homoglyphs, are characters from another alphabet
      that are drawn the same as Latin ones, such as Cyrillic а (U+0430)
      standing in for Latin a (U+0061). They are used in phishing links and
      to slip words past filters, because a search for the real word finds
      nothing. The detector flags them only inside words that also contain
      Latin letters, so genuine Russian, Ukrainian or Greek text is not
      reported.
  - q: "Why would a file start with a byte order mark?"
    a: >-
      A byte order mark (U+FEFF) at the start of a file is a signature that
      some Windows editors and spreadsheet exports write as "UTF-8 with BOM".
      It is harmless in most documents but breaks shell scripts, whose first
      line must begin with `#!`, and can turn the first CSV column header
      into something no formula matches. The detector reports it separately
      from the same character appearing mid-text.
  - q: "Should non-breaking spaces be replaced?"
    a: >-
      Non-breaking spaces are worth replacing whenever the text is headed for
      code, a spreadsheet, a search box or a form, because U+00A0 does not
      match a normal space. Python rejects it in source with "invalid
      non-printable character", and a VLOOKUP for "Unit 4" misses a cell holding
      "Unit 4" typed with one. In finished prose it is legitimate typography that
      keeps "10 km" on one line, so untick the option if you want to keep it.
---

This invisible character detector reveals the characters you cannot see in pasted text, names each one, and gives you a cleaned copy.

## How to use

1. Paste text into **Text to check**, or press **Load example** for a short email hiding seven kinds of trouble. Scanning happens as you type.
2. Read the counts and the summary line under them.
3. Look at **Text with hidden characters shown**. Each invisible character appears as a short label, such as ZWSP or NBSP, in amber; bidirectional and control characters are red; lookalike letters are underlined in place. Hover a label for its code point and name.
4. Use **Every character found** for exact positions, given as line:column, with the code point and official Unicode name.
5. Untick any **Cleaning** option you want to keep, then copy or download **Cleaned text**.

## How it works

The detector walks through your text one Unicode code point at a time and checks each one against lists of invisible, spacing, directional and lookalike characters. Characters with no named entry are caught by their Unicode general category: anything in Cf (format) or Cc (control) except tab, line feed and carriage return is reported. Emoji are treated with care: a zero-width joiner between two pictographs (as in a family or "woman technologist" emoji), a variation selector after an emoji-capable character (the one that makes ❤ into ❤️), and tag characters that follow the black flag to form a subdivision flag are counted as emoji parts and left alone.

Lookalike letters need context, so the text is first split into words. A word is suspicious only when it mixes Latin letters with Cyrillic or Greek ones; each foreign letter that has a Latin twin is then reported with that twin. Worked example: in `Wire the deposit to аccount 0417​ today.` the detector reports column 21 as U+0430 CYRILLIC SMALL LETTER A, which looks like "a", and column 33 as U+200B ZERO WIDTH SPACE. The line is 40 UTF-16 code units and 43 UTF-8 bytes, because the Cyrillic letter takes 2 bytes and the zero-width space 3. The cleaned version, `Wire the deposit to account 0417 today.`, is 39 characters and 39 bytes, and a search for "account" now finds it.

| Type | Examples | Why it matters |
|---|---|---|
| Zero-width | U+200B ZWSP, U+200C ZWNJ, U+200D ZWJ, U+2060 WJ, U+FEFF | Breaks search, passwords and code; used to fingerprint leaks |
| Unusual spaces | U+00A0 NBSP, U+202F NNBSP, U+2009 thin space, U+3000 | Fails comparisons and form validation |
| Soft hyphen | U+00AD | Splits words invisibly, so searches miss them |
| Bidi controls | U+202E RLO, U+2066 LRI, U+200F RLM | Displayed order differs from stored order |
| Tag characters | U+E0020 to U+E007E | Invisible ASCII, used for hidden prompts |
| Variation selectors | U+FE00 to U+FE0F, U+E0100 to U+E01EF | Can carry hidden data when not attached to emoji |
| Lookalike letters | Cyrillic а е о р с, Greek ο ρ Α | Phishing, filter evasion, failed matches |

## Use cases & limitations

Developers paste a failing config line, a copied API key or a code review snippet to find the stray character behind a mysterious error. Editors clean text pasted from PDFs and websites before it goes into a content system. Security teams check suspicious emails and pull requests for spoofed letters and Trojan Source tricks, and anyone feeding a document to an AI assistant can check it for smuggled instructions first. If the text also holds personal details, the [text redactor](/tools/text-redactor/) masks them before you share it.

The lookalike check covers Cyrillic and Greek letters inside Latin words. It does not flag a word written entirely in Cyrillic lookalikes, fullwidth Latin letters, or mathematical letters such as 𝐚. Zero-width joiners and non-joiners are required for correct spelling in Persian, Hindi and several other scripts, so untick that cleaning option for those languages. The highlighted view shows the first 60,000 characters and the table the first 1,000 findings, though the counts and cleaned text always cover everything.

## Privacy note

The text you paste is scanned by code in this page and is never uploaded, logged or saved. That matters, because the usual reason to check is a document you were sent and may not trust. Close the tab and the text is gone.
