---
name: XML to JSON Converter
title: "XML to JSON Converter, plus JSON to XML | PrivacyKit"
description: "Convert XML to JSON and JSON back to XML in your browser using clear rules, with attributes as @keys, text as #text and repeated elements as arrays."
category: text
keywords:
  - xml to json
  - json to xml
  - convert xml to json
  - xml to json converter
  - xml2json
  - json to xml converter
  - xml attributes to json
  - parse xml to json online
icon: arrows-exchange
related:
  - xml-formatter
  - json-formatter
  - json-to-yaml
  - json-to-csv
  - text-diff
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How are XML attributes shown in the JSON?"
    a: >-
      XML attributes become JSON keys with an `@` prefix, listed before the
      element's children in the order they appear in the tag. So
      `<loan id="L-5520" overdue="false">` turns into an object starting
      `"@id": "L-5520", "@overdue": "false"`. When an element has attributes
      and text, the text moves to a `#text` key beside them, because a JSON
      value cannot be a string and an object at once.
  - q: "Why is one child element an object but two of them an array?"
    a: >-
      A child element converts to a plain value when it appears once and to
      an array only when the same name repeats, which keeps the JSON short
      but means the shape depends on the data. A feed with one `<item>` gives
      `"item": {…}`, and with two gives `"item": [{…}, {…}]`. Code reading the
      result then has to handle both. Tick **Always use arrays for child
      elements** to make every child an array, even a single one.
  - q: "Why are numbers in quotes in the JSON output?"
    a: >-
      Numbers stay as strings by default because XML text has no data types:
      `<qty>12</qty>` holds the characters 1 and 2, and only a schema could
      say they mean a number. **Detect numbers and booleans** turns `"12"`
      into `12` and `"true"` into `true`. Values that would change are left
      alone: `007` keeps its leading zeros, and integers above 2⁵³ (about
      9.0 × 10¹⁵) stay strings so no digits are lost. A decimal such as
      `3.50` does become `3.5`.
  - q: "Can converting XML to JSON and back give me the same file?"
    a: >-
      Converting XML to JSON and back preserves the data but not the exact
      document. Comments, processing instructions and the XML declaration are
      dropped, CDATA becomes ordinary text, surrounding whitespace in text is
      trimmed, and in mixed content the text pieces lose their position
      between child elements. Element and attribute names, values and the
      nesting all survive the round trip.
  - q: "How does JSON to XML handle arrays and the root element?"
    a: >-
      A JSON array becomes repeated elements named after its key, so
      `"tag": ["a", "b"]` writes `<tag>a</tag><tag>b</tag>`. XML needs a
      single root element: if the JSON is an object with exactly one key,
      that key becomes the root; otherwise everything is wrapped in the
      **Root element** name, `root` by default. An array nested directly in
      another array has no key to name it, so its entries become `<item>`
      elements, a name you can change.
  - q: "What happens to JSON keys that are not valid XML names?"
    a: >-
      JSON keys that are not valid XML names are renamed, and the tool tells
      you which. An XML name cannot contain spaces or most punctuation, and
      cannot start with a digit, a hyphen or a full stop, so `first name`
      becomes `first_name` and `2fa` becomes `_2fa`. Values are never changed,
      only escaped: `&`, `<` and `>` in text become `&amp;`, `&lt;` and `&gt;`.
  - q: "Are XML namespaces kept?"
    a: >-
      XML namespaces are kept as they are written: a prefixed element such as
      `soap:Envelope` keeps its prefix in the JSON key, and each `xmlns`
      declaration becomes an attribute key like `@xmlns:soap`. Converting the
      JSON back to XML writes those declarations out again, so the namespaced
      document stays valid.
---

## How to use

1. Paste XML into the input box, or press **Sample** for a library loans record. The JSON appears below as you type.
2. Tick **Always use arrays for child elements** if your code expects a fixed shape, and **Detect numbers and booleans** if you want `12` rather than `"12"`.
3. Pick the **Output indentation**: 2 spaces, 4 spaces, or none for a single line.
4. To go the other way, press **Swap (JSON to XML)**. The current result moves into the input, the labels change, and options for the root element, array item name and XML declaration appear.
5. Grab the output with **Copy**, or save it with **Download** (the file is `converted.json` or `converted.xml`, matching the direction). Inputs over 300,000 characters wait for the **Convert** button instead of converting on every keystroke.

## How it works

XML and JSON do not describe data the same way, so the converter parses the input properly and maps it with a fixed set of rules rather than rewriting text. XML is read by the browser's own `DOMParser`, which enforces the well-formedness rules of the [XML 1.0 specification](https://www.w3.org/TR/xml/) and reports the line and column of the first error. JSON is read with `JSON.parse`, which follows [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259).

| XML | JSON |
|---|---|
| `<due>2026-04-02</due>` | `"due": "2026-04-02"` |
| `<copy id="C9"/>` | `"copy": {"@id": "C9"}` |
| `<fine currency="AUD">3.50</fine>` | `"fine": {"@currency": "AUD", "#text": "3.50"}` |
| `<shelf/>` or `<shelf></shelf>` | `"shelf": ""` |
| Two `<loan>` siblings | `"loan": [{…}, {…}]` |
| `<p>Ring <b>now</b> please</p>` | `"p": {"#text": ["Ring", "please"], "b": "now"}` |
| `<![CDATA[a < b]]>` | `"a < b"` |
| `<!-- reviewed -->` | left out |

Here is the second loan from the sample:

```xml
<loan id="L-5521" overdue="true">
  <title lang="fr">Le Petit Prince</title>
  <fine currency="AUD">3.50</fine>
</loan>
```

The walk starts at `loan`. Its two attributes become `"@id": "L-5521"` and `"@overdue": "true"`. `title` has an attribute, so its text goes under `#text`: `{"@lang": "fr", "#text": "Le Petit Prince"}`. `fine` follows the same pattern. Because the sample holds two `loan` elements, `loan` becomes an array of two objects. With **Detect numbers and booleans** on, `"true"` becomes `true` and `"3.50"` becomes `3.5`, while the date stays a string because it is not a plain number.

JSON to XML runs the same table backwards: `@` keys become attributes, `#text` becomes the element's text, arrays repeat the element, and `null` or `""` writes an empty element such as `<shelf/>`.

## Use cases & limitations

Common jobs include feeding an RSS feed, a SOAP response or a legacy config file into JavaScript code that expects JSON; turning a JSON fixture into XML for a service that only accepts XML; and checking what a parser library will produce before writing the code. To tidy the XML itself without converting it, use the [XML formatter](/tools/xml-formatter/); for JSON headed into a YAML file, the [JSON to YAML converter](/tools/json-to-yaml/) is the closer match.

The mapping is a convention, not a standard. Other libraries use `_attributes`, `$` or `-` prefixes, so match your consumer's convention before relying on the output. Mixed content such as XHTML paragraphs converts, but the positions of text between child elements are lost. Schemas are not consulted, so types are only guessed when you tick the detection option.

## Privacy note

Parsing and mapping run in this tab with built-in browser functions and a few hundred lines of this site's script. The documents you paste are never sent anywhere, and the download is built from memory.
