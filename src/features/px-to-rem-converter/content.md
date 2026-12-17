---
name: PX to REM Converter
title: 'PX to REM Converter: CSS Pixels to rem and em | PrivacyKit'
description: PX to REM converter with a custom root font size. Convert px to rem or em and back as you type, or paste CSS to swap every px value for rem in one go.
category: developer
keywords:
  - px to rem
  - px to rem converter
  - rem to px
  - px to em
  - pixels to rem
  - rem calculator
  - convert css px to rem
  - root font size
  - rem vs em
icon: text-size
related:
  - box-shadow-generator
  - css-gradient-generator
  - color-converter
  - tint-shade-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "How do I convert px to rem?"
    a: >-
      To convert px to rem, divide the pixel value by the root font size,
      which is 16px unless your CSS changes it. So 24px ÷ 16 = 1.5rem and
      14px ÷ 16 = 0.875rem. To go back, multiply: 2.25rem × 16 = 36px. If
      your stylesheet sets `html { font-size: 62.5%; }`, the root is 10px
      and 24px becomes 2.4rem.
  - q: "How many pixels is 1rem?"
    a: >-
      One rem is 16 pixels by default in every major browser, because 16px
      is the standard default font size. It changes in two cases: when a
      stylesheet sets a different `font-size` on the `html` element, and
      when a person raises or lowers the default font size in their browser
      settings, which is exactly the behaviour rem exists to respect.
  - q: "What is the difference between rem and em?"
    a: >-
      A rem is measured against the root (`html`) font size, while an em is
      measured against the font size of the element's parent, or of the
      element itself for properties other than `font-size`. Rem values stay
      the same wherever they appear; em values compound when nested, so
      0.875em inside 0.875em is 0.766 of the outer size, about 12.25px from
      a 16px start.
  - q: "Should I use px or rem for font sizes?"
    a: >-
      Font sizes are best set in rem, because rem follows the default text
      size a reader chooses in their browser and px ignores it. Someone who
      sets 20px as their default sees 1.125rem at 22.5px, while a fixed 18px
      stays 18px. Browser zoom scales both units, but the font-size setting
      only reaches rem and em.
  - q: "Why do some sites set the html font size to 62.5%?"
    a: >-
      Setting the html font size to 62.5% makes 1rem equal 10px at the
      default 16px, so 18px becomes an easy 1.8rem. The trade-off is that
      every component then needs its own font size, because body text would
      otherwise render at 10px, and third-party widgets that assume a 16px
      rem come out too small. Enter 10 as the root size here to convert for
      that setup.
  - q: "Should media queries use px, em or rem?"
    a: >-
      Media queries can use any of the three, but rem and em inside a media
      query are always based on the browser's default font size, not on the
      font size your CSS gives the html element. Em-based breakpoints such
      as `48em` (768px at the default) also move when a reader enlarges
      their default text, which keeps layouts from cramping. The converter
      leaves media queries alone unless you untick the option.
  - q: "Should borders be converted to rem?"
    a: >-
      Borders of 1px are usually best left in px, because a hairline that
      scales to 1.25px or 0.875px can render blurry or vanish on some
      screens. Thicker borders, spacing and radii scale well in rem. The
      bulk converter keeps values of 1px and smaller in px by default and
      counts them under Left as they were.
---

## How to use

1. Set the **Root font size**. Leave it at 16 unless your stylesheet sets a different `font-size` on `html` (62.5% means 10, 112.5% means 18). Set **Parent font size for em** when you are working out em values inside a component.
2. Type a number into **Pixels**, **rem** or **em**. The other two fields and the summary line update as you type, so 24 in Pixels gives 1.5rem.
3. To convert a stylesheet, paste it into **Convert a block of CSS**. Choose the direction, the number of decimal places, and whether hairline borders and media queries stay in px.
4. Copy or download the **Converted CSS**, and check the two counts underneath to see how many values changed and how many were left in place.

## How it works

The px to rem conversion is a single division: rem = px ÷ root font size, and em = px ÷ parent font size. An 18px heading on a site with the default 16px root is 18 ÷ 16 = 1.125rem. Converting back multiplies, so 1.125rem × 16 = 18px.

What changes is what happens later. Suppose a reader with low vision sets their browser's default text size to 20px. The root is now 20px, so the heading set in rem renders at 1.125 × 20 = 22.5px, while one hard-coded at 18px stays at 18px and ignores the setting. That difference is why accessibility guidance such as [WCAG success criterion 1.4.4, Resize Text](https://www.w3.org/TR/WCAG22/#resize-text) favours relative units for text.

The bulk converter reads your CSS one token at a time rather than running a blind find-and-replace. It copies comments, quoted strings and `url()` values unchanged, so an image named `icon-32px.png` keeps its name. It ignores numbers glued to a name, such as the class `.mt-16px`. A value of `0px` becomes plain `0`. When the media query option is on, everything between `@media` or `@container` and its opening brace stays untouched. Results are rounded to the decimal places you pick, with trailing zeros dropped.

Common sizes at a 16px root and at a 10px (62.5%) root:

| px | rem at 16px root | rem at 10px root |
|---|---|---|
| 1 | 0.0625 | 0.1 |
| 2 | 0.125 | 0.2 |
| 4 | 0.25 | 0.4 |
| 8 | 0.5 | 0.8 |
| 10 | 0.625 | 1 |
| 12 | 0.75 | 1.2 |
| 13 | 0.8125 | 1.3 |
| 14 | 0.875 | 1.4 |
| 15 | 0.9375 | 1.5 |
| 16 | 1 | 1.6 |
| 18 | 1.125 | 1.8 |
| 20 | 1.25 | 2 |
| 24 | 1.5 | 2.4 |
| 28 | 1.75 | 2.8 |
| 32 | 2 | 3.2 |
| 40 | 2.5 | 4 |
| 48 | 3 | 4.8 |
| 64 | 4 | 6.4 |

## Use cases & limitations

Developers use the converter when a design handed over in pixels has to become rem-based CSS, when an older stylesheet is being moved to relative units, and when a design system needs its spacing scale written both ways. The same scale feeds the values you might put into the [box shadow generator](/tools/box-shadow-generator/) or a gradient's size and position.

The tool can't see your page, so it trusts the root size you enter. A root set with `clamp()` or a viewport unit has no single pixel value, and nested em values depend on context it doesn't know. It is built for CSS. In Sass or Less it converts literal values such as `$gap: 24px` like any other, but it can't evaluate variables or expressions, so `$gap * 2` keeps whatever unit `$gap` has. Values inside `calc()` are converted one by one, which keeps the result correct but can leave a mix of units.
