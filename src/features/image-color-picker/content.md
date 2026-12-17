---
name: Image Color Picker
title: "Image Color Picker: HEX, RGB & OKLCH from a Photo | PrivacyKit"
description: Pick colours from any image with a magnifying loupe, read HEX, RGB, HSL and OKLCH values, and extract the dominant palette. The image never leaves your device.
category: images
keywords:
  - image color picker
  - color picker from image
  - get hex from image
  - eyedropper tool
  - extract color palette
  - pick color from photo
  - screenshot color picker
  - dominant colors
icon: color-picker
related:
  - color-converter
  - image-cropper
  - exif-viewer
  - image-converter
  - favicon-generator
  - qr-code-reader
  - image-palette-extractor
  - color-palette-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: How do I find the HEX code of a colour in an image?
    a: >-
      Open the image here, hover over the area you want and watch the loupe:
      the square outlined in its centre is the exact pixel being read. Click
      (or tap) to keep it, and the HEX value appears under **Picked colour**
      with a **Copy** button beside it, along with RGB, HSL and OKLCH. On a
      photo, aim for the middle of a flat region rather than an edge, where
      neighbouring colours blend together.
  - q: Can I pick a colour from outside the browser, such as another app?
    a: >-
      Yes, where the browser supports the EyeDropper API. Press **Pick from
      anywhere on screen**, and the pointer becomes a system eyedropper that
      can read any pixel on your display, including other windows and apps.
      Chromium-based desktop browsers (Chrome, Edge, Opera) provide it. Where
      it is missing, the button stays disabled with a note, and picking from
      an image opened on the page still works. A quick workaround is to take a
      screenshot and paste it here.
  - q: Why is the colour I picked slightly different from the original design?
    a: >-
      Usually because the file is not the original. JPEG compression shifts
      colours by a few levels, especially near edges, so a brand red of
      `#C8553D` might read as `#C9543E` from a JPEG screenshot. Anti-aliasing
      blends edge pixels on purpose. Colour profiles matter too: the browser
      converts a Display P3 photo to sRGB before its pixels can be read, and
      colours outside sRGB are clipped. A PNG export of the design gives
      exact values.
  - q: How does palette extraction decide which colours to show?
    a: >-
      It works on a copy of the image shrunk to at most 160 px on the long
      side and converts each pixel to OKLab, a colour space where equal
      distances look roughly equally different. Starting colours come from a
      histogram: the most common one first, then whichever is both common and
      far from those already chosen. k-means refines the groups, near-twins
      are merged, and each group is reported as the average sRGB colour of its
      pixels, largest share first. Nothing is random, so the same image always
      gives the same palette.
  - q: Why did I get fewer colours than I asked for?
    a: >-
      Two rules trim the list. Groups covering under 1% of the image are left
      out, because on flat artwork they are nearly always the blended pixels
      along shape edges rather than real colours. And groups too similar to
      tell apart as swatches (within 0.03 of each other in OKLab) are merged.
      A logo with three solid colours on white returns four swatches even if
      you ask for eight. The status line says when this happens, and a single
      small accent can still be picked straight from the image.
  - q: What is OKLCH, and should I use it in CSS?
    a: >-
      OKLCH describes a colour by lightness (as a percentage), chroma
      (colourfulness, from 0 for greys to about 0.32 for the most vivid sRGB magenta) and hue angle. Its
      lightness tracks how bright a colour looks, which HSL's does not, so
      it is handy for building tints and dark-mode variants. Every current
      major browser accepts `oklch()` in CSS. The [colour
      converter](/tools/color-converter/) translates between all four formats
      if you need to go the other way.
---

## How to use

1. Load an image: drop it on the box, click to browse, press **Paste image from clipboard**, or press <kbd>Ctrl</kbd>+<kbd>V</kbd> (<kbd>⌘</kbd>+<kbd>V</kbd> on a Mac) with a screenshot on the clipboard.
2. Move the pointer over the picture. The loupe magnifies an 11 × 11 pixel patch, and the line beneath the image shows the hovered colour and its position.
3. Click or tap to pick. Keyboard users can focus the image, steer the cross-hair with the arrow keys (Shift jumps 10 px) and press <kbd>Enter</kbd>.
4. Copy the HEX, RGB, HSL or OKLCH value you need. Earlier picks collect under **Your picks**, so you can flip back to any of the last 12.
5. To summarise the whole image, choose 6, 7 or 8 colours and press **Extract palette**. Select any swatch to see its values.

## How it works

Reading a pixel starts with decoding. The file goes through `createImageBitmap` with EXIF orientation applied, and is drawn once onto an off-screen canvas at full size. Every hover then calls `getImageData` for a single pixel of that canvas, which returns four bytes: red, green, blue and alpha. Images above 16.7 megapixels are drawn onto a smaller canvas instead, and the file bar says so, since each sampled pixel then averages a small patch of the original.

Those three bytes are all the conversions need. Take a terracotta roof tile in a holiday photo that reads as red 200, green 85, blue 61:

- **HEX** writes each byte in base 16: 200 is C8, 85 is 55, 61 is 3D, giving `#C8553D`.
- **HSL** scales the channels to 0–1. The largest is 0.784 and the smallest 0.239; lightness is their average, 51.2%. Saturation is the spread (0.545) divided by 2 − 0.784 − 0.239, which gives 55.8%. Red is the largest channel, so the hue is 60° × (0.333 − 0.239) ÷ 0.545 = 10.4°.
- **OKLCH** first undoes the sRGB gamma curve, mixes the linear values into the cone-like LMS space, takes cube roots and projects to OKLab, then converts to polar form: `oklch(59.3% 0.1522 33.43)`.

The palette runs on a reduced copy. A 4000 × 3000 photo becomes 160 × 120, or 19,200 pixels, and anything more than half transparent is skipped. Each pixel is converted to OKLab and counted into a histogram with 32 levels per sRGB channel. The fullest bin becomes the first seed. Every later seed is the bin with the highest pixel count × squared distance to its nearest existing seed, so a broad patch of a new colour beats a few stray edge pixels. k-means then reassigns every pixel to its nearest centre and recomputes the centres, for up to 20 passes or until they stop moving, yielding to the browser between passes. Groups closer than 0.03 in OKLab are merged, groups covering under 1% of the copy (192 pixels here) are dropped, and each survivor is reported as the mean sRGB value of its own pixels, so a flat block of colour comes back exactly as drawn. With no random starting points, repeated runs agree.

When a pick lands exactly on one of the named colours this site documents, such as Teal at `#008080`, a link to that colour's page appears under the values; anything else links to the colour converter for contrast figures.

## Use cases & limitations

People reach for this when a client sends a logo as a JPEG and the brand guide is nowhere to be found, when matching a slide's accent to a product photo, when checking what a competitor's button colour actually is from a screenshot, or when collecting a mood-board palette from a landscape shot. Paste-from-clipboard keeps the screenshot workflow fast: capture, paste, click.

The numbers are only as faithful as the file. Lossy compression and anti-aliasing move colours by a few levels, so picks from a JPEG can differ slightly from the source artwork. All values are sRGB; wide-gamut colours from a Display P3 photo are mapped into sRGB by the browser before they can be read. Alpha is reported but not folded into the values, and an animated GIF shows only its first frame. If a picture arrives sideways or far larger than you need, the [image cropper](/tools/image-cropper/) trims it down first. Picked colours carry no hidden data, but the photo you sampled might: the [EXIF viewer](/tools/exif-viewer/) lists what it holds before you share it on.

## Privacy note

The image is decoded, drawn and sampled inside this tab. Picking, the loupe and palette extraction are all canvas reads on your own device, and nothing is sent over the network, so the tool keeps working offline once the page has loaded. Clipboard access happens only when you press the paste button or paste yourself. The screen eyedropper is run by the browser and hands back a single colour value, never a screenshot; this page cannot see anything else on your display.
