---
name: Compare Two Lists
title: "Compare Two Lists: Find Differences & Matches | PrivacyKit"
description: Compare two lists to see what is only in list A, only in list B, in both or in either. Ignore case and stray spaces, then copy each result or save a CSV, in-browser.
category: text
keywords:
  - compare two lists
  - compare lists online
  - list comparison tool
  - find differences between two lists
  - find common items in two lists
  - compare two columns
  - intersection of two lists
  - union of two lists
  - list diff
  - what is missing from a list
icon: arrows-diff
related:
  - text-diff
  - remove-duplicate-lines
  - sort-lines
  - email-extractor
  - find-and-replace
  - word-counter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I compare two lists to find the differences?"
    a: >-
      To compare two lists, paste one into **List A** and the other into
      **List B**, one item per line. The tool sorts every item into four
      boxes straight away: only in A, only in B, in both, and in either.
      The two "only" boxes are the differences, each with a count and its
      own **Copy** button, and the order the lists were written in does not
      matter.
  - q: "How do I find the items that appear in both lists?"
    a: >-
      Items that appear in both lists are collected in **In both lists**, the
      intersection of the two. With the default settings, *Ben Carter* in
      list A matches *ben carter* in list B, and a stray trailing space does
      not stop a match. Untick **Ignore case** if capitalisation is
      meaningful, as it can be for product codes or passwords.
  - q: "How do I compare two columns in Excel?"
    a: >-
      In Excel, put `=IF(COUNTIF($B:$B, A2)=0, "Only in A", "In both")` next
      to the first item of column A and fill it down; swap the column
      letters to check B against A. `COUNTIF` ignores case, like this tool's
      default. Copying both columns here gives all four results at once,
      without formulas, and **Download comparison as CSV** brings the
      answer back into a spreadsheet.
  - q: "How is this different from a text diff?"
    a: >-
      A list comparison treats each list as a set, so order is irrelevant:
      an item counts as shared wherever it sits in either list. A text diff
      compares two documents line by line in sequence and reports insertions
      and deletions, which is what you want for versions of the same file.
      For drafts of an essay or two versions of a config file, use the
      [text diff checker](/tools/text-diff/) instead.
  - q: "What happens to duplicates within one list?"
    a: >-
      Duplicates within a list are shown once while **List each item once**
      is ticked, so a name entered twice in A still appears a single time
      in the results. Untick it to keep every occurrence, which helps when
      counting entries. The CSV download always records how many times each
      item occurs in A and in B, so repeats are never lost.
  - q: "How many items can I compare at once?"
    a: >-
      Lists of hundreds of thousands of lines can be compared, because the
      matching uses a hash table and takes one step per item rather than
      comparing every pair. Inputs over 300,000 characters are handled in a
      background worker. Result boxes show the first 40,000 characters of
      very long results; **Copy** and the CSV include every item.
---

## How to use

1. Put the first list in **List A** and the second in **List B**, with each entry on a line of its own. The **Try a sample** button fills both boxes with short contact lists.
2. Leave the matching options on for everyday lists: they ignore case, trim spaces, skip empty lines and show each item once. Turn any of them off when exact text matters.
3. Pick an order for the results: as they appear in the lists, or A to Z.
4. Read the four result boxes and their counts. Copy any one of them, use **Swap A and B** to reverse the comparison, or press **Download comparison as CSV** for a spreadsheet with one row per item.

## How it works

Comparing two lists here is a set operation: every line becomes an item, and each item is placed according to which lists contain it. Each item is first reduced to a comparison key (trimmed and lowercased with the default options) and recorded in a hash table along with how many times it occurs in A and in B. One pass over the table then fills the four results, which correspond to the standard set operations:

| Result box | Set notation | Contains |
|---|---|---|
| Only in list A | A − B (difference) | Items in A with no match in B |
| Only in list B | B − A (difference) | Items in B with no match in A |
| In both lists | A ∩ B (intersection) | Items found in both |
| In either list | A ∪ B (union) | Every distinct item, once |

The sample shows the arithmetic. List A has 7 lines with *Ben Carter* entered twice, so 6 distinct items; list B has 7 lines, one of them blank, so 6 items, including *Dev Patel* with a trailing space. With the default options, *Ben Carter*, *Dev Patel* and *Farah Haddad* match despite the differences in case and spacing, giving 3 in both, 3 only in A (the three email addresses), 3 only in B and 9 in the union. The status line adds that the 3 shared items are 50% of each list. The kept spelling comes from list A, so the union reads *Ben Carter*, not *ben carter*. Turn off **Ignore case** and only *Dev Patel* still matches, because *Ben Carter* and *ben carter* become different items.

## Use cases & limitations

Typical comparisons: this month's newsletter subscribers against last month's to find who left, a class roll against submitted assignments to see who is missing, a supplier's stock file against your catalogue, or two keyword exports to find the overlap. An address list built with the [email extractor](/tools/email-extractor/) can be checked against an existing mailing list in seconds.

Matching is exact apart from the case and trimming options. *Jon Smith* and *John Smith* are different items, as are *Ltd* and *Limited*, so there is no fuzzy or typo-tolerant matching. Each line is one item, so a CSV row is compared as a whole; paste a single column when the other fields differ. For lists where line order carries meaning, a line-by-line diff fits better than a set comparison.
