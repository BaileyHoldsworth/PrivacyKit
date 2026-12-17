---
name: Box Shadow Generator
title: 'Box Shadow Generator: CSS Shadows with Layers | PrivacyKit'
description: Box shadow generator for CSS. Stack layers, set offset, blur, spread, colour and inset, preview them on a card you can resize, and copy the box-shadow code.
category: math
keywords:
  - box shadow generator
  - css box shadow
  - box-shadow generator
  - css shadow generator
  - layered box shadow
  - neumorphism generator
  - inset box shadow
  - drop shadow css
  - tailwind shadow
icon: shadow
related:
  - css-gradient-generator
  - color-converter
  - contrast-checker
  - px-to-rem-converter
  - tint-shade-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What do the values in box-shadow mean?"
    a: >-
      The box-shadow values are, in order, the horizontal offset, the
      vertical offset, the blur radius, the spread and the colour, with an
      optional `inset` keyword at the front. In `0 10px 15px -3px
      rgba(0, 0, 0, 0.12)` the shadow moves 10px down, blurs over 15px and
      shrinks 3px on every side before blurring. Blur and spread are
      optional and default to 0, which gives a hard-edged copy of the box.
  - q: "How do I add more than one shadow to an element?"
    a: >-
      Multiple box shadows go in one `box-shadow` declaration, separated by
      commas, and the first one listed is painted on top. Writing a second
      `box-shadow` rule replaces the first instead of adding to it. Layering
      four or five faint shadows with doubling offsets and blur, as the
      Layered preset does, looks more like real light than one large dark
      shadow.
  - q: "What is the difference between box-shadow and filter: drop-shadow?"
    a: >-
      Box-shadow always follows the element's rectangular border box and its
      rounded corners, while `filter: drop-shadow()` follows the visible
      pixels, so it hugs the outline of a transparent PNG, an SVG icon or a
      clipped shape. Drop-shadow has no spread value and no inset version,
      and only one shadow per function, so box-shadow is the better fit for
      cards, buttons and panels.
  - q: "How do I put a shadow on only one side of a box?"
    a: >-
      A one-sided box shadow comes from a negative spread that cancels the
      blur on the other three sides. For a shadow only along the bottom,
      use `0 8px 6px -6px`: the -6px spread pulls the shadow in by as much
      as the blur pushes it out, so only the 8px downward offset shows. Swap
      the offset to the x value for a shadow on the left or right edge.
  - q: "What does inset do in a CSS box shadow?"
    a: >-
      The inset keyword draws the shadow inside the box instead of outside,
      as if the box were pressed into the page. Offsets work in reverse
      visually: `inset 0 2px 4px` darkens the top inner edge, because the
      shadow is cast from a frame around the box. Inset shadows are painted
      above the background but below the content, so on an `<img>` the
      picture covers them.
  - q: "How do I make a neumorphism shadow in CSS?"
    a: >-
      A neumorphism shadow pairs a darker shadow offset down and right with
      a lighter one offset up and left, on a card that is the same colour as
      the page. The Neumorphic preset uses `9px 9px 16px` in a blue-grey at
      60% and `-9px -9px 16px` in white at 50% on `#e0e5ec`. The effect
      relies on very low contrast, so check that buttons styled this way
      still meet the 3:1 contrast that WCAG asks of interface components.
  - q: "Does box-shadow affect layout or slow a page down?"
    a: >-
      A box shadow never affects layout, because it takes up no space and
      doesn't move neighbouring elements, but it can overlap them. Large blur
      values cost paint time, mostly when the shadow is animated or sits on
      many elements that scroll. To animate a hover lift, fade in a second
      shadow on a pseudo-element with `opacity` instead of animating
      `box-shadow` itself.
---

## How to use

1. Start from a preset (**Subtle**, **Elevated**, **Layered**, **Neumorphic**, **Inner** or **Hard offset**), or keep the default.
2. Choose a row in **Shadow layers** and adjust it with the sliders. Each slider has a number box beside it for exact values, including ones beyond the slider's range, such as a 200px blur.
3. Type a **Shadow colour** in any CSS format or use the picker, set its **Opacity**, and tick **Inset** for an inner shadow.
4. Use **Add layer**, **Duplicate**, **Remove**, **Move up** and **Move down** to build a stack. The top row in the list is drawn on top.
5. Test it against your design under **Preview card**: change the page and card colours, the size and the corner radius.
6. Press **Copy** for the CSS, or copy the Tailwind arbitrary-value class from the line below it.

## How it works

A CSS box shadow is a copy of the element's border box that is resized by the spread, moved by the offsets, blurred and then painted behind the element in the chosen colour. The [CSS Backgrounds and Borders Module Level 3](https://www.w3.org/TR/css-backgrounds-3/#box-shadow) defines the blur exactly: the edge must look like a Gaussian blur whose standard deviation is half the blur radius. In practice the fade runs from about one blur radius inside the shadow's edge to one blur radius outside it, and the shadow is at half its opacity right on the edge.

Take the first layer of the Elevated preset, `0 10px 15px -3px rgba(28, 25, 23, 0.12)`, on the default 240 × 160 px card with 12px corners. Measured from the card's top-left corner:

| Step | Shadow rectangle | Corner radius |
|---|---|---|
| Start from the card | x 0 to 240, y 0 to 160 | 12px |
| Spread −3px | x 3 to 237, y 3 to 157 | 12 − 3 = 9px |
| Offset 0, 10px | x 3 to 237, y 13 to 167 | 9px |
| Blur 15px (σ 7.5px) | fade reaches x −12 to 252, y −2 to 182 | soft |

So the shadow shows 22px below the card, 12px past each side and only 2px above it, which is why this preset reads as light falling from overhead. On the rectangle's edge the opacity is 6%, half of the 12% set in the colour. The second layer, `0 4px 6px -4px`, adds a tighter, darker contact shadow close to the bottom edge.

The output leaves out a spread of 0 and writes a colour at full opacity as hex, so the CSS stays as short as the browser allows. The Tailwind class swaps every space for an underscore, the form Tailwind's arbitrary values expect.

## Use cases & limitations

Front-end developers reach for a shadow generator when a design file shows an effect such as "Drop shadow, Y 8, Blur 24, 10%" that has to become CSS, and when a flat interface needs depth that survives both light and dark themes. Keep shadow colours tinted toward the page's own hue rather than pure black and they look less grey. For the fill behind the card, the [CSS gradient generator](/tools/css-gradient-generator/) writes background gradients, and the [colour converter](/tools/color-converter/) turns a design tool's HSB or RGB values into the hex this tool accepts.

Some limits apply. A box shadow follows the rectangle and its rounded corners, never the shape of what is drawn inside, so a logo with a transparent background needs `filter: drop-shadow()` instead. Shadows tuned on a light page all but vanish on a dark theme, where they need to be larger, lighter in opacity and often paired with a faint light border. The preview card is empty, so it can't show how an inset shadow sits under real text or images, and the browser draws it on your screen, whose brightness changes how faint a 6% shadow looks.
