---
name: XML Formatter & Validator
title: "XML Formatter & Validator: Pretty Print XML | PrivacyKit"
description: Pretty-print, minify and check XML in your browser. Choose spaces or tabs, keep comments and CDATA intact, and see any parser error with its line and column.
category: developer
keywords:
  - xml formatter
  - xml validator
  - xml beautifier
  - pretty print xml
  - xml minifier
  - format xml online
  - xml syntax checker
  - xml lint
  - check xml well formed
  - indent xml
icon: file-type-xml
related:
  - xml-to-json
  - json-formatter
  - json-to-yaml
  - html-entities
  - text-diff
  - sql-formatter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I find where the error is in my XML?"
    a: >-
      The validator reports the line and column at which the browser's XML
      parser gave up, prints that line with a caret under the column, and
      selects the line in the input box. The parser notices most mistakes one
      token late, so the caret usually sits just after the culprit: for a
      mismatched end tag such as `</titel>`, it lands on the character after
      the closing `>`. Only the first error is reported, because an XML parser
      is required to stop at the first fatal error.
  - q: "What is the difference between well-formed and valid XML?"
    a: >-
      Well-formed XML follows the syntax rules of the XML 1.0 specification:
      one root element, every tag closed and correctly nested, attribute
      values quoted, and `&` and `<` escaped in text. Valid XML is well-formed
      and also conforms to a schema, such as a DTD or an XSD file. This tool
      checks well-formedness only. It does not load a schema, so a document
      with a misspelt element name passes here as long as its syntax is sound.
  - q: "Why does my XML say the entity nbsp is not defined?"
    a: >-
      XML predefines only five named entities: `&lt;`, `&gt;`, `&amp;`,
      `&quot;` and `&apos;`. Names like `&nbsp;`, `&copy;` and `&mdash;` come
      from HTML, so an XML parser rejects them unless the document declares
      them in a DOCTYPE. Replace each one with its numeric character
      reference instead: `&#160;` for a non-breaking space, `&#169;` for ©.
  - q: "Does formatting change my XML data?"
    a: >-
      Formatting XML changes only the whitespace between tags in elements
      that contain nothing but other elements. Text, attribute values, entity
      references, CDATA sections and comments are copied byte for byte.
      Elements that mix text with child elements, such as `<p>Call <b>now</b></p>`,
      stay on one line, and so does anything under `xml:space="preserve"`,
      because a new line break there would add a space to the text itself.
  - q: "Are comments and CDATA sections kept?"
    a: >-
      Comments and CDATA sections are kept by default, in both Format and
      Minify. CDATA content is never re-indented or escaped, so a script or a
      fragment of HTML inside `<![CDATA[ … ]]>` comes out exactly as it went
      in. Tick **Remove comments** if you want them gone; processing
      instructions such as `<?xml-stylesheet … ?>` are always kept.
  - q: "Can it handle a large XML file?"
    a: >-
      A 5 MB file with about 113,000 elements formats without freezing the
      page. The browser's parser checks it in roughly a fifth of a second,
      then the re-indenting runs in a background worker thread. Drawing
      megabytes of text in a text box is what usually locks a page up, so
      past 500 KB the input and output boxes show a preview while Copy and
      Download carry the complete document. Files over 50 MB are refused.
  - q: "Why does it say the XML declaration is only allowed at the start?"
    a: >-
      The `<?xml version="1.0"?>` declaration must be the very first thing in
      a document, with nothing before it: not a blank line, a space or a
      comment. Copying XML out of a log or an email often drags a leading
      newline along. Delete everything before `<?xml` and the error goes
      away; a byte order mark at the start of a file is fine and is ignored.
---

## How to use

1. Paste XML into **XML input**, drop a file onto the box, or press **Open file**. A file is decoded using the encoding its declaration names, then formatted straight away. **Sample** loads a tide-gauge record to try things on.
2. Choose **Indentation**: 2 spaces, 4 spaces or a tab per level.
3. **Format** indents one tag per line, **Minify** squeezes out the layout whitespace, and **Validate** only confirms the document is well-formed, leaving the output box alone. Ctrl/Cmd+Enter in the input also formats.
4. If the parser finds a problem, read the line and column under the buttons. The offending line is selected in the input and shown with a caret, and common mistakes get a plain-English explanation.
5. **Copy** the result or **Download** it. The stats count elements, attributes and nesting depth.

## How it works

The XML formatter checks the document with the browser's own XML parser, then re-indents it with a tokeniser that copies everything except layout whitespace. The check uses `DOMParser` in `application/xml` mode, the same engine that loads RSS feeds and SVG files, and it applies the well-formedness rules of the [W3C XML 1.0 specification](https://www.w3.org/TR/xml/). If the parser reports an error, nothing is reformatted.

Formatting does not round-trip through the DOM, which would rewrite entity references and quoting. Instead the text is split into tags, text, comments, CDATA sections and declarations, and only whitespace-only text between elements is replaced. Take this one-line invoice:

`<invoice no="INV-3381"><line sku="KB-20" qty="2"/><memo>Deliver to <b>dock 4</b></memo></invoice>`

With 2 spaces it becomes:

```xml
<invoice no="INV-3381">
  <line sku="KB-20" qty="2"/>
  <memo>Deliver to <b>dock 4</b></memo>
</invoice>
```

`invoice` contains only elements, so each child moves to its own line. `memo` mixes text with an element, so it stays intact: a line break before `<b>` would turn "Deliver to dock 4" into text with an extra newline in it. The stats read 4 elements, 3 attributes and a depth of 3. Minify reverses the layout exactly, giving back the original line.

| Part of the document | Format | Minify |
|---|---|---|
| Whitespace between child elements | Re-indented | Removed |
| Text, mixed content, `xml:space="preserve"` | Unchanged | Unchanged |
| Comments | Kept, unless removed | Kept, unless removed |
| CDATA, DOCTYPE, processing instructions | Byte for byte | Byte for byte |
| Spacing inside a tag | One space between attributes | One space between attributes |
| Line endings | CRLF becomes LF | CRLF becomes LF |

## Use cases & limitations

Typical jobs: reading a SOAP response that arrived as one 40,000-character line, tidying an Android layout or a Maven `pom.xml` before a review, shrinking an SVG for inlining, or finding why a sitemap or RSS feed fails to load. If you work in JSON instead, the [JSON formatter](/tools/json-formatter/) does the same job for that format, and [Text Diff](/tools/text-diff/) compares two formatted versions line by line.

The limits are deliberate. This is a well-formedness check, not schema validation: no DTD or XSD is fetched, so required elements and data types are not verified. Only the first error is reported. Output is UTF-8, so a declaration naming another encoding needs updating before you save, and the tool reminds you when that happens. Long attribute lists stay on one line rather than wrapping one attribute per line.

## Privacy note

The XML never leaves the tab. Parsing uses the browser's built-in `DOMParser`; the indenting runs in a Web Worker started from this site's own script. Files you open are read with the File API in memory, and downloads are generated locally.
