---
name: Remove Duplicate Lines
title: "Remove Duplicate Lines Online: Keep Original Order | PrivacyKit"
description: Remove duplicate lines from a list or text and keep the original order. Ignore case, trim spaces, keep first or last copy, and see what was removed, in-browser.
category: text
keywords:
  - remove duplicate lines
  - delete duplicate lines
  - remove duplicates from list
  - dedupe list online
  - unique lines
  - duplicate line remover
  - remove repeated lines
  - find duplicate lines
  - deduplicate text
icon: copy-off
related:
  - sort-lines
  - compare-lists
  - remove-line-breaks
  - find-and-replace
  - text-diff
  - case-converter
  - word-counter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I remove duplicate lines from a list?"
    a: >-
      To remove duplicate lines, paste the list into the box above and the
      unique lines appear underneath straight away, each one once and in the order it first appeared. Tick
      **Ignore case** if *Sydney* and *sydney* should count as the same line,
      then press **Copy** or **Download**. The stats row tells you how many
      lines went in, how many came out and how many repeats were dropped.
  - q: "Does removing duplicates change the order of my lines?"
    a: >-
      No, removing duplicates here keeps your line order. The first copy of
      each line stays exactly where it was and later copies are deleted, so a ranked or chronological list keeps its
      sequence. Choose **Last occurrence** instead and each line is kept at
      its final position. That differs from the Unix `sort -u` command, which
      removes duplicates by sorting the whole list alphabetically first.
  - q: "Why are some lines that look identical not removed?"
    a: >-
      Lines that look identical but survive differ in a character you cannot
      see. The usual culprits
      are trailing spaces, a tab instead of a space, different capitalisation,
      or a non-breaking space pasted from a web page or PDF. **Trim spaces
      before comparing** (on by default) handles spaces and tabs at either
      end, and **Ignore case** handles capitals. Spaces in the middle of a line
      still count, so *New  York* with two spaces stays separate from *New York*.
  - q: "How do I remove duplicate lines on the command line?"
    a: >-
      Use `awk '!seen[$0]++' list.txt` to keep the first copy of each line in
      its original order, or `sort -u list.txt` if you want the result sorted.
      The awk version works because `seen[$0]++` is zero (false) only the first
      time a line is met. For a case-insensitive match, write
      `awk '!seen[tolower($0)]++' list.txt`. This page does the same
      first-copy-wins job when you have no terminal handy.
  - q: "How do I remove duplicates in Excel or Google Sheets?"
    a: >-
      In Excel, select the column and choose **Data > Remove Duplicates**; in
      Google Sheets, choose **Data > Data cleanup > Remove duplicates**. Both
      keep the first row of each group. Excel's comparison ignores case, so
      *ABC* and *abc* collapse into one. For a single column you can also
      paste it here, adjust the case and trim rules, and paste the result back.
  - q: "What is the difference between keeping the first and last occurrence?"
    a: >-
      Keeping the first or the last occurrence decides which copy survives and therefore where it sits. In the list
      *red, blue, red, green*, keeping the first gives *red, blue, green*,
      while keeping the last gives *blue, red, green*, because the surviving
      *red* is the one in third place. Keeping the last copy is useful for logs
      and exports where a later line is the most recent version of a record.
  - q: "How large a list can the duplicate remover handle?"
    a: >-
      The duplicate remover handles lists of hundreds of thousands of lines.
      Deduplicating a 1 MB paste of about 60,000 lines takes roughly 20
      milliseconds on a recent laptop, and bigger inputs are worked through
      in short slices so the page keeps responding. Results longer than
      60,000 characters are previewed in the box, while **Copy** and
      **Download** always carry every line. The practical ceiling is your
      browser's memory: tens of megabytes are fine on a desktop.
---

## How to use

1. Paste your list into **Text or list**, one item per line, or press **Try a sample** to see a short shopping list cleaned up. The result updates a moment after you stop typing.
2. Set the comparison rules. **Ignore case** treats *Brisbane* and *BRISBANE* as one line; **Trim spaces before comparing** stops a stray trailing space from hiding a duplicate.
3. Pick which copy to keep (first or last) and what to do with empty lines: remove them, keep every one in place, or deduplicate them like any other line.
4. Read the stats, then **Copy** the unique lines or **Download** them as a text file. Open **Show the duplicates that were removed** to check which lines repeated and how often.

## How it works

Duplicate lines are found with a hash map of comparison keys, built in one pass over the text and read back in a second. The comparison key for each line is the line itself, trimmed if trimming is on, and lowercased if case is ignored. The map stores how many times each key has been seen. A second pass walks the lines in their original order and writes out a line only when it is the copy being kept, so the job takes one look per line no matter how long the list is, instead of comparing every line with every other.

Here is a worked example with six stock codes, using the default settings:

| Line | Text | Key | Result |
|---|---|---|---|
| 1 | `KX-204` | KX-204 | kept |
| 2 | `kx-204` | kx-204 | kept (case differs) |
| 3 | `MB-7731` | MB-7731 | kept |
| 4 | `KX-204` plus three spaces | KX-204 | removed, matches line 1 once trimmed |
| 5 | (empty) | none | removed as an empty line |
| 6 | `MB-7731` | MB-7731 | removed, matches line 3 |

Six lines in, three out, two duplicates removed and one empty line removed. Tick **Ignore case** and line 2 also becomes a duplicate, leaving `KX-204` and `MB-7731`. Switch to **Last occurrence** as well and the survivors are lines 4 and 6, in that order. The kept line is always written out exactly as you typed it; trimming and lowercasing only shape the comparison.

### Compared with other ways to dedupe

| Method | Keeps original order | Case-insensitive option |
|---|---|---|
| This page | Yes, first or last copy | Yes |
| `awk '!seen[$0]++'` | Yes, first copy | With `tolower($0)` |
| `sort -u` | No, output is sorted | `sort -fu` |
| Excel Remove Duplicates | Yes, first row | Always ignores case |

## Use cases & limitations

Merging two mailing lists is the classic job, along with cleaning a keyword list before a campaign, collapsing repeated log lines, tidying a column of product codes copied out of a spreadsheet, or checking how many distinct entries a long export really holds. To see what changed between two versions of a list, run them through the [text diff checker](/tools/text-diff/); to standardise capitalisation before deduplicating, the [case converter](/tools/case-converter/) does it in one step, and [Sort Lines Alphabetically](/tools/sort-lines/) puts the unique lines in order afterwards.

The limits are about what counts as "the same". Matching is exact apart from the trim and case options, so *St Kilda Rd* and *St Kilda Road* stay separate, and two lines that differ only by an invisible non-breaking space are not merged. Accented letters written in different Unicode forms also look identical but compare as different. The tool works on whole lines, not on comma-separated values within a line, so split a CSV row into lines first.

## Privacy note

Deduplication happens in this page's JavaScript. The pasted list, the result and the removed-duplicates report are not sent to a server or saved; closing the tab discards them.
