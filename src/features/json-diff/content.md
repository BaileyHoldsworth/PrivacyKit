---
name: JSON Diff Checker
title: "JSON Diff: Compare Two JSON Files Online | PrivacyKit"
description: Compare two JSON documents by their data, not their formatting. Key order is ignored, and every added, removed and changed path is listed, with a JSON Patch export.
category: developer
keywords:
  - json diff
  - json compare
  - compare json online
  - compare two json files
  - json difference checker
  - json diff ignore order
  - json patch generator
  - semantic json diff
  - json comparison tool
icon: arrows-diff
related:
  - text-diff
  - json-formatter
  - json-to-yaml
  - xml-to-json
  - json-to-csv
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I compare two JSON files?"
    a: >-
      Paste the older JSON into the left box and the newer JSON into the
      right one, or press Sample to see a worked pair. The comparison runs as
      you type and lists every path that was added, removed or changed, with
      the old and new value of each, then shows both documents side by side
      with the differing lines marked. Formatting and key order are ignored,
      so a minified file and a pretty-printed one with the same data compare
      as identical.
  - q: "Does key order matter when comparing JSON?"
    a: >-
      Key order does not matter in JSON objects: the JSON standard, [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259),
      defines an object as an unordered collection of name/value pairs, so
      `{"a":1,"b":2}` and `{"b":2,"a":1}` hold the same data. This tool
      compares parsed values, never raw text, so reordered keys produce no
      differences. Array order is different: `[1,2]` and `[2,1]` are different
      arrays, unless you tick Ignore array order.
  - q: "What do paths like /owners/0/role mean?"
    a: >-
      A path such as `/owners/0/role` is a JSON Pointer (RFC 6901): each
      segment after a slash is an object key or a zero-based array index, so
      this one means the `role` key of the first entry in `owners`. Keys that
      themselves contain `/` or `~` are escaped as `~1` and `~0`, which is
      why a key named `a/b` appears as `/a~1b`. A change to the whole
      document, such as an object replaced by an array, is shown as the
      whole document.
  - q: "What does Ignore array order do?"
    a: >-
      Ignore array order compares each array as an unordered collection: an
      item is unchanged if an equal item exists anywhere in the other array,
      so `["syd","mel"]` and `["mel","syd"]` match. Duplicates are counted, so
      `[1,1]` against `[1]` still reports one removal. The trade-off is that
      an edited object inside an unordered array cannot be matched with its
      earlier version, so it appears as one removal plus one addition rather
      than a list of changed fields.
  - q: "What is the JSON Patch download?"
    a: >-
      The JSON Patch download is a list of RFC 6902 operations (`add`,
      `remove` and `replace`) that turns the left document into the right
      one when applied in order. Array removals are written from the highest
      index down, so earlier operations never shift the positions later ones
      refer to. Libraries such as fast-json-patch for JavaScript and
      jsonpatch for Python can apply the file directly.
  - q: "Why do 1.0 and 1 count as the same value?"
    a: >-
      1.0 and 1 count as the same value because both documents are parsed
      into ordinary numbers before comparison, and JSON numbers have no
      separate integer and decimal types: `1.0`, `1` and `1e0` are one value.
      A string `"1"` and the number `1` do differ, and are reported as a
      change. One honest limit follows: integers above 2⁵³ (9,007,199,254,740,992)
      lose precision when parsed, so two large IDs that differ only in their
      last digit can compare as equal.
---

## How to use

1. Put the earlier version in **Original JSON** and the later one in **Changed JSON**. Either can be minified, pretty-printed or in any key order. **Sample** loads two versions of a service config.
2. Read the result: a badge counts the differences, the stats split them into added, removed and changed, and **Differences by path** lists each one with its old and new value.
3. Tick **Ignore array order** when lists are sets, such as tags or permissions, and only their contents matter.
4. Scroll **Side by side** to see both documents with their keys sorted the same way. Runs of matching lines fold away; tick **Show unchanged lines** to see everything.
5. Press **Copy list** for a plain-text summary or **JSON Patch** to download the changes as an [RFC 6902](https://www.rfc-editor.org/rfc/rfc6902) patch file. Documents over 300,000 characters in total wait for **Compare** instead of updating as you type.

## How it works

A JSON diff compares the parsed data of two documents, so the tool runs `JSON.parse` on both sides and walks the two value trees together instead of comparing lines of text. At each object it reports keys present on only one side and descends into shared keys. At each array it lines up the elements with a longest-common-subsequence pass, so one item inserted at the front counts as a single addition rather than a change at every index. Two scalars that differ, or two values of different types, are a change. Every difference is addressed by a JSON Pointer as defined in [RFC 6901](https://www.rfc-editor.org/rfc/rfc6901).

The sample shows the difference that makes. The right-hand config has its keys in a new order and sits on three lines, yet the result is exactly six differences:

| Path | Kind | Before | After |
|---|---|---|---|
| `/healthCheck` | Added | | `"/status"` |
| `/version` | Changed | `"2.3.1"` | `"2.4.0"` |
| `/replicas` | Changed | `2` | `3` |
| `/regions/2` | Added | | `"adl"` |
| `/limits/memory` | Changed | `"256Mi"` | `"512Mi"` |
| `/features/betaRoutes` | Removed | `false` | |

Everything else, such as `"service": "tram-tracker"` and both fields of the owner record, counts toward the 7 unchanged values, even though `owners[0]` lists `role` before `name` on the right. A plain line diff of the same pair would mark nearly every line, because no line of the minified version matches the original text.

For the side-by-side view, both documents are printed with keys sorted alphabetically at every level and two-space indentation, then aligned line by line with the Myers diff algorithm, ignoring trailing commas so a new last key does not flag the line above it.

## Use cases & limitations

People reach for a JSON diff when an API response changed between releases, when two environments' config files drift apart, when a snapshot test fails and the snapshot is one long line, or when they need to review exactly what a migration did to a stored document. For prose, logs or anything that is not JSON, the [Text Diff Checker](/tools/text-diff/) compares line by line; to tidy one document first, use the [JSON formatter](/tools/json-formatter/).

Limits to know: only standard JSON is accepted, so comments and trailing commas (JSON5 or JSONC) must be removed first. Moved items are reported as a removal and an addition, since JSON has no notion of a move. Each side is parsed into JavaScript numbers, so very large integers lose precision. The side-by-side view draws at most 3,000 rows, though the list and the patch always cover every difference.

## Privacy note

The comparison runs in this tab; neither document goes into any network request. The diff library is part of this site's own scripts, and the copied summary and patch file are generated in memory from the result on screen.
