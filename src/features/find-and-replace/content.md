---
name: Find and Replace Text
title: "Find and Replace Text Online: Regex & Whole Words | PrivacyKit"
description: Find and replace text online with plain or regex search, match case and whole-word options, $1 capture groups and a highlighted preview. Runs in your browser.
category: text
keywords:
  - find and replace text online
  - find and replace
  - search and replace text
  - regex find and replace
  - replace words in text
  - bulk replace text
  - replace with new line
  - regex capture group replace
  - text replacer
icon: replace
related:
  - regex-tester
  - remove-line-breaks
  - text-diff
  - case-converter
  - sort-lines
  - remove-duplicate-lines
  - word-counter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I find and replace text online?"
    a: >-
      To find and replace text online, paste the text into the **Text** box,
      type the word or phrase in **Find** and its new wording in **Replace
      with**, then press **Replace all**. The preview strikes through each
      match and shows its replacement beside it before you commit, and the
      stats count the matches. **Copy** or **Download** the edited text when
      you are done.
  - q: "How do I use capture groups like $1 in the replacement?"
    a: >-
      Capture groups are written `$1`, `$2` and so on in **Replace with**,
      with **Regular expression** ticked. Each pair of parentheses in the
      pattern is a group, numbered from the left. Finding
      `(\d{4})-(\d{2})-(\d{2})` and replacing with `$3/$2/$1` turns
      2026-03-14 into 14/03/2026. Named groups work too: `(?<year>\d{4})` is
      reused as `$<year>`, and `$&` inserts the whole match.
  - q: "How do I replace text with a line break?"
    a: >-
      A line break goes into the replacement as `\n` once **Regular
      expression** is ticked, and `\t` inserts a tab. To split a
      comma-separated list onto separate lines, find `,\s*` and replace with
      `\n`. To join lines back together, find `\n` and replace with `, `.
      In plain mode the replacement is used exactly as typed, so `\n` stays
      a backslash and an n.
  - q: "What does whole words only do?"
    a: >-
      Whole words only skips matches that sit inside a longer word. Searching
      for *cat* finds it in "the cat sat" but not in *concatenate* or
      *catalogue*. A word character is any letter or digit in any alphabet,
      plus the underscore, so *café* and *naïve* count as whole words, and a
      search for *C++* still works because the check only looks at the
      characters just outside the match.
  - q: "Why does my regular expression not match anything?"
    a: >-
      A regular expression that finds nothing usually contains a special
      character that needs a backslash. A dot matches any character, so a
      literal full stop is `\.`, and `( ) [ ] { } ? * + | ^ $` all need
      escaping too. This tool uses JavaScript's regex syntax with `^` and `$`
      matching at the start and end of every line. A pattern that cannot be
      parsed shows its error message straight under the options.
  - q: "Can I undo a Replace all?"
    a: >-
      Replace all can be undone with **Undo**, which steps back through up to
      20 earlier versions of the text, including one emptied with **Clear**.
      The undo history lives only in the open tab, so it is gone after a
      reload; copy anything important before you close the page.
  - q: "How much text can it search?"
    a: >-
      The find and replace tool works on several megabytes of text, and
      searching runs in a background thread so the page stays responsive.
      The preview draws the first 40,000 characters and marks up to
      5,000 matches, while **Replace all** changes every match in the whole
      text. A pattern still running after 2.5 seconds is stopped with an
      explanation instead of freezing the tab.
---

## How to use

1. Paste your text into **Text**, or press **Try a sample** to load two invoice lines and a date-reformatting pattern.
2. Type what to look for in **Find** and the new wording in **Replace with**. Leave **Replace with** empty to delete every match.
3. Tick **Regular expression** for patterns and `$1` capture groups, **Match case** to tell *May* from *may*, and **Whole words only** to skip matches inside longer words.
4. Check the preview: matches are struck through in red with their replacements in green, and the stats count matches and affected lines.
5. Press **Replace all**. The text box now holds the result, ready for **Copy** or **Download**, and **Undo** brings back the previous version.

## How it works

Find and replace here turns your search into one JavaScript regular expression and runs it over the whole text in a single pass. In plain mode every special character you type is escaped first, so `3.5 (approx)` is searched for literally. **Match case** decides whether the `i` (ignore case) flag is set, and **Whole words only** wraps the search in lookarounds that reject a letter, digit or underscore immediately before or after a match.

The pass runs in a Web Worker, a background thread, and uses the browser's own `replace` with a callback, so one sweep counts the matches, notes which lines they fall on and builds the new text. Replacement tokens follow the [ECMAScript GetSubstitution rules](https://tc39.es/ecma262/#sec-getsubstitution), the same ones as `String.prototype.replace` in code:

| Token | Inserts |
|---|---|
| `$1` to `$99` | The text captured by that numbered group |
| `$<name>` | The text captured by a named group |
| `$&` | The whole match |
| `$$` | A literal dollar sign |
| `\n`, `\t` | A line break or a tab (regex mode only) |

As a worked example, take a list of surnames written last-name-first:

```
Nguyen, Linh
Okafor, Chidi
```

With **Regular expression** on, find `^(\w+), (\w+)$` and replace with `$2 $1`. The `^` and `$` anchor each match to one full line, group 1 captures the surname and group 2 the given name, so the preview reports 2 matches on 2 lines and **Replace all** produces *Linh Nguyen* and *Chidi Okafor*. In plain mode, by contrast, searching "The cat sat on the concatenated catalogue" for `cat` gives 3 matches, and ticking **Whole words only** drops that to 1.

## Use cases & limitations

Writers swap a character's name throughout a draft, developers rename a variable across a pasted snippet, and analysts reformat dates or phone numbers in an export before importing it elsewhere. When a pattern needs more than a quick check, the [regex tester](/tools/regex-tester/) lists every match with its groups; to confirm exactly what a bulk edit changed, paste the before and after into the [text diff checker](/tools/text-diff/).

The search follows JavaScript's regex dialect, so constructs from other engines, like possessive quantifiers (`a++`) or `\A` and `\Z` anchors, are rejected or behave differently. Replacements cannot change letter case on their own; there is no `\U$1` as in some editors, so pair this with the [case converter](/tools/case-converter/) when you need it. And because the tool works on plain text, formatting from a Word or Google document is dropped when you paste it in.
