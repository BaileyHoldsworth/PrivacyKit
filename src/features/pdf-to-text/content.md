---
name: PDF to Text
title: 'PDF to Text: Extract Text from a PDF as Plain .txt | PrivacyKit'
description: Convert PDF to text in your browser. Pulls the text layer out in reading order, copes with two-column pages, and gives you plain text to copy or save as .txt.
category: pdf
keywords:
  - pdf to text
  - extract text from pdf
  - pdf to txt
  - copy text from pdf
  - convert pdf to text
  - pdf text extractor
  - pdf to plain text
  - get text out of pdf
  - pdf to notepad
icon: file-type-txt
related:
  - image-to-text
  - word-counter
  - text-diff
  - pdf-to-jpg
  - split-pdf
  - rotate-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I extract text from a PDF?"
    a: >-
      Extracting text from a PDF takes three steps here: open the file, wait
      for the page counter to finish, then press **Copy** or **Download .txt**.
      The text arrives in reading order with paragraphs separated by blank
      lines. To take only part of the document, type pages such as `4-9` in the
      **Pages** box, or switch to **One page at a time** and save a single page
      as its own file, named like `minutes-page-4.txt`.
  - q: "Why does my scanned PDF give no text?"
    a: >-
      A scanned PDF gives no text because each page is a photograph of paper,
      with no characters stored in it. Text extraction reads the text layer
      that word processors and "Save as PDF" create; a scanner only stores
      pixels. Pages like that are counted under **Pages with no text**, and the
      notice beside them links to [Image to Text (OCR)](/tools/image-to-text/),
      which recognises the letters in the image instead.
  - q: "Does it read two-column PDFs in the right order?"
    a: >-
      Two-column PDFs are read column by column: the whole left column, then
      the right. The tool looks for a vertical strip of white space that runs
      the full height of a section with ordinary sentences on both sides, and
      splits the page there, so a title spanning both columns still comes
      first. Tables and forms fail that test on purpose and are read row by
      row, with a tab between cells, which pastes cleanly into a spreadsheet.
  - q: "Why are some words run together or split by odd spaces?"
    a: >-
      Words run together or split oddly because a PDF has no real space
      characters in many places, only glyphs placed at coordinates. Spaces are
      inferred from the gaps: anything wider than 0.15 of the font size becomes
      a space. Generators that kern letters far apart, or squeeze words with
      tight justification, can push a gap across that line. Ligatures such as
      "ﬁ" are expanded back to "fi" by pdf.js before the text reaches you.
  - q: "What's the difference between joining lines and keeping lines?"
    a: >-
      Joining lines rebuilds paragraphs: the line breaks a PDF puts at the end
      of every printed line are replaced with spaces, and a word hyphenated
      across two lines (`obser-` then `vation`) is glued back into one.
      Keeping lines reproduces the page line for line, which suits poetry,
      addresses, code listings and anything else where the breaks carry
      meaning. Both options leave a blank line between paragraphs.
  - q: "Can I get text from a password-protected PDF?"
    a: >-
      Text can be extracted from a password-protected PDF if you know its open
      password. A password box appears when the file needs one, and pdf.js
      uses it in this tab to decrypt the pages; a wrong password gets an
      inline message rather than garbled output. Files that open freely but
      carry permission settings are read normally, so respect any terms their
      author attached.
  - q: "Is the PDF sent to a server to get the text?"
    a: >-
      The PDF is not sent to any server. pdf.js parses it in a Web Worker in
      this tab, the line and column reconstruction is ordinary JavaScript on
      the same page, and the .txt download is built from memory. With the
      page loaded you can switch off Wi-Fi and convert as many files as you
      like.
---

Copying text out of a PDF by hand drags in page numbers, broken lines and columns spliced together; this PDF to text converter reads the document's text layer instead and rebuilds it into clean paragraphs you can paste anywhere or save as a `.txt` file. It reports pages that have no text so a scanned sheet never silently comes back blank.

## How to use

1. Open a PDF by clicking the dashed box or dragging the file onto it. If it needs a password, a box appears to type it into.
2. Leave **Pages** empty to read everything, or list what you need, for example `1-3, 8, 12-`.
3. Under **Line breaks**, choose whether wrapped lines are joined into paragraphs or kept exactly as printed.
4. Read the result in the text box. **Whole document** puts every page together, with a `[Page 3]` marker before each one unless you untick that option; **One page at a time** shows a single page with Previous and Next buttons.
5. Press **Copy** or **Download .txt**. The figures above the box count pages read, words, characters and pages that came back empty.

## How it works

PDF to text conversion here asks pdf.js, the engine inside Firefox's PDF viewer, for each page's text runs (short strings with a position, size and direction) and then rebuilds lines, columns and paragraphs from those coordinates, because the order runs are stored in is often not the order people read them.

Runs whose baselines lie within half a font size of each other form a row. Inside a row, the horizontal gap between neighbouring runs decides what goes between them:

| Gap between runs (font size = 1 em) | Treated as |
|---|---|
| under 0.15 em | nothing (same word) |
| 0.15 to 0.75 em | a space |
| over 0.75 em | a break between separate pieces of text |
| over 1.5 em, on a row that isn't split into columns | a tab, as between table cells |

The pieces then go through a recursive cut. A strip of white space running the full height of a section, with prose-length lines on both sides, is a column gutter, and each side is processed on its own, left first. Otherwise the section is split where baselines sit at least 1.45 times the usual line spacing apart, which separates headings from body text. Inside the final regions, a new paragraph starts at a larger gap, an indented first line, a bullet or number, or a change of font size.

Worked example, using a 10-point US Letter field report. A row at baseline 670 pt holds "pressure sensor anchored to the" ending at x = 288 and "above the predicted level on" starting at x = 318. The 30 pt gap is 3 em, so the row splits; the strip from 294 to 318 pt is empty for every line under the 18-point title, so all eleven lines on the left are output before the eight on the right. Lines sit 12 pt apart but paragraphs 21.6 pt apart, 1.8 times the spacing, so each paragraph gets its own block. The left column ends with "An unexpected obser-" over "vation closed the month.", which the paragraph setting joins as "An unexpected observation closed the month."

## Use cases & limitations

People use this to quote from a report without retyping, feed two versions of a contract into a [diff](/tools/text-diff/), or check length with the [word counter](/tools/word-counter/).

Limits to expect:

- **Scans need OCR.** A page without a text layer returns nothing here; [Image to Text](/tools/image-to-text/) handles it.
- **Reading order is a reconstruction.** Sidebars, pull quotes and text boxes laid over images can land in the wrong place, and very loose tables may read as a column.
- **Some fonts lack a character map.** If a PDF embeds a font without saying which letter each glyph is, the output looks scrambled even though the page prints fine.
- **Formatting is dropped.** Bold, italics and images do not survive in plain text.

## Privacy note

The file, the optional password and the extracted text never leave the tab. Clearing the tool destroys the pdf.js document and discards the cached text of every page.
