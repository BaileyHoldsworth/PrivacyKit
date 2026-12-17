---
name: Image Cropper
title: "Image Cropper: Crop to Exact Pixels or Ratios | PrivacyKit"
description: Crop an image in your browser to exact pixel coordinates or a fixed ratio such as 16:9 or 1:1, rotate or flip it, then save PNG, JPEG or WebP. No upload.
category: images
keywords:
  - image cropper
  - crop image
  - crop photo
  - crop to square
  - crop 16:9
  - aspect ratio crop
  - crop png
  - rotate image
icon: crop
related:
  - image-resizer
  - image-converter
  - image-compressor
  - exif-remover
  - favicon-generator
  - image-color-picker
  - aspect-ratio-calculator
  - image-splitter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: How do I crop an image to an exact pixel size?
    a: >-
      Open the image, then type the numbers into the **X**, **Y**, **Width**
      and **Height** boxes under the preview. X and Y are the distance in
      pixels from the left and top edges to the crop's top-left corner, so
      X 120, Y 80, Width 1200, Height 630 saves a 1200 × 630 file starting
      120 px in from the left. The box on the image follows as you type, and
      the **Output size** readout confirms what the saved file will measure. If
      a value would push the crop past the image edge, it is pulled back inside
      and a note says what changed.
  - q: How do I crop a photo to a square or to 16:9?
    a: >-
      Pick **1:1 square** or **16:9** from **Aspect ratio**. The box jumps to
      the largest crop of that shape the picture can hold, centred where your
      previous box was, and from then on every drag, handle pull or typed width
      keeps the ratio. A 4000 × 3000 photo gets a 3000 × 3000 square or a
      4000 × 2250 widescreen frame. For anything not in the list, such as a
      4:1 banner, choose **Custom** and enter both sides of the ratio.
  - q: Does cropping lower the image quality?
    a: >-
      The crop itself does not. No resampling or scaling takes place: every
      pixel inside the box is copied one to one, rotations and flips included,
      because they are exact quarter turns and mirrors. What can cost quality
      is the save format. PNG is lossless, so a PNG crop holds precisely the
      pixels you saw. JPEG and WebP re-encode at the quality you set (0.90 by
      default), which adds a little compression noise to a photo that was
      already a JPEG.
  - q: Does the cropped file keep EXIF data or GPS location?
    a: >-
      No. The crop is drawn onto a fresh canvas and encoded from there, and a
      canvas holds pixels only, so the camera model, capture time and any GPS
      coordinates in the original are not written into the new file. That is a
      side effect of how cropping works here rather than a verified clean-up.
      If removing location data is the real goal, run the photo through the
      [EXIF remover](/tools/exif-remover/), which checks its own output.
  - q: Why does my phone photo open the right way up here but sideways elsewhere?
    a: >-
      Phones usually store the sensor image in landscape and add an EXIF
      orientation tag (values 1 to 8) telling viewers how to turn it. Some
      older apps ignore that tag and show the raw, sideways pixels. This tool
      decodes with the tag applied, so you crop what you see, and the saved
      file has the rotation baked into its pixels. With no tag left to
      misread, the crop shows upright in any viewer.
  - q: Can I paste the crop straight into a document or chat?
    a: >-
      Yes, in browsers that let a page write images to the clipboard (current
      Chrome, Edge, Safari and Firefox do). Press **Copy to clipboard** and
      paste into Slack, Google Docs, an email or an image editor. The clipboard
      always receives a PNG, whatever you picked under **Save as**, because PNG
      is the one image type browsers reliably put there. If copying is blocked,
      the button stays disabled and **Download** still works.
  - q: Is there a maximum image size?
    a: >-
      Files up to 50 MB open, and each side can be at most 16,384 pixels,
      which is the widest canvas mainstream browsers will create. Phones are
      stricter about total area: Safari on iPhone has long capped a canvas at
      roughly 16.7 million pixels, so saving a full-frame crop of a
      48-megapixel shot can fail there. When an encode fails you get an error
      message rather than a blank file; a smaller crop, or a pass through the
      [image resizer](/tools/image-resizer/) first, gets around it.
---

## How to use

1. Open a picture by dragging it in, choosing it from your files, or pasting one with <kbd>Ctrl</kbd>+<kbd>V</kbd> (<kbd>⌘</kbd>+<kbd>V</kbd> on a Mac). JPEG, PNG, WebP, GIF, BMP and AVIF all open.
2. Choose a shape under **Aspect ratio**: **Free** for any size, one of the six presets, or **Custom** with your own two numbers.
3. Frame the crop. Drag inside the box to move it, pull a corner or edge handle to resize, or drag across the image to start a fresh box. With the keyboard, the arrow keys move the focused box by 1 pixel (Shift moves 10), and on a focused handle they move that edge.
4. Tune it to the pixel in the **X**, **Y**, **Width** and **Height** fields, and turn or mirror the picture with the rotate and flip buttons if it needs it.
5. Choose PNG, JPEG or WebP under **Save as**, set the quality for the lossy two, then press **Download cropped image** or **Copy to clipboard**.

## How it works

A photo straight off a phone is often stored on its side, with a small EXIF orientation tag saying how to display it. Value 6, for instance, means "turn 90° clockwise before showing". The tool decodes your file with `createImageBitmap` and its `imageOrientation: 'from-image'` option, so that tag is applied first and the grid you crop is the upright picture.

Rotations and flips never touch the pixels until you save. They are tracked as a small affine matrix with whole-number entries. A quarter turn to the right takes the point (x, y) in a W × H image to (H − y, x) in an H × W one; a horizontal mirror takes it to (W − x, y). The crop box lives in that turned-and-mirrored coordinate space, and turning the image carries the box with it, so a framing you have already set survives a rotation.

Here is the full path for a 4032 × 3024 photo cropped to 16:9. Choosing the preset fits the largest 16:9 frame inside: the full 4032 width, with a height of 4032 × 9 ÷ 16 = 2268, centred so that Y = (3024 − 2268) ÷ 2 = 378. Now press **Rotate right 90°**. The image becomes 3024 × 4032, and the box at X 0, Y 378, 4032 × 2268 lands at X = 3024 − 378 − 2268 = 378, Y 0, measuring 2268 × 4032. The ratio flips to 9:16 along with it, and the preset menu switches to match.

On export, a canvas exactly 2268 × 4032 is created, the matrix is applied with the crop's offset subtracted, and only the matching block of source pixels is drawn, with image smoothing switched off. Since quarter turns and whole-pixel offsets line up one source pixel with one output pixel, nothing is interpolated: a PNG export holds exactly the colours of the original pixels. JPEG output is first painted white, because JPEG has no transparency and an empty canvas would otherwise turn see-through areas black. Then `canvas.toBlob()` encodes the result in the format you picked.

## Use cases & limitations

Typical jobs: a 1080 × 1350 portrait (4:5) for an Instagram feed post, a 1080 × 1920 frame (9:16) for a story, a square avatar, a 1584 × 396 LinkedIn banner set up with a custom 4:1 ratio, or trimming a screenshot down to the one dialog a bug report needs. Exact pixel fields matter most when a platform rejects anything a few pixels off, or when several images must share an identical frame: type the same four numbers for each.

The limits are mostly the browser's. Cropping only removes pixels; it never adds any, so an output size is always the box size, and enlarging belongs to the [image resizer](/tools/image-resizer/). An animated GIF opens as its first frame only. Colours are saved in sRGB, which means a wide-gamut (Display P3) photo from a recent phone can lose a touch of saturation in its most vivid reds and greens. WebP saving depends on the browser's own encoder; where one is missing, the file is saved as PNG and the status line tells you so. To change only the format of an image you already like, the [image converter](/tools/image-converter/) is quicker.

## Privacy note

The decode, the preview and the encode all run in this tab, through `createImageBitmap` and a `<canvas>`. Your picture is never sent anywhere, and the page keeps working with the network off once it has loaded. One side effect is worth knowing: since the crop is a fresh canvas, EXIF fields such as GPS position and camera serial number do not survive into the saved file. Treat that as a bonus rather than a guarantee, and use the [EXIF remover](/tools/exif-remover/) when stripping metadata is the actual goal, since it confirms its own output.
