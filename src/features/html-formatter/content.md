---
name: HTML Formatter & Minifier
title: 'HTML Formatter: Beautify or Minify HTML Online | PrivacyKit'
description: HTML formatter that re-indents messy markup or minifies it, while pre, textarea, script and style content stays byte for byte. Runs in your browser, no upload.
category: developer
keywords:
  - html formatter
  - html beautifier
  - format html
  - html minifier
  - minify html
  - html prettifier
  - indent html
  - html pretty print
  - unminify html
icon: file-type-html
related:
  - css-minifier
  - html-entities
  - markdown-preview
  - json-formatter
  - text-diff
  - chmod-calculator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "Does formatting HTML change how the page looks?"
    a: >-
      Formatting HTML leaves the rendered page unchanged in normal use,
      because this formatter only adds line breaks where the source already
      had whitespace or where browsers ignore it, such as between block
      elements. Inline neighbours like `<b>bold</b><i>italic</i>` are never
      split apart. The exception is CSS that makes whitespace visible:
      `white-space: pre` on an ordinary element, or `display: inline-block`
      list items, can show the new line breaks as gaps.
  - q: "What is the difference between an HTML formatter and an HTML minifier?"
    a: >-
      An HTML formatter adds indentation and line breaks so people can read
      the structure; an HTML minifier removes them so the file is smaller to
      send. Both keep the same elements, attributes and text. Format markup
      you are going to edit or review, and minify only the copy you deploy,
      ideally as a build step so the readable version stays the one in your
      repository.
  - q: "Why are pre, textarea, script and style left exactly as they are?"
    a: >-
      Whitespace inside `<pre>` and `<textarea>` is the content itself, so
      re-indenting it would change what users see or submit. Script and style
      blocks are other languages with their own rules, where a moved line
      break can change meaning (JavaScript's automatic semicolon insertion is
      the classic case). The tool copies all four byte for byte, including the
      indentation inside them. Use the [CSS minifier](/tools/css-minifier/)
      for the stylesheet separately.
  - q: "How much smaller does minified HTML get?"
    a: >-
      Minified HTML is usually 10 to 25 percent smaller than indented HTML,
      but far less once the server compresses it. This site's About page,
      formatted with 2-space indents, is 15,920 bytes and minifies to 13,512
      (15.1 percent less); removing safe attribute quotes takes it to 13,196.
      After gzip the saving is only 5,525 to 5,259 bytes, about 5 percent,
      because compression already handles repeated whitespace well.
  - q: "Why does the formatter say a tag is never closed?"
    a: >-
      The never-closed warning means an element such as `<div>` or `<span>`
      has no end tag, so the browser guessed where it ends. That is different
      from `<li>`, `<p>`, `<td>`, `<tr>` and `<option>`, whose end tags HTML
      makes optional: the formatter closes those where a browser would and
      says nothing. It also flags `<div/>`, which looks self-closing but is
      treated by HTML as an opening tag.
  - q: "Is it safe to remove quotes from HTML attributes?"
    a: >-
      Removing attribute quotes is valid HTML when the value has no spaces,
      quotes, `=`, `<`, `>` or backticks, so `class=card` parses exactly like
      `class="card"`. The option is off by default because the gain is small
      (about 2 percent before compression) and because XHTML, XML-based SVG
      files and some template tools require quoted values. Values that would
      be ambiguous keep their quotes either way.
---

An HTML formatter takes markup that arrived as one dense line, or was indented by five different people, and lays it out so the nesting is visible again. Switch to Minify and it does the opposite, stripping the indentation and comments for the copy you ship.

## How to use

1. Choose **Format (beautify)** or **Minify** at the top.
2. Paste your HTML, press **Open file** to load an `.html` file, or press **Sample** to see what the tool does with a small page.
3. For formatting, pick the indent (2 spaces, 4 spaces or a tab), the line width text wraps at, and how attributes are handled: wrapped only when a tag gets too long, one per line, or always kept on one line.
4. For minifying, decide whether to remove comments (conditional comments for old Internet Explorer are always kept) and whether to drop attribute quotes where that is safe.
5. Read any warnings under the options, then copy the result or download it. Documents over 300 KB are processed when you press the button rather than on every keystroke.

## How it works

The formatter parses your HTML into a tree with its own tokenizer, then prints that tree again with new whitespace. It is a text-processing parser, not the browser's, so nothing in your markup is loaded or run.

Two rules from the [WHATWG HTML standard](https://html.spec.whatwg.org/multipage/syntax.html#optional-tags) shape the tree. Elements such as `<li>`, `<p>` and `<td>` may omit their end tags, so a new `<li>` closes the previous one exactly as a browser would. And whitespace between block-level elements is not rendered, while whitespace inside a run of text is collapsed to a single space, so line breaks can safely go between blocks or replace a space that already exists, and nowhere else.

Take this one-line recipe card:

```html
<article class="recipe"><h2>Damper</h2><ul><li>3 cups self-raising flour<li>1 cup milk</ul>
<p>Bake at <b>200 °C</b> for 30 minutes,   then tap the base: it should sound hollow.</p></article>
```

Formatted at an 80-character width it becomes:

```html
<article class="recipe">
  <h2>Damper</h2>
  <ul>
    <li>3 cups self-raising flour
    <li>1 cup milk
  </ul>
  <p>
    Bake at <b>200 °C</b> for 30 minutes, then tap the base: it should sound
    hollow.
  </p>
</article>
```

The two `<li>` items are recognised as siblings even without `</li>`, and no end tags are invented. The triple space after "minutes," collapses to one, which a browser would do anyway, and the paragraph wraps at a space rather than in the middle of `<b>`.

| Content | Format | Minify |
|---|---|---|
| Block elements (`div`, `p`, `li`, `table`) | One per line, indented | Whitespace between them removed |
| Inline elements (`a`, `b`, `span`, `img`) | Stay in the text flow | Spaces collapsed to one |
| `pre`, `textarea`, `script`, `style` | Copied exactly | Copied exactly |
| Inline `<svg>` | Child shapes indented | Whitespace between shapes removed |
| Comments | Kept | Removed, except conditional comments |

## Use cases & limitations

Reach for it when view-source shows a single 40,000-character line, when a CMS export arrives with no indentation, before comparing two versions of a template in the [text diff tool](/tools/text-diff/), or to minify a static page that has no build pipeline. Entities such as `&amp;` and `&nbsp;` pass through as written; the [HTML entity encoder](/tools/html-entities/) converts them if you need to.

The parser follows HTML rules, not the syntax of template languages. `<?php ... ?>` blocks are kept intact and `{{ }}` placeholders are ordinary text, but Vue, Angular or JSX markup that breaks HTML's own rules may come out oddly. Badly nested tags such as `<b><i>text</b></i>` are reported, but browsers repair them in ways that depend on the surrounding whitespace, so the formatted version can be repaired slightly differently. Script and style contents are not reformatted or minified.
