---
name: Remove Line Breaks
title: "Remove Line Breaks & Extra Spaces from Text | PrivacyKit"
description: Remove line breaks and extra spaces from text pasted out of PDFs or emails. Keep paragraphs, join lines with commas, and fix tabs and hidden characters in-browser.
category: text
keywords:
  - remove line breaks
  - remove extra spaces
  - remove line breaks from text
  - remove paragraph breaks
  - fix pdf line breaks
  - join lines into one
  - remove extra spaces between words
  - remove non-breaking spaces
  - remove zero width space
  - replace line breaks with commas
icon: text-wrap-disabled
related:
  - find-and-replace
  - word-counter
  - remove-duplicate-lines
  - sort-lines
  - case-converter
  - text-diff
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I remove line breaks from text?"
    a: >-
      To remove line breaks, paste the text into **Text to clean** and the
      joined-up version appears below straight away. The default keeps
      paragraph breaks (blank lines) and turns every other break into a
      space; choose **Remove all line breaks** to get one continuous line.
      Extra spaces, tabs and invisible characters are tidied in the same
      pass, and the stats show how many breaks went.
  - q: "Why does text copied from a PDF have line breaks in the middle of sentences?"
    a: >-
      PDF text breaks mid-sentence because a PDF stores each printed line as
      a separate run of positioned text, not as a flowing paragraph. When you
      copy it, the viewer adds a line break at the end of every printed line.
      Keeping paragraph breaks and replacing the rest with spaces rebuilds
      the paragraphs, and **Rejoin words split by a hyphen** repairs words
      like *infor-mation* that were hyphenated at a line end.
  - q: "How do I remove extra spaces between words?"
    a: >-
      Extra spaces between words are removed by **Collapse repeated spaces**,
      which turns any run of two or more spaces into one. **Trim each line**
      removes spaces at the start and end of lines, and **Tabs to spaces**
      folds tabs into the same clean-up. Spaces that look ordinary but are
      non-breaking are converted first, so they collapse too; that is why
      "double spaces" from a web page sometimes survive simpler tools.
  - q: "What is a non-breaking space?"
    a: >-
      A non-breaking space (Unicode U+00A0, `&nbsp;` in HTML) looks exactly
      like a normal space but stops a line from wrapping at that point.
      Web pages, Word and email clients insert them, and they cause quiet
      failures later: a spreadsheet lookup or a find-and-replace for "New
      York" typed with a normal space will not match the same words joined
      by a non-breaking one. This tool converts U+00A0, the
      narrow and figure variants, and the typographic spaces from U+2000 to
      U+200A into plain spaces.
  - q: "What are zero-width characters and which ones are removed?"
    a: >-
      Zero-width characters are invisible Unicode characters that take up no
      space on screen. The tool removes the zero-width space (U+200B), word
      joiner (U+2060), byte order mark (U+FEFF), Mongolian vowel separator
      (U+180E) and soft hyphen (U+00AD). It keeps the zero-width joiner and
      non-joiner when they sit inside a word or emoji, because Persian, Hindi
      and emoji such as the family sequence need them to display correctly.
  - q: "How do I replace line breaks with commas?"
    a: >-
      Line breaks become commas when you choose **Remove all line breaks**
      and set **Replace each break with** to **A comma and space**. A column
      of four names (Ava, Bilal, Chen, Dana) pasted one per line becomes
      `Ava, Bilal, Chen, Dana`, ready for an email's To field or a SQL `IN`
      list. Pick **Custom text** for any other separator, such as a pipe or
      a semicolon.
  - q: "How do I remove line breaks in Word or Excel?"
    a: >-
      In Word, open **Find and Replace** (Ctrl+H), type `^p` in Find for
      paragraph marks or `^l` for manual line breaks, and replace with a
      space. In Excel, press Ctrl+J inside the Find box to enter a line
      break, or use `=SUBSTITUTE(A1, CHAR(10), " ")` in a formula. Neither
      keeps paragraphs while joining lines, which is the main reason to
      paste the text here instead.
---

## How to use

1. Paste the broken text into **Text to clean**, or press **Try a sample** for a short survey summary with every common problem in it.
2. Under **Line breaks**, keep paragraph breaks (the default), remove every break, or keep the breaks and only clean up spacing.
3. Choose what a removed break turns into: a space, nothing, a comma and space, or custom text.
4. Tick the clean-up options you want. Everything except hyphen rejoining is on by default; **Remove empty lines** applies when line breaks are kept.
5. Compare the before and after counts, then press **Copy** or **Download** for the cleaned text.

## How it works

Removing line breaks here is a fixed sequence of regular-expression passes over your text, run in an order that keeps real paragraphs intact. Windows `\r\n` and old Mac `\r` endings are first normalised to `\n`. Invisible characters are then stripped or converted, tabs become spaces, hyphenated line ends are rejoined if you asked, and each line is trimmed. Only then are breaks replaced: in paragraph mode the text is split at blank lines, single breaks inside each paragraph become the separator, and the paragraphs are joined with one blank line. Collapsing repeated spaces comes last, so a space added by the separator cannot leave a double space behind.

A worked example, copied from a two-column PDF report:

```
Rainfall in the catch-
ment rose 18%  in 2025,
the wettest year since 1974.
```

With the defaults plus hyphen rejoining, the output is *Rainfall in the catchment rose 18% in 2025, the wettest year since 1974.* The input had 75 characters and 2 line breaks; the result has 72 characters and none. The hyphen and its line break went (*catch-ment* became *catchment* because *ment* starts with a lowercase letter), the second break became a space, and the double space after *18%* collapsed. Leave hyphen rejoining off and you get *catch- ment*, which is safer for genuinely hyphenated terms like *long-term* that happen to fall at a line end.

These are the characters the clean-up options act on:

| Character | Code point | What happens |
|---|---|---|
| Tab | U+0009 | Becomes a space |
| No-break space | U+00A0 | Becomes a space |
| Figure space, narrow no-break space | U+2007, U+202F | Become spaces |
| En, em, thin and hair spaces | U+2000 to U+200A | Become spaces |
| Zero-width space | U+200B | Removed |
| Word joiner, byte order mark | U+2060, U+FEFF | Removed |
| Soft hyphen | U+00AD | Removed |
| Zero-width joiner, non-joiner | U+200D, U+200C | Removed unless inside a word or emoji |

## Use cases & limitations

The usual job is repairing text pulled from a PDF, an email reply chain or a terminal window, where hard wraps at 70 or 80 characters break every sentence. Others include turning a column of values into one comma-separated line, collapsing the double spaces left after an edit, or flushing invisible characters that stop a [find and replace](/tools/find-and-replace/) from matching. Once the text is clean, the [word counter](/tools/word-counter/) gives an accurate count.

The paragraph detection depends on blank lines. If a document separates paragraphs with a single line break and indentation, all of it joins into one block; in that case run **Keep line breaks** with trimming off and rejoin by hand. Hyphen rejoining cannot tell a line-end hyphen from a real one when the next word starts in lowercase, so *well-known* split as *well-* and *known* comes out as *wellknown*; check the result before relying on it.
