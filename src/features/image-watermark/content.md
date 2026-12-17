---
name: Add Watermark to Photo
title: "Add Watermark to Photo: Text, Logo or Tiled | PrivacyKit"
description: Add a watermark to photos in your browser, as text or a logo, at any opacity, angle and corner, or tiled across the frame. Batch mark 30 images into a ZIP.
category: images
keywords:
  - add watermark to photo
  - watermark photo
  - add watermark to image
  - watermark maker
  - add logo to photo
  - photo watermark online
  - batch watermark images
  - copyright watermark
  - tiled watermark
  - watermark generator
icon: copyright
related:
  - rotate-image
  - image-resizer
  - image-compressor
  - exif-remover
  - image-cropper
  - svg-to-png
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I add a watermark to a photo?"
    a: >-
      To add a watermark to a photo here, drop the photo in, type your text
      (or switch **Watermark** to **Image or logo**), pick a spot on the
      **Position** grid, and press **Download watermarked photo**. The preview
      is drawn by the same code as the saved file, so what you see is what
      you get. Opacity, rotation, margin and size all update live.
  - q: "How do I add my logo to a photo as a watermark?"
    a: >-
      Adding a logo works by choosing **Image or logo** under **Watermark**
      and then opening the logo file. A PNG or SVG with a transparent
      background blends best; a JPEG logo brings its white box along. **Logo
      width** sets it as a share of each photo's width, so 20% is 1200 px
      across on a 6000 px photo and 216 px on a 1080 px one, and the logo
      keeps its own proportions.
  - q: "Can I watermark multiple photos at once?"
    a: >-
      Yes, this watermark maker marks up to 30 photos in one batch with the
      same settings, then saves them together as watermarked-photos.zip.
      Because text size, logo width and margins are percentages of each photo,
      the mark looks the same on a landscape 6000 × 4000 and a portrait
      1080 × 1350. Use **Preview** in the list to check any photo before
      saving.
  - q: "What opacity should a watermark be?"
    a: >-
      A watermark usually sits between 30% and 60% opacity: high enough to be
      noticed, low enough not to spoil the picture. This tool starts at 55%.
      Portfolio and client-proof images often go lower, around 25% to 35%,
      with a tiled pattern, while a small corner credit on a social post can
      be fully opaque. The **Soft shadow** option keeps white text readable
      over a bright sky.
  - q: "Can a watermark be removed?"
    a: >-
      A watermark can be removed, so treat it as a deterrent rather than
      protection. A small mark in a corner disappears with a crop, and
      AI inpainting can erase a single mark over plain background in seconds.
      A semi-transparent mark tiled across the whole frame at an angle, and
      crossing the subject, is far more work to remove cleanly. For proofs you
      must not lose control of, send small, low-resolution copies as well.
  - q: "Where should a watermark go on a photo?"
    a: >-
      The bottom-right corner is the conventional spot for a watermark, and
      it is the default here, but it is also the easiest to crop away. Placing
      the mark over part of the subject, or tiling it, protects better at the
      cost of a busier image. A margin of 3% to 5% of the short side keeps a
      corner mark clear of edges that print or social apps may trim.
  - q: "Does adding a watermark reduce photo quality?"
    a: >-
      Adding a watermark here re-encodes the photo, so a JPEG loses a little
      detail at the default quality of 0.90, about what a phone camera does
      when it saves. Set **Save as** to PNG for a lossless result, or raise
      quality to 1.00. The photo's pixel size never changes, and EXIF data
      such as GPS location is not copied into the new file.
---

Add watermark to photo after photo without handing them to an upload service: your own browser draws the text or logo onto each picture.

## How to use

1. Drop one or more photos on the box, choose them from your files, or paste a screenshot. A batch holds up to 30.
2. Choose **Text** and type your credit, then set font, colour and size, or choose **Image or logo** and open a transparent PNG or SVG.
3. Set **Opacity** and **Rotation**. Under **Placement**, pick a cell on the **Position** grid and a margin, or choose **Tiled across the whole photo** and a spacing.
4. Check other photos with their **Preview** buttons. The settings apply to all of them.
5. Save with **Download watermarked photo**, a row's own **Download**, or the ZIP button, which packs the whole batch into one file.

## How it works

The tool watermarks a photo by copying it onto a `<canvas>` at full resolution and drawing the text or logo over it with the canvas `globalAlpha`, rotation and shadow settings, before encoding a new file.

Every size is relative, so one setting suits a whole batch. Text height is a percentage of the photo's shorter side, logo width a percentage of its full width, and margins and tile gaps also follow the shorter side. For placement, the tool works out the box a rotated mark occupies, width × |cos θ| + height × |sin θ| across and width × |sin θ| + height × |cos θ| down, then keeps that box the chosen margin away from the edges. Text is centred on its visible ink, as measured by `measureText`, rather than on the line box, so a corner credit sits evenly.

Worked example: an 800 × 300 logo at 20% width on a 6000 × 4000 photo becomes 1200 × 450 px. Rotated 10°, with cos 10° = 0.9848 and sin 10° = 0.1736, it occupies 1200 × 0.9848 + 450 × 0.1736 = 1259.9 px across and 1200 × 0.1736 + 450 × 0.9848 = 651.5 px down. A 4% margin of the 4000 px short side is 160 px, so in the bottom-right cell the logo's centre lands at x = 6000 − 160 − 630.0 = 5210.0 and y = 4000 − 160 − 325.8 = 3514.2. On a 1080 × 1350 portrait in the same batch the logo is 216 × 81 px and the margin 43.2 px.

Tiling repeats the mark on a grid whose step is that rotated box plus the gap, with every second row shifted half a step, so no clean vertical gutter is left to crop along.

## Use cases & limitations

Photographers send watermarked proofs before payment, sellers stamp product shots so marketplace copies credit the shop, and estate agents mark listing photos. A tiled, faint pattern also suits documents you share as images, such as a passport scan with "Copy for ABC Rentals only" across it, which makes misuse of the copy harder.

Limitations: the mark is pixels, not metadata or a cryptographic signature, so it proves nothing on its own and determined editing can remove it. Only one line of text is drawn; for a two-line credit, make a transparent PNG logo instead (the [SVG to PNG converter](/tools/svg-to-png/) helps there). Fonts are limited to those the browser can use, and a GIF, BMP or AVIF photo comes back as a PNG. To shrink the results for the web afterwards, use the [image compressor](/tools/image-compressor/).

## Privacy note

Photos and logos are decoded, marked and encoded in this tab, and the ZIP is built in memory, so nothing is sent to a server. As a side effect of redrawing, location and camera EXIF data are dropped from the saved files.
