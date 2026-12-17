---
name: HTML to JSX Converter
title: 'HTML to JSX Converter: Paste HTML, Get React JSX | PrivacyKit'
description: HTML to JSX converter for React. Turns class into className, inline styles into objects and onclick into onClick, and camelCases SVG attributes, all in your browser.
category: developer
keywords:
  - html to jsx
  - html to jsx converter
  - convert html to jsx
  - html to react
  - html to react component
  - svg to jsx
  - class to classname
  - inline style to react style object
  - jsx converter
icon: file-type-jsx
related:
  - html-formatter
  - css-minifier
  - json-formatter
  - html-entities
  - regex-tester
  - text-diff
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "Why does JSX use className instead of class?"
    a: >-
      JSX uses `className` because JSX compiles to JavaScript object
      properties, and React names its props after the DOM properties
      (`element.className`, `element.htmlFor`) rather than the HTML attribute
      names. `class` and `for` are also reserved words in JavaScript. React
      warns "Invalid DOM property `class`" when it meets the HTML spelling,
      so the converter renames both everywhere, including on SVG elements.
  - q: "How do I turn an inline style string into a React style object?"
    a: >-
      A React style object uses camelCased property names and JavaScript
      values, so `style="margin-top: 10px; z-index: 5"` becomes
      `style={{ marginTop: 10, zIndex: 5 }}`. Pixel values become plain
      numbers because React appends px itself, except on unitless properties
      such as `lineHeight` and `opacity`, where `20px` must stay a string.
      Vendor prefixes become `WebkitTransition` or `msTransform`, and custom
      properties stay quoted, as in `'--gap': '4px'`.
  - q: "What does {' '} mean in converted JSX?"
    a: >-
      The `{' '}` expression in converted JSX is an explicit space. JSX drops
      whitespace that contains a line break when it sits next to a tag, so
      `<label>Email</label>` and `<input />` on separate lines would render
      with no gap, while HTML would show one. Whenever the converter has to
      break a line at such a space, it writes the space out as `{' '}` so the
      React output spaces the elements exactly as the browser did.
  - q: "Why did my onclick attribute become an arrow function?"
    a: >-
      React event props such as `onClick` need a function, and React ignores
      a string handler with a warning. The converter therefore wraps the
      original code: `onclick="save(); return false;"` becomes
      `onClick={(event) => { save(); return false; }}`. Code that uses `this`
      gets a warning, because in React the element is `event.currentTarget`.
      Wrapping keeps the code runnable; moving it into a named handler is the
      better long-term fix.
  - q: "Can this tool convert SVG to JSX?"
    a: >-
      This converter handles inline SVG, and SVG is where most of the renaming
      happens. Hyphenated attributes become camelCase (`stroke-width` to
      `strokeWidth`, `fill-rule` to `fillRule`), namespaced ones lose their
      colon (`xlink:href` to `xlinkHref`, `xmlns:xlink` to `xmlnsXlink`), and
      each shape goes on its own line. Attributes the HTML parser already
      camelCases, such as `viewBox`, are left as they are.
  - q: "Is it safe to paste HTML that contains scripts?"
    a: >-
      Pasting HTML with scripts is safe here, because the markup is parsed
      into an inert `<template>` element (or `DOMParser` for a whole page),
      where scripts never run, event handlers never fire and images are never
      requested. Script contents come out as a string inside
      `dangerouslySetInnerHTML`, with a warning that React does not execute
      scripts it renders in the browser.
  - q: "Why did the converter add a tbody to my table?"
    a: >-
      The converter adds `<tbody>` because the browser's HTML parser inserts
      one whenever a table's rows sit directly inside `<table>`, and the
      converter works from that parsed tree. React needs the same structure:
      it warns that `<tr>` cannot be a child of `<table>`. Other repairs a
      browser makes, such as closing a `<p>` before a `<div>`, show up in the
      JSX the same way.
---

An HTML to JSX converter saves the tedious part of moving markup into a React component: renaming `class` and `for`, rewriting every inline style as an object, self-closing void elements and camelCasing SVG attributes. Paste a snippet from a design, a template or an old page, and copy JSX that compiles.

## How to use

1. Paste HTML into the top box, or press **Sample** to see a small signup form converted.
2. Choose the indent, and whether HTML comments should become `{/* */}` comments or be dropped.
3. Tick **Wrap in a component** and give it a name (it must start with a capital letter) to get a ready-to-export function instead of bare JSX.
4. Read the notes under the options. They flag anything the converter had to change in meaning, such as a dropped `!important` or a handler that uses `this`.
5. Copy the JSX or download it as a `.jsx` file. Large pastes over about 200 KB wait for **Convert to JSX** rather than converting on every keystroke.

## How it works

The converter parses your HTML with the browser's own parser into an inert [template element](https://html.spec.whatwg.org/multipage/scripting.html#the-template-element), then walks the resulting tree and prints each node as JSX. Using the real parser means the element tree matches what a browser would build, including implied end tags and SVG's camelCased names such as `linearGradient`.

| HTML | JSX |
|---|---|
| `class="card"`, `for="email"` | `className="card"`, `htmlFor="email"` |
| `tabindex`, `maxlength`, `readonly` | `tabIndex`, `maxLength`, `readOnly` |
| `style="margin-top: 10px"` | `style={{ marginTop: 10 }}` |
| `onclick="go()"` | `onClick={(event) => { go(); }}` |
| `<br>`, `<img src="a.png">` | `<br />`, `<img src="a.png" />` |
| `value` and `checked` on inputs | `defaultValue`, `defaultChecked` |
| `stroke-width`, `xlink:href` | `strokeWidth`, `xlinkHref` |
| `<!-- note -->` | `{/* note */}` |
| several top-level elements | wrapped in `<>...</>` |

A worked example. This fragment:

```html
<div class="tile" style="padding: 12px; opacity: .8"><label for="qty">Qty</label>
<input id="qty" value="3" readonly></div>
```

converts to:

```jsx
<div className="tile" style={{ padding: 12, opacity: 0.8 }}>
  <label htmlFor="qty">Qty</label> <input id="qty" defaultValue="3" readOnly />
</div>
```

`12px` became the number 12 because React adds the unit back, while `.8` stayed unitless because opacity takes a plain number. The newline between the label and the input became a single space on one line, since HTML renders that gap and JSX would otherwise drop it. The `value` attribute became `defaultValue`, because in React `value` makes a controlled input that cannot be typed into without an `onChange` handler.

## Use cases & limitations

Use it when porting a static page or an email template to React, dropping an icon's SVG into a component, or copying a snippet from documentation written for plain HTML. To tidy the HTML before converting, run it through the [HTML formatter](/tools/html-formatter/) first.

The converter rewrites syntax, not behaviour. Inline handlers are wrapped rather than turned into proper React state, and framework attributes that are not valid JSX names, such as Alpine's `@click` or Vue's `:class`, are dropped with a note. Inline `<script>` blocks are kept as strings but will not run. Because the input is parsed as HTML, template placeholders like `{{ name }}` arrive as text and are escaped as `{'{'}`.
