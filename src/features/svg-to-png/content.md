---
name: SVG to PNG Converter
title: "SVG to PNG Converter: Any Size, Up to 8x Scale | PrivacyKit"
description: Convert SVG to PNG, JPEG or WebP at an exact size or up to 8x scale, with a transparent or solid background. The markup is sanitised and drawn in your browser.
category: images
keywords:
  - svg to png
  - convert svg to png
  - svg to png converter
  - svg to png high resolution
  - svg to png transparent
  - svg to jpg
  - svg to webp
  - export svg as png
  - rasterize svg
  - svg icon to png
icon: file-type-png
related:
  - image-converter
  - favicon-generator
  - image-resizer
  - image-compressor
  - rotate-image
  - image-cropper
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I convert an SVG to PNG?"
    a: >-
      To convert an SVG to PNG here, drop the .svg file on the box or paste its
      markup into **SVG markup**, pick a size, and press **Download PNG**. The
      preview updates as you type, so a broken path or a missing fill shows up
      before you save. The file is named after the original plus its pixel
      size, for example logo-512x512.png.
  - q: "How do I convert SVG to PNG at a high resolution?"
    a: >-
      An SVG converts at high resolution by re-rendering the vector at the
      target size, so drag **Scale** up to 8× or choose **Set the width** and
      type up to 16,384 pixels. A 24 × 24 icon at 8× becomes a sharp
      192 × 192 PNG, not a blurry enlargement of a small bitmap, because every
      curve is recalculated for the new pixel grid.
  - q: "Does converting SVG to PNG keep the transparent background?"
    a: >-
      Yes, a PNG made here keeps the SVG's transparent background unless you
      set **Background** to a solid colour. WebP keeps transparency too. JPEG
      has no alpha channel, so a JPEG export fills the empty areas with the
      chosen colour, white by default, rather than the black some converters
      produce.
  - q: "Why are images or fonts missing from my PNG?"
    a: >-
      Images and fonts go missing because browsers draw an SVG used as a
      picture in a sealed mode that never fetches outside files. Linked
      bitmaps (`<image href="photo.jpg">`), `@import` style sheets and
      `@font-face` downloads are all skipped. The tool scans for these and
      lists them under **Check before you save**. Embed pictures as data: URIs
      and convert text to outlines in your editor, and the export will match.
  - q: "Is it safe to convert an SVG file from an unknown source?"
    a: >-
      Converting an untrusted SVG here is safe because it passes two barriers.
      SVG files can carry JavaScript, so the markup first goes through
      DOMPurify with its SVG profile, which deletes `<script>`, `on…` event
      attributes and `<foreignObject>` HTML, and the tool tells you what it
      removed. The cleaned file is then drawn as an image, a context in which
      browsers never run scripts at all.
  - q: "What size is the PNG if my SVG has no width or height?"
    a: >-
      An SVG without width and height takes its size from the viewBox, so
      `viewBox="0 0 64 40"` counts as 64 × 40 and exports at 128 × 80 with the
      default 2× scale. With no viewBox either, the tool uses 300 × 150, the
      size browsers assume for unsized replaced content, and warns you, since
      anything drawn beyond that area is cropped.
  - q: "Can I convert SVG to JPG instead of PNG?"
    a: >-
      Yes, set **Format** to JPEG and the button changes to **Download JPEG**.
      Quality defaults to 0.92 and can be set from 0.40 to 1.00. JPEG suits an
      SVG illustration with gradients or photographic detail; for flat logos
      and icons a PNG is usually smaller and keeps edges crisp.
---

This SVG to PNG converter turns vector markup into a bitmap at whatever pixel size you need, with no upload and no account.

## How to use

1. Drop an `.svg` or `.svgz` file on the box, or paste markup over the sample in **SVG markup**.
2. Read **Check before you save**, if it appears. It lists anything removed for safety and any outside images or fonts that cannot be drawn.
3. Under **Output size**, keep **Scale the original size** and drag from 1× to 8×, or set an exact width, height, or both.
4. Choose PNG, JPEG or WebP, and a transparent or solid **Background**.
5. Press **Download** for a file, or **Copy image** to paste a PNG straight into a document or chat.

## How it works

The converter rasterises an SVG by sanitising its markup, sizing the root `<svg>` element to the target pixels, and letting the browser's own renderer draw it onto a `<canvas>`.

First the text is parsed by DOMPurify with its SVG and SVG-filter profiles. One extra element is allowed, `<use>`, and only when it points at an `#id` in the same file, because icon sets reuse shapes that way. Next the intrinsic size is read from the `width` and `height` attributes, converted to CSS pixels using the absolute units in [CSS Values and Units Level 4](https://www.w3.org/TR/css-values-4/#absolute-lengths). If either is missing, the `viewBox` ratio fills the gap, as the [SVG 2 specification](https://www.w3.org/TR/SVG2/coords.html) describes.

The tool then writes the output size into `width` and `height`, keeps the original `viewBox`, serialises the element, and loads it as an `image/svg+xml` image. Because the size is set before drawing, curves and text are rendered for the final grid.

Worked example: an A4 poster saved from a design app with `width="210mm" height="297mm" viewBox="0 0 595.3 841.9"`. 210 mm × 96 ÷ 25.4 = 793.70 px and 297 mm × 96 ÷ 25.4 = 1122.52 px. At 2× that is 1587.4 × 2245.04, rounded to a 1587 × 2245 PNG. The viewBox in points scales to fill it, so nothing is cropped.

| Unit | CSS pixels per unit |
|---|---|
| px or none | 1 |
| pt (point) | 1.333 |
| pc (pica) | 16 |
| mm | 3.780 |
| cm | 37.80 |
| in | 96 |

## Use cases & limitations

Typical reasons to rasterise: an app store or CMS that rejects SVG uploads, a slide deck that needs a 2× logo, a social post image exported from a vector drawing, or a set of PNG icons at 1×, 2× and 3× for a mobile build. For a full set of browser tab icons in one go, the [favicon generator](/tools/favicon-generator/) is quicker.

The limits are real. Outside files and web fonts never load, as explained above. Text set in a named font only matches when that font is installed on this device. SMIL or CSS animations are captured at their first frame. Output stops at 16,384 pixels per side and 100 megapixels in total, and a phone can run out of memory before that. Different browsers render a few SVG features, such as some filters and `paint-order`, slightly differently, so a PNG made in Firefox can differ by a pixel or two from one made in Chrome.

## Privacy note

The markup is parsed, cleaned and drawn inside this tab, and the PNG is encoded by the browser's canvas, so the SVG and the result never leave your device. Because SVG images cannot fetch outside files, converting one here also cannot call home to a tracking pixel embedded in it.
