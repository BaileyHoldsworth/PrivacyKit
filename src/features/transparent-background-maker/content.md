---
name: Make Background Transparent
title: 'Make Background Transparent: Remove a Colour Online | PrivacyKit'
description: 'Make a background transparent in your browser: click the colour to remove, tune tolerance and edge feathering, check it on a checkerboard and save a PNG.'
category: images
keywords:
  - make background transparent
  - transparent background maker
  - remove white background
  - transparent png maker
  - remove background colour
  - make image background transparent
  - remove white background from logo
  - colour to alpha
  - remove background from signature
  - png transparent background
icon: background
related:
  - signature-maker
  - image-cropper
  - image-resizer
  - image-converter
  - image-color-picker
  - favicon-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: 'How do I make the background of an image transparent?'
    a: >-
      To make a background transparent, open the image here and the most
      common colour along its edges is removed straight away. Click any
      leftover patch to remove that colour as well, nudge **Tolerance** until
      the backdrop is gone without eating into the subject, and press
      **Download PNG**. The preview sits on a checkerboard, so every square
      you can see through will be transparent in the saved file.
  - q: 'How do I remove a white background from a logo?'
    a: >-
      A white logo background usually disappears the moment the logo opens,
      because white is the most common colour around its edges. Keep
      **Background only** selected so white shapes inside the logo, such as
      the holes in an O or an A, stay solid; only white connected to the
      border is cleared. If a pale haze remains, raise the tolerance a few
      points; if light parts of the logo start vanishing, lower it.
  - q: 'Why does my transparent PNG have a white halo around the edges?'
    a: >-
      A white halo comes from edge pixels that are part logo and part white
      backdrop, blended when the image was first drawn or resized. Making
      them half transparent is not enough, because they still carry the
      white tint. With **Clean up colour fringes** ticked, each soft pixel's
      colour is recalculated without the backdrop's share, so the edge reads
      correctly on a dark page. Check the result with **On black**.
  - q: 'Can this remove the background from a photo of a person?'
    a: >-
      A colour remover like this one cannot cut a person out of an ordinary
      photo, because it removes colours rather than recognising objects. Hair, skin and
      clothing share colours with most real backgrounds, so any tolerance
      that clears the scene also eats into the subject. For portraits and
      busy scenes use an AI cut-out tool. This one is built for flat
      backdrops: logos, signatures, scanned stamps, screenshots, product
      shots on a plain studio backdrop and green screens.
  - q: 'What do tolerance and edge feathering do?'
    a: >-
      Tolerance sets how far a pixel's colour may be from a chosen colour
      and still become fully transparent; feathering adds a further band in
      which pixels fade from clear to solid. Both are percentages of the
      distance from black to white. At the defaults of 12% and 8%, a pixel
      up to 12% away vanishes, one 16% away keeps half its opacity, and
      anything beyond 20% is untouched.
  - q: 'Which image formats keep a transparent background?'
    a: >-
      PNG, WebP, AVIF and GIF can store transparency; JPEG cannot. PNG and
      WebP keep a full 256-level alpha channel, so soft edges survive, while
      GIF has only on or off per pixel, which makes curved edges jagged. This
      tool saves PNG because every program reads it. Converting the result
      to JPEG afterwards fills the clear areas with a solid colour, usually
      white or black.
---

To make a background transparent, this tool turns every pixel close to a colour you choose into clear pixels, fades the edge so it stays smooth, and saves the result as a PNG with an alpha channel.

## How to use

1. Drop in an image, browse for one, or paste a screenshot. The most common colour around the border is picked and removed immediately.
2. Click any patch that is still visible to remove that colour too, up to six colours. Each appears in the list with a **Remove** button, and you can also type a hex value.
3. Adjust **Tolerance** until the backdrop has gone, and **Edge feathering** until the outline looks smooth rather than jagged.
4. Leave **Background only** on to protect matching colours inside the subject, or switch to **Every matching pixel** to punch out enclosed areas as well.
5. Check the edges with the **On white** and **On black** backdrops and **Show original**, then press **Download PNG** or **Copy image**.

## How it works

Removal works by measuring each pixel's colour distance from the chosen colours with the "redmean" formula, a weighted RGB distance that tracks human colour perception better than plain RGB, then mapping that distance to opacity. The weights depend on how red the two colours are on average (r̄): √((2 + r̄/256)·ΔR² + 4·ΔG² + (2 + (255 − r̄)/256)·ΔB²). The largest possible result, black against white, is 764.8, so distances are shown as a percentage of that.

Take a logo on white (255, 255, 255) at the default 12% tolerance and 8% feathering. A slightly grey JPEG speck, (246, 244, 240), is 4.5% away and becomes fully transparent. An anti-aliased edge pixel, (226, 214, 204), has r̄ = 240.5, giving weights of 2.939, 4 and 2.057; the sum is 2.939 × 29² + 4 × 41² + 2.057 × 51² = 14,546, whose square root, 120.6, is 15.77% of 764.8. That falls inside the feathering band, so its opacity is (15.77 − 12) ÷ 8 = 0.471, or 120 out of 255. Fringe clean-up then solves observed = 0.471 × subject + 0.529 × white for the subject colour, which comes out as (193, 168, 147): a warm brown that looks right on any background instead of a pale ring.

In **Background only** mode, a flood fill starts from every border pixel and every point you clicked, spreading only through pixels within tolerance plus feathering, so a white shape fully enclosed by the subject is never reached. The preview runs on a copy of at most 1200 pixels on its longest side; the download repeats the work on the full-size image in slices, so the page stays responsive. The saved file is a [PNG](https://www.w3.org/TR/png/) with 8-bit alpha.

| Format | Transparency | Soft edges |
|---|---|---|
| PNG | Yes, 8-bit alpha | Yes |
| WebP | Yes, 8-bit alpha | Yes |
| AVIF | Yes | Yes |
| GIF | On or off per pixel | No |
| JPEG | None | No |

## Use cases & limitations

It suits a logo needed on a dark website header, a scanned [signature](/tools/signature-maker/) or company stamp for a document, a product photo shot against a plain studio backdrop, an icon cut from a screenshot, or footage frames against a green screen.

It removes colours, not backgrounds. If the subject contains the backdrop colour where it touches the edge, such as a white shirt on a white wall, the two cannot be told apart, and a gradient or textured backdrop needs a wide tolerance that starts to erode the subject. Shadows on the backdrop are a different colour and stay behind unless you click them as well. Images above 25 megapixels must be reduced first with the [image resizer](/tools/image-resizer/).

## Privacy note

The picture is decoded, processed and encoded inside this tab using a canvas. No pixel is uploaded, and closing the tab discards everything.
