---
name: CSS Minifier & Beautifier
title: 'CSS Minifier & Beautifier: Compress or Format CSS | PrivacyKit'
description: CSS minifier and beautifier in one. Shrink a stylesheet or expand minified CSS into readable rules, with strings, url() and calc() left intact. Runs locally.
category: developer
keywords:
  - css minifier
  - minify css
  - css compressor
  - compress css
  - css beautifier
  - css formatter
  - unminify css
  - format css online
  - css pretty print
icon: file-type-css
related:
  - html-formatter
  - html-to-jsx
  - json-formatter
  - sql-formatter
  - color-converter
  - contrast-checker
  - text-diff
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "Is it safe to minify CSS?"
    a: >-
      Minifying CSS is safe when the minifier removes only what the CSS
      grammar ignores, and that is the line this tool holds. It deletes
      comments and the whitespace that cannot separate two tokens, shortens
      colours and zero lengths only where the value means exactly the same,
      and leaves selectors, property order and every string untouched. During
      development each rule was checked by feeding real stylesheets to
      Chrome's CSS parser before and after and comparing the parsed rules.
  - q: "How much smaller does minified CSS get?"
    a: >-
      Minified CSS is typically 15 to 30 percent smaller than hand-written CSS,
      depending on how much of the file is comments and indentation. Mozilla's
      pdf.js viewer stylesheet drops from 168,800 to 123,730 bytes here, 26.7
      percent. After gzip the gap narrows, from 25,694 to 20,740 bytes (19.3
      percent), because compression already squeezes out repeated whitespace.
      Already-minified files from a build tool barely change.
  - q: "Why are /*! comments kept when everything else is removed?"
    a: >-
      Comments that start with `/*!` are the long-standing convention for
      text that must survive minification, usually a licence or copyright
      notice that an open-source licence such as MIT requires you to keep with
      the code. The tool keeps them by default; untick **Keep /\*! licence
      comments** if you are sure you may drop them.
  - q: "Why doesn't the minifier change 0px inside calc()?"
    a: >-
      A zero without a unit inside `calc()` is a number, not a length, and
      `calc(0 + 1em)` is invalid because CSS cannot add a number to a length.
      The tool therefore shortens `0px` to `0` only at the top level of a
      value, never inside a function. It also leaves `flex`, `font`,
      `line-height` and custom properties alone, since a bare 0 changes meaning
      there.
  - q: "How do I unminify CSS?"
    a: >-
      To unminify CSS, switch to **Beautify**, paste the minified file and
      pick an indent of 2 spaces, 4 spaces or a tab. Each rule goes onto its
      own lines with one declaration per line and every selector in a list on
      its own line. Beautifying restores layout only: comments the minifier
      removed are gone for good, and colours stay in their shortened form.
  - q: "Can I minify Sass or Less files with this tool?"
    a: >-
      Sass and Less have to be compiled to plain CSS before this tool can
      minify them. Their `//` line comments are not valid CSS, and collapsing
      the newline that ends one would comment out the code after it, so the
      tool warns when it sees `//` comments or `$variables`. Run `sass` or
      `lessc` first, then minify the output.
---

A CSS minifier removes the bytes a browser never needs, such as comments, indentation and the last semicolon before each `}`, so the same rules arrive in a smaller file. This one also works in reverse: switch to Beautify and a one-line production bundle opens up into indented, readable rules.

## How to use

1. Pick **Minify** or **Beautify** at the top.
2. Paste your stylesheet, press **Open file** to load a `.css` file from disk, or press **Sample** to try a small example first.
3. For minifying, choose which optional rewrites to apply: shortening colours, dropping units on zero, and keeping `/*!` licence comments. For beautifying, choose the indent.
4. The output updates as you type. Stylesheets over 200 KB wait for you to press the button, so typing stays responsive.
5. Copy the result, or download it as `name.min.css` (minified) or `name.css` (beautified). The stats show the size before and after, the percentage saved, and the gzipped size of the output.

## How it works

The minifier splits your CSS into tokens following the rules of the [CSS Syntax Module Level 3](https://www.w3.org/TR/css-syntax-3/), then decides token by token which whitespace can go. Strings, comments, unquoted `url()` bodies and escapes such as Tailwind's `.md\:flex` are read as single tokens, so a `;` or `/*` inside them is never mistaken for syntax.

Whitespace is only removed where it cannot change meaning. Around `{`, `}`, `;` and commas it always goes, as it does around the colon between a property and its value. In selectors, the space in `.card :hover` is a descendant combinator and stays, while spaces around `>`, `+` and `~` go. In values, the spaces in `calc(100% - 2rem)` stay because CSS requires them around `+` and `-`.

Here is a rule as someone might write it, 140 bytes:

```css
.pill-nav > a:hover,
.pill-nav > a:focus-visible {
  color: #0055ff;   /* brand blue */
  padding: 0px 12px;
  border: 1px solid #CCCCCC;
}
```

After minifying it is 92 bytes, 34 percent smaller:

```css
.pill-nav>a:hover,.pill-nav>a:focus-visible{color:#05f;padding:0 12px;border:1px solid #ccc}
```

The comment is gone, `#0055ff` became `#05f` because each pair of hex digits repeats, `0px` became `0`, and the final semicolon was dropped. Custom properties such as `--brand: #3366ff` keep their value exactly as written, because a custom property is raw text until `var()` uses it.

| Change | Applied | Never applied |
|---|---|---|
| Remove comments | Everywhere except `/*! ... */` | Inside strings and `url()` |
| Collapse whitespace | Between tokens that stay distinct | Descendant selectors, `calc()` operators |
| `#aabbcc` to `#abc` | In property values | ID selectors, custom properties, old IE filters |
| `0px` to `0` | Top level of a value | Inside functions, `flex`, `font`, custom properties |
| Drop final `;` | Before every `}` | Statements such as `@import` |

## Use cases & limitations

Use it to shrink a hand-written stylesheet for a small site with no build step, to check what a third-party file contains, or to beautify a minified bundle before reading it or comparing two versions in the [text diff tool](/tools/text-diff/). For JSON or SQL, the [JSON formatter](/tools/json-formatter/) does the same tidy-up job.

The minifier is deliberately conservative. It does not merge duplicate rules, rewrite `margin-top`, `margin-right` and friends into one shorthand, remove rules no page uses, or change `0.5` to `.5`, so a build tool like Lightning CSS or cssnano will still win a few more percent on a large codebase. Its whitespace and comment rules apply to valid CSS; a stray `;` between rules is removed with a warning, whereas a browser would silently discard the rule after it. Everything runs on this page, so private stylesheets are never sent anywhere.
