---
name: JPG to PDF
title: 'JPG to PDF Converter: Combine Photos into One PDF | PrivacyKit'
description: Turn JPG, PNG and WebP images into a single PDF in your browser. JPEGs go in without recompression, EXIF rotation is honoured and GPS metadata is cut out.
category: pdf
keywords:
  - jpg to pdf
  - image to pdf
  - photos to pdf
  - png to pdf
  - webp to pdf
  - combine images into pdf
  - picture to pdf
  - convert jpg to pdf
icon: file-type-jpg
related:
  - merge-pdf
  - pdf-to-jpg
  - split-pdf
  - sign-pdf
  - exif-remover
  - image-compressor
  - image-converter
  - organize-pdf
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: Does converting JPG to PDF lower the image quality?
    a: >-
      Not for JPEGs. PDF stores JPEG data natively (the DCTDecode filter), so
      each photo's compressed bytes are copied into the PDF unchanged and the
      reader decodes exactly what the camera saved. PNGs are stored
      losslessly. Only formats PDF can't hold directly (WebP, AVIF, GIF, BMP
      and HEIC) are decoded and re-encoded, as JPEG at quality 0.92 when
      they're opaque and over a megapixel, otherwise as PNG. Each row in the
      list says which treatment that file will get.
  - q: Why is the PDF almost as big as all my photos put together?
    a: >-
      Because nothing is recompressed. Four 2.5 MB holiday photos produce a
      PDF of roughly 10 MB; pdf-lib's page objects add only a few kilobytes,
      and removing metadata takes a few dozen kilobytes back off per photo.
      To get a smaller file, shrink the photos first in the
      [image compressor](/tools/image-compressor/) (a 1920-pixel version at
      quality 0.8 is usually a tenth of the size) and add those copies here.
  - q: Will my photos' GPS location end up inside the PDF?
    a: >-
      Not with **Remove photo metadata** ticked, which is the default. The
      EXIF segment that holds the latitude, longitude, camera model and
      capture time is cut out of every JPEG before it is embedded. Untick it
      and the EXIF travels inside the PDF: anyone can pull the original JPEG
      back out with a tool such as `pdfimages -j` and read the coordinates
      with an EXIF viewer.
  - q: My iPhone photos came out sideways with another converter. Why not here?
    a: >-
      Phones often save the pixels in landscape and add an EXIF Orientation
      tag saying "turn this 90° before showing it". Browsers and photo apps
      obey the tag, but PDF readers ignore it inside an embedded JPEG, so a
      converter that only copies bytes produces sideways pages. This tool
      reads the tag with exifr and turns (or mirrors) the picture in the
      page's drawing instructions instead, so the original bytes still
      appear upright.
  - q: Can I convert HEIC photos from an iPhone?
    a: >-
      Only if your browser can decode HEIC, which at the time of writing
      mostly means Safari; the result is then re-encoded as JPEG. Chrome and
      Firefox can't read the format, and the tool says so for each file. To
      avoid it, open the iPhone's Settings, then Camera, then Formats, and
      choose **Most Compatible** so new photos are saved as JPEG. Existing
      photos can be shared from the Photos app as JPEG first.
  - q: Which page size should I choose?
    a: >-
      **Fit each page to its image** for PDFs that will be read on screen:
      every page takes the photo's own shape and no space is wasted. **A4**
      or **US Letter** with a small margin when the PDF will be printed or
      uploaded to a portal that expects standard pages, as is common for
      receipts, forms and ID documents. Orientation on Auto turns each sheet
      to match its photo, so a mix of portrait and landscape shots all fill
      their pages.
  - q: How many images can one PDF hold?
    a: >-
      Up to 150 images, each up to 50 MB and 100 megapixels, and 400 MB in
      total. The limits exist because the whole PDF is built in this tab's
      memory: the source images, the PDF being written and the finished file
      all sit in RAM at once, and a phone browser runs out long before a
      desktop does.
---

## How to use

1. Drop photos or scans onto the box, or click it to pick several at once. Each file gets a row with a thumbnail, its pixel size, and a note on what will happen to it, such as "embedded as-is".
2. Put the rows in page order with **Move up** and **Move down**. They are ordinary buttons, so Tab to one and press Enter as often as needed. **Remove** drops a single image; **Clear all** empties the list.
3. Pick a page size. **Fit each page to its image** makes every page exactly the size of its picture. **A4** and **US Letter** place each picture on a standard sheet, and with orientation left on Auto the sheet turns to match the photo. Add a margin if the pages will be printed.
4. Leave **Remove photo metadata** ticked unless you want camera and location details carried into the PDF.
5. Name the file and press **Create PDF**. The download starts once the last page is written, and the stats show the page count and final size. **Download again** saves another copy without rebuilding.

## How it works

Every page is one image object plus two drawing instructions. pdf-lib, a JavaScript PDF writer loaded into this page, stores the image once, then writes a transformation matrix that sets its width, height and position in points (1/72 inch) and an operator that paints it.

**JPEGs are copied, not converted.** PDF supports JPEG compression natively through its DCTDecode filter, so a photo's compressed bytes go into the file untouched and the PDF reader decodes them. PNGs are unpacked by pdf-lib and stored losslessly with Flate compression, transparency included. Formats PDF can't hold directly (WebP, AVIF, GIF, BMP, and HEIC where the browser can read it) are drawn onto a canvas and re-encoded: as JPEG at quality 0.92 if the picture is fully opaque and larger than one megapixel, otherwise as PNG.

**Sizing.** Pixels have no physical size, so the tool uses a rule: an image's natural size is its pixel count at 96 per inch, the density browsers use for CSS pixels, which is 0.75 pt per pixel. At that size a PDF reader at 100% zoom shows one photo pixel per screen pixel on a standard-density display. On A4 or Letter the picture is shrunk to fit inside the margins and centred. It is never enlarged past its natural size unless **Enlarge small images** is ticked, because stretching a 640-pixel picture across a page only magnifies its blur.

Take three phone photos of 4032 × 3024 pixels on A4, Auto orientation, small margins:

- The photos are wider than they are tall, so each page is A4 landscape, 841.89 × 595.28 pt.
- Margins of 10 mm are 28.35 pt, leaving an area of 785.20 × 538.59 pt.
- At 96 per inch a photo measures 3024 × 2268 pt. The width allows a scale of 785.20 ÷ 3024 = 0.2597, the height 538.59 ÷ 2268 = 0.2375. The smaller one wins.
- Each photo is drawn at 718.1 × 538.6 pt, or 253.3 × 190.0 mm, with 21.8 mm of paper either side. That spreads 4032 pixels over 9.97 inches, about 404 ppi, well above the 300 ppi print shops ask for.

Each row in the list shows the result of this calculation for the current settings, before anything is built.

**Rotation.** Phone cameras commonly store the sensor's pixels sideways and add an EXIF Orientation tag saying how to turn them. Browsers obey that tag; PDF readers ignore it inside an embedded JPEG. The tool reads the tag with exifr and builds the turn (or the mirror image, for the rarer values 2, 4, 5 and 7) into the page's matrix, so the copied bytes display upright. When metadata is kept, the tag itself is reset to 1 so that no reader can turn the picture a second time.

**Metadata.** A JPEG file is a chain of marked segments. With the box ticked, the tool walks that chain and leaves out APP1 to APP13 and APP15 (EXIF with its GPS block, camera details, timestamps and embedded thumbnail, plus XMP, the ICC profile and IPTC captions), along with comment segments and anything stored after the end-of-image marker, where some phones append a depth or HDR map. APP0 (JFIF) and APP14 (Adobe, which tells decoders how CMYK data is stored) stay. The compressed pixel data is passed through byte for byte.

## Use cases & limitations

Typical jobs: turning photos of receipts or a signed form into one attachment, sending a set of whiteboard shots as a single file, or bundling phone scans for an upload portal that accepts only PDF. If an expenses system expects A4 pages, choose A4 with small margins; for reading on screen, Fit keeps each page the shape of its photo.

Expect the PDF to weigh about the same as the images that went in, since JPEGs are not recompressed. Three 3 MB photos make a PDF of roughly 9 MB. If that's over an upload limit, shrink the photos first with the [image compressor](/tools/image-compressor/).

Other limits:

- One image per page, with no captions, grids or OCR, so the text in a photographed document isn't searchable.
- Fit pages are capped at 200 inches (14,400 pt) per side, the largest page Acrobat will open; bigger images are scaled down to suit.
- Images that pass through a canvas are capped at 16.7 megapixels (4096 × 4096), the canvas ceiling in iOS Safari. JPEGs, and PNGs up to 40 megapixels, skip the canvas and keep their full resolution.
- Animated GIFs contribute their first frame only. 16-bit PNGs are stored at 8 bits per channel.
- pdf-lib labels each picture plain RGB, and PDF readers follow that label rather than a colour profile inside the JPEG, so wide-gamut (Display P3) photos can look slightly flatter than in the Photos app.

## Privacy note

Images are read with the browser's File API and assembled by code that is already part of this page; none of their bytes are sent anywhere. The metadata step matters more than it might seem: PDFs get forwarded, and a JPEG embedded with its EXIF can be extracted intact, coordinates included. The finished PDF's own information fields hold only the file name as its title, the creation time and pdf-lib as the producer. For photos you also share on their own, the [EXIF remover](/tools/exif-remover/) cleans individual files, and the [guide to EXIF data and privacy](/guides/exif-data-privacy/) explains what each field gives away.
