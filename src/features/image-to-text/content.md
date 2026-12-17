---
name: Image to Text (OCR)
title: "Image to Text OCR: Extract Text from Photos & PDFs | PrivacyKit"
description: "Pull the text out of photos, screenshots and scanned PDFs with Tesseract OCR running in your browser. English text; copy it or save a .txt. Nothing is uploaded."
category: images
keywords:
  - image to text
  - ocr
  - extract text from image
  - photo to text
  - screenshot to text
  - scanned pdf to text
  - picture to text
  - text recognition
  - tesseract ocr online
  - copy text from image
icon: text-recognition
related:
  - pdf-to-jpg
  - jpg-to-pdf
  - qr-code-reader
  - exif-remover
  - word-counter
  - text-diff
  - image-resizer
  - pdf-to-text
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: Are my images or PDFs uploaded to a server for OCR?
    a: >-
      No. The file is decoded and drawn onto a canvas inside this tab, and that
      canvas is handed to a Web Worker in the same tab where Tesseract runs as
      WebAssembly. The only network traffic is the engine and the English
      model (about 4.5 MB together), both fetched from privacykit.dev on first
      use; no request ever contains your picture or the words read from it. Open
      your browser's developer tools on the Network tab while a page is being
      read and you will see nothing go out.
  - q: Why does the recognised text have mistakes in it?
    a: >-
      Almost always because of the pixels rather than the engine. The usual
      culprits are text that is too small (lines under about 20 pixels tall),
      motion blur, shadows across the page, low contrast such as grey type on
      coloured paper, a tilted or curved page, and decorative fonts. The
      classic confusions are 0 and O, 1, l and I, and "rn" read as "m". Photograph the page flat, in even light, filling the frame, or scan it at
      300 dpi, then crop to just the text. The dashed boxes on the preview
      show which words Tesseract was unsure of, so check those first.
  - q: Can it read handwriting?
    a: >-
      Not reliably. The English model was trained on lines of text rendered
      from computer fonts, so neat, separated block capitals sometimes come through, but
      joined-up handwriting, signatures and notes in the margin mostly turn
      into nonsense or are skipped. Handwriting recognition needs a model
      trained on handwriting, which this tool does not include.
  - q: Which languages does this OCR support?
    a: >-
      English only, for now. Each Tesseract language is a separate model, and
      we ship just the English one to keep the first download small. Other
      languages in the Latin alphabet partly survive but lose letters the
      model does not know: in our test, "Die Straße führt über die Brücke"
      came back as "Die StraBe fuhrt uber die Briicke". Cyrillic and Greek
      turn into look-alike Latin nonsense ("Привет мир" became "MpuseT mup"),
      and other scripts such as Arabic, Hebrew, Chinese or Japanese fare no
      better.
  - q: What does the confidence percentage mean?
    a: >-
      It is Tesseract's own estimate, not a measured accuracy. Every word gets
      a score from 0 to 100 derived from the neural network's character
      probabilities, and the figure shown is the average over all words.
      85% and above is marked high confidence and usually means clean,
      well-lit text; 60 to 84% means most words are right but names, numbers
      and codes deserve a second look; below 60% expect real errors. A page
      at 96% can still hold one wrong digit, so always check amounts and
      reference numbers against the image.
  - q: Can it turn a scanned PDF into a searchable PDF?
    a: >-
      No. It reads the pages and gives you plain text to copy or save as a
      .txt file; it does not write an invisible text layer back into the PDF.
      For a searchable copy of a long scan, a desktop tool such as the
      open-source OCRmyPDF does exactly that, also using Tesseract. If your
      PDF already has selectable text, the tool tells you when it opens the
      file, and copying from a PDF reader will be more exact than OCR.
  - q: Why does the first file take longer than the rest?
    a: >-
      The first run downloads and starts the engine and the English model,
      about 4.5 MB in all. In our tests that start-up took under 2 seconds on
      a 50 Mbps connection and under 4 seconds at 20 Mbps. Every later file
      in the same visit reuses the running engine: a screenshot or a sparse
      page reads in well under a second, and a dense A4 page of about 700
      words scanned at 300 dpi took about 5 seconds. The model is also kept in
      your browser's IndexedDB storage, so the next visit skips its download.
  - q: How do I get text out of a table or a two-column page?
    a: >-
      Two clean columns of prose are usually detected and read one after the
      other. Tables are harder: each row comes back as a line with the cells
      separated by single spaces, and the grid itself is lost. Choose
      **Keep line breaks**, paste the result into a spreadsheet and split it
      into columns, or crop each column of the table into its own image and
      read them separately so the values stay in order.
---

## How to use

1. Drop a photo, screenshot or scanned PDF onto the box, click it to browse, or paste a screenshot straight from the clipboard with Ctrl+V (Cmd+V on a Mac). A batch can hold up to 20 images; PDFs are read one at a time.
2. For a PDF, leave **All pages** selected, or choose **Only these** and type a range such as `2-4, 9`. Each page is rendered at 300 dpi before it is read.
3. Reading starts on its own. On the first run the status line reports the engine and English model arriving; after that a progress bar follows each page, and **Cancel** stops the job but keeps whatever has already been read.
4. Look over the **Recognised text** box and the confidence figure. The preview below it outlines every line Tesseract found, with dashed amber boxes around words it scored under 60%: that is where mistakes hide. Choose **Outline words** and hover a box to see a single word's score.
5. Pick **Keep line breaks** for receipts, forms and lists, or **Join lines into paragraphs** for prose headed into a document, then press **Copy** or **Download .txt**. Switching between the two rebuilds the text instantly from the stored result.

## How it works

Tesseract started life at Hewlett-Packard in the 1980s and was released as open source in 2005. This page runs Tesseract 5, compiled to WebAssembly by the tesseract.js project, inside a Web Worker, so the page keeps responding while the engine is busy.

Recognition happens in two passes. Layout analysis comes first: Tesseract separates ink from background, finds connected blobs of dark pixels, strings them into text lines along shared baselines, and groups those lines into paragraphs and blocks. It also looks for column gaps, so a two-column article is read down one column and then the next rather than straight across.

The second pass is the neural network behind the engine's LSTM label. Each line is cut out, scaled to a height of 36 pixels, and read as a run of thin vertical slices from left to right. A 3 × 3 convolution picks out local strokes, one long short-term memory (LSTM) layer sweeps down each slice to summarise it, and further LSTM layers run along the line forwards and backwards, so every character is judged with its neighbours on both sides in view. That context is how the network separates a lowercase l from a capital I or the digit 1. For every slice it outputs a probability for each character it knows; a beam search then picks the likeliest string, nudged towards real English words by a built-in word list. Those same probabilities produce the per-word confidence scores, and the overall figure is their average. The English model itself was trained on lines of text rendered from fonts, which matters for the limits below.

Since every line is squeezed or stretched to that fixed height, the number of pixels per letter decides accuracy more than anything else. A 10 pt letter is 10/72 of an inch tall, so at 300 dpi its em square spans about 42 pixels and a lowercase x about 21; at 72 dpi the same x is barely 5 pixels high and the network is guessing. That is why PDF pages are rendered at 300 dpi here, an A4 page becoming 2480 × 3507 pixels, and why images whose lines measure under 20 pixels tall get a second reading at double size. In testing, a 520 × 120 pixel screenshot of 13 px interface text scored 88% on the first pass and put a stray quote mark in front of "Your"; enlarged 2×, it scored 95% with no errors, so that reading was kept.

Very large images go the other way. Anything over 12 megapixels is scaled down first: a 48-megapixel phone photo of 8064 × 6048 becomes 4000 × 3000, still plenty for receipt-sized print, and reads in a quarter of the time. Transparent areas are flattened onto white, or they would reach the engine as black and swallow dark text.

## Use cases & limitations

Typical jobs: copying a paragraph out of a screenshot someone sent you, lifting the reference number off a photographed invoice or parking fine, turning a scanned letter into text you can edit, or getting the words out of an image-only PDF so they can be searched and quoted. If your photos need to become one document first, [JPG to PDF](/tools/jpg-to-pdf/) assembles them, and the [word counter](/tools/word-counter/) will tally what comes out.

Where it struggles:

- **Handwriting.** The model learned from printed fonts. Tidy block capitals sometimes work; cursive mostly does not.
- **Tables.** Each row comes back as one line with cells separated by spaces, and the grid structure is gone.
- **Busy layouts.** Clean columns usually separate correctly, but forms full of boxes, magazine spreads and text wrapped around pictures can be read out of order.
- **Rotation and tilt.** Pages are not turned upright automatically, so a scan lying on its side or upside down produces gibberish; rotate it first. Small tilts are tolerated, but not for long: on a dense test page, 2° cost nothing, 6° lost about 30% of the words we checked, and at 10° almost nothing usable came back.
- **Poor photos.** Blur, glare, shadows, faint or low-contrast print, perspective from shooting at an angle, and low resolution all cost accuracy, and no setting here can recover detail the camera never captured.
- **English only.** Letters English does not use, such as ß and ü, are misread, and other alphabets are not recognised at all.

## Privacy note

The documents people most want to OCR are receipts, driver licences, passports, payslips, medical letters and bank statements, which are exactly the papers that should not be copied onto a stranger's server just to read them back. Here the file is decoded in your tab, drawn on a canvas, and passed to Tesseract in a worker on the same page. The engine and English model come from privacykit.dev itself, never a third-party CDN, and the model is then kept in your browser's IndexedDB storage. Your image and the text read from it are never sent anywhere. Photos taken on a phone can also carry GPS coordinates in their metadata, so if you plan to share the original elsewhere, run it through the [EXIF remover](/tools/exif-remover/) first.
