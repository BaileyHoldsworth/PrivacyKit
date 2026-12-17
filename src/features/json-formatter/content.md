---
name: JSON Formatter & Validator
title: "JSON Formatter & Validator: Beautify JSON | PrivacyKit"
description: Format, validate and minify JSON in your browser. Paste text or open a .json file, browse it as a collapsible tree, sort keys and see the line of any error.
category: text
keywords:
  - json formatter
  - json validator
  - json beautifier
  - json viewer
  - json tree viewer
  - json minify
  - pretty print json
  - format json file
  - json lint
  - json parser online
icon: braces
related:
  - markdown-preview
  - text-diff
  - jwt-decoder
  - regex-tester
  - html-formatter
  - css-minifier
  - json-diff
  - xml-formatter
privacy: local
popular: true
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: Why is my JSON invalid when it works fine as a JavaScript object?
    a: >-
      JavaScript object literals accept unquoted keys, single-quoted strings,
      trailing commas and comments; JSON (RFC 8259) allows none of them.
      `{name: 'x',}` is legal JavaScript and invalid JSON three times over.
      The validator applies the strict grammar because that is what
      `JSON.parse` enforces, and so does every API you send the data to. The
      error message names the specific slip, such as "Property names must be
      wrapped in double quotes" or "Trailing comma".
  - q: How does the validator find the line and column of an error?
    a: >-
      It walks your text with its own copy of the JSON grammar and stops at
      the first character that breaks it. Browsers disagree about reporting
      positions (Chrome gives one, Firefox gives line and column, Safari often
      gives nothing), so the tool does not rely on their messages. The offset
      becomes a line and column number, the offending line is shown with its
      neighbours and a caret under the exact column, and the same line is
      selected in the input box.
  - q: What is the difference between Format and Minify?
    a: >-
      Only whitespace. Format re-serialises with your chosen indentation (2
      spaces, 4 spaces or tabs), one value per line; Minify strips every
      inter-token space and newline. The data is identical either way. On a
      typical API response, minifying a pretty-printed document cuts roughly
      25–40% of its size. That is worth it for storage or transfer, and
      pointless for a config file a human has to edit.
  - q: How do I view JSON as a collapsible tree?
    a: >-
      Press **Tree** above the output. The document appears as nested
      branches you can open and close, with a count beside each one, such as
      `[ 120 items ]` or `{ 7 keys }`, and hovering any row shows its path, for
      example `$.orders[3].sku`. Branches load only when opened and long
      arrays arrive 200 entries at a time, so a 5 MB file with 50,000 records
      stays quick to browse.
  - q: Does the sort-keys option change what my JSON means?
    a: >-
      No. The JSON spec says object member order carries no meaning, so
      sorting keys from A to Z at every nesting level produces an equivalent document.
      Arrays are left untouched, because element order there *does* matter.
      One practical caveat: anything that hashes or signs the raw bytes
      (ETags, JWS payloads, checksums) will see a different document after
      sorting, since the bytes themselves change.
  - q: Can it handle large files without uploading them?
    a: >-
      Yes. **Open file** reads the document from your disk into the page, and
      parsing, sorting and re-serialising happen in a background Web Worker,
      so the page keeps scrolling and responding while a 5 MB file is
      processed. Nothing is sent over the network. Browsers take seconds to
      draw megabytes of text in a text box, so a document over 1 MB is held in
      memory with only its first 64 KB on show; **Copy**, **Download** and the
      tree view always use the full result. Files up to 100 MB are accepted.
  - q: Why did some numbers change after formatting?
    a: >-
      JSON numbers are parsed into IEEE-754 doubles before being written back
      out, so equivalent spellings collapse to one canonical form: `1e2`
      becomes `100`, `2.50` becomes `2.5`, and integers above 2⁵³ silently
      lose precision, with 64-bit database or Snowflake IDs the classic case. If exact digits matter, transmit those values as strings
      upstream; no client-side formatter can recover precision the parse step
      already discarded.
---

## How to use

1. Paste your JSON into the top box; formatting happens the moment the paste lands. You can also press **Open file** or drag a `.json` file onto the box. Typed edits are re-checked half a second after you pause.
2. Set the **Indentation** dropdown to 2 spaces, 4 spaces or tabs, and tick **Sort keys A to Z (recursive)** if you want object members reordered at every level. Changing either re-runs the output.
3. Press **Minify** to strip whitespace instead, or **Validate** to check syntax without touching the output. Ctrl/Cmd+Enter is a shortcut for Format.
4. Switch the output between **Text** and **Tree**. In the tree, click a branch to open it, or use **Expand all** and **Collapse all**.
5. If the JSON is broken, read the red line under the buttons: it gives the line, the column and the cause, and the excerpt beneath the input marks the spot with a caret.
6. **Copy** the result or **Download** it. An opened file keeps its name, so `orders.json` downloads as `orders.formatted.json`.

## How it works

Your text goes to a background worker that hands it to the browser's native `JSON.parse`. When the parse succeeds, the value is optionally passed through a recursive key sort, then serialised again with `JSON.stringify`, using your indent for Format and no spacing for Minify. When it fails, a small scanner written to the RFC 8259 grammar walks the same text to find the first offending character, because native error messages differ from browser to browser.

Take this input with **Sort keys** on and Format set to 2 spaces:

`{"sku":"TT-90","tags":["b","a"],"stock":{"qty":12,"bin":"D4"}}`

The parse yields an object. The recursive sort reorders the top-level keys to `sku`, `stock`, `tags`, and reorders `stock`'s members to `bin`, `qty`, but leaves the `tags` array as `["b","a"]` because element order there is meaningful. Serialising with two-space indent gives:

```json
{
  "sku": "TT-90",
  "stock": {
    "bin": "D4",
    "qty": 12
  },
  "tags": [
    "b",
    "a"
  ]
}
```

The stats reflect the parsed value, not the text: Object keys reads 5 (three at the top level plus two inside `stock`), Max depth reads 2, and Size is the UTF-8 byte length of the output. Now delete the closing quote after `D4`. The scanner reaches the end of the input still inside that string, so the message reads "line 1, column 57: This string is never closed", pointing at the opening quote of `"D4`.

The tree view never builds the whole document at once. The worker keeps the parsed value and the page asks it for one branch at a time, so only the rows you can see exist on the page.

## Use cases & limitations

A minified webhook payload printed on one endless line is unreadable; Format turns it back into something you can scan and diff. Reach for this when you are debugging an API response, tidying a hand-edited config file, normalising a test fixture so its key order is stable, or digging through a large export in the tree. Pairing it with [Text Diff](/tools/text-diff/) is a common move: format two responses the same way, then compare them line by line. If the JSON is a token payload rather than plain data, the [JWT Decoder](/tools/jwt-decoder/) splits and decodes it for you.

The honest limitation is that this is a strict parser, not a repair tool. It will not guess your intent, close a missing bracket, or strip a stray trailing comma. It reports the first grammar error and stops, so broken input is fixed one error at a time by hand. JSON with comments (JSONC, as in VS Code settings) is rejected for the same reason.

## Privacy note

JSON routinely carries access tokens, personal details and internal identifiers, so where it goes matters. Every step here (reading a file, parsing, sorting, serialising, counting bytes) runs inside your tab, and the worker is part of the same page, not a server. None of your JSON goes into a request, nothing is stored, and the download is generated locally from the text already on screen. Open your browser's network tab and format a document: page assets and ad calls show up there, but your data never does.
