---
name: Sort Lines Alphabetically
title: "Sort Lines Alphabetically: A to Z, Natural & Numeric | PrivacyKit"
description: Sort lines alphabetically A to Z or Z to A, in natural or numeric order, by length, reversed or shuffled, and drop duplicates or blank lines. Runs in your browser.
category: text
keywords:
  - sort lines alphabetically
  - alphabetize list
  - sort list online
  - alphabetical order tool
  - sort text lines
  - natural sort
  - sort numbers in order
  - reverse lines
  - shuffle lines
  - sort by length
icon: sort-ascending-letters
related:
  - remove-duplicate-lines
  - compare-lists
  - remove-line-breaks
  - random-number-generator
  - text-diff
  - case-converter
  - word-counter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I sort a list alphabetically?"
    a: >-
      To sort a list alphabetically, paste it into the box with one item per
      line and the A to Z result appears below as you type. Choose **Z to A**
      from **Sort order** to flip it, tick **Remove duplicates** if any item
      appears twice, then copy or download the sorted list. Capitals are
      ignored by default, so *apple*, *Banana* and *cherry* stay in dictionary
      order.
  - q: "Why does 10 come before 2 when I sort numbers?"
    a: >-
      Plain alphabetical sorting puts 10 before 2 because it compares text one
      character at a time, and the character *1* sorts before *2*. That gives
      *1, 10, 100, 2, 21*. Choose **Natural A to Z** to compare runs of digits
      as whole numbers (*1, 2, 10, 21, 100*), or **Numeric value** when every
      line starts with a number, including negatives and decimals such as
      -4.5 or 1,250.
  - q: "Does sorting alphabetically ignore capital letters?"
    a: >-
      Alphabetical sorting here ignores capitals while **Ignore case** is
      ticked, which is the default. Untick it and lines are ordered by
      character code, the way `sort` does in the C locale and most programming
      languages do by default: every capital comes before every lowercase
      letter, because *Z* is code 90 and *a* is code 97. That puts *Zebra*
      ahead of *apple*.
  - q: "How do I sort lines alphabetically in Word, Excel or Notepad++?"
    a: >-
      Microsoft Word sorts paragraphs with **Home > Sort** (the A to Z button
      in the Paragraph group). Excel uses **Data > Sort A to Z** on a selected
      column. Notepad++ has **Edit > Line Operations > Sort Lines
      Lexicographically Ascending**, plus a variant that ignores case. VS Code
      offers the **Sort Lines Ascending** command. Pasting the list here is
      quicker when you also want natural order, length order or duplicates
      removed in the same pass.
  - q: "How do I sort lines on the Mac or Linux command line?"
    a: >-
      The `sort` command sorts lines on macOS and Linux: `sort list.txt`
      gives A to Z, `sort -r` reverses it, `sort -f` ignores case, `sort -n`
      sorts by numeric value and `sort -V` gives a natural, version-style
      order. Add `-u` to drop duplicates. For a random order use `shuf` on
      Linux; `sort -R` groups identical lines together, so it is not a true
      shuffle.
  - q: "How random is the shuffle?"
    a: >-
      The shuffle is a Fisher-Yates shuffle driven by
      `crypto.getRandomValues`, so every possible order of your lines is
      equally likely and the result cannot be predicted. A list of 10 lines
      has 3,628,800 possible orders. Press **Shuffle again** for a fresh
      order; nothing about the previous shuffle carries over.
  - q: "How are accented letters and other languages sorted?"
    a: >-
      Accented letters are sorted with the collation rules for your browser's
      language, which follow the
      [Unicode Collation Algorithm](https://www.unicode.org/reports/tr10/).
      In English, *é* sorts beside *e*, so *éclair* lands between *eclipse*
      and *edge* rather than after *z*. Swedish rules, by contrast, put *ö*
      after *z*, so a browser set to Swedish produces a different but correct
      order.
---

## How to use

1. Put the list into **Lines to sort** with each entry on its own line. **Try a sample** loads a short track list if you want to see the options at work first.
2. Choose a **Sort order**: A to Z or Z to A, natural order for text with numbers in it, numeric value, shortest or longest line first, the current order reversed, or a random shuffle.
3. Adjust the options. **Ignore case** is on by default; **Remove empty lines** keeps blanks from collecting at the top; **Remove duplicates** keeps one copy of each line; **Trim spaces** strips indentation that would otherwise sort ahead of every letter.
4. Take the result with **Copy**, or save a `.txt` copy with **Download**. In shuffle mode, **Shuffle again** draws a new order.

## How it works

Alphabetical sorting on this page compares lines with `Intl.Collator`, the browser's built-in implementation of language-aware string ordering, and the rest of the orders are built on top of it. A collator knows that *é* belongs near *e* and, with case ignored, treats *Banana* and *banana* as equal, so ties keep the order they had in your list. With **Ignore case** off, lines are compared by raw character code instead.

**Natural** order switches on the collator's numeric option, which reads each run of digits as one number. **Numeric value** goes further: it pulls the first number out of each line, including a minus sign, decimals and thousands separators, and sorts by that value, listing lines with no number at the end. **Length** counts Unicode code points, so most emoji count as one character, and breaks ties alphabetically.

Here is the same four-line list of filenames under different orders:

| Sort order | Result |
|---|---|
| Original | `img12.png`, `img2.png`, `IMG7.png`, `img100.png` |
| A to Z, ignore case | `img100.png`, `img12.png`, `img2.png`, `IMG7.png` |
| A to Z, case-sensitive | `IMG7.png`, `img100.png`, `img12.png`, `img2.png` |
| Natural A to Z | `img2.png`, `IMG7.png`, `img12.png`, `img100.png` |
| Longest line first | `img100.png`, `img12.png`, `img2.png`, `IMG7.png` |

In plain A to Z order, `img100.png` leads because its fourth character, *1*, sorts before *2* and *7*. Case-sensitive order puts `IMG7.png` first since capital *I* has a lower character code than lowercase *i*. Natural order reads 2, 7, 12 and 100 as numbers.

Long lists are sorted in a background worker thread, so a paste of 100,000 lines does not freeze the page, and results over 60,000 characters are previewed in the box while **Copy** and **Download** carry the full list.

## Use cases & limitations

Typical jobs include alphabetising a reading list or glossary, ordering a column of names before pasting it back into a spreadsheet, putting numbered files or chapters in their real sequence, sorting log lines by a leading timestamp, and shuffling a presentation order. Removing repeats without changing the order is a different job, handled by [Remove Duplicate Lines](/tools/remove-duplicate-lines/); drawing winners from a list is better done with the [random number generator](/tools/random-number-generator/).

Every line is sorted as a whole, so this is not a column sorter: a CSV row is ordered by its full text, starting from the first field. Natural order compares digit runs as whole numbers, which means decimals like *1.5* and *1.25* are read as 1, 5 and 1, 25, so use **Numeric value** for those. Language rules come from your browser, so two people with different language settings can see a slightly different order for accented or non-Latin text.
