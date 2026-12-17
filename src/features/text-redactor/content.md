---
name: Text Redactor (Hide Personal Info)
title: "Text Redactor: Mask Personal Data Before Sharing | PrivacyKit"
description: Find and mask emails, phone numbers, card numbers, TFNs, IBANs and API keys in text before you paste it into a chatbot or support ticket. Runs in your browser.
category: privacy
keywords:
  - redact text
  - pii redaction
  - remove personal information
  - anonymise text
  - mask email addresses
  - redact before chatgpt
  - data masking
  - sanitise logs
icon: file-text-shield
related:
  - text-encryption
  - url-cleaner
  - jwt-decoder
  - exif-remover
  - text-diff
  - password-leak-checker
  - email-extractor
  - invisible-character-detector
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: Is it safe to paste text into an AI chatbot after redacting it?
    a: >-
      Safer, not automatically safe. Everything highlighted in the preview is
      replaced before you copy, so the chatbot never receives those card
      numbers, addresses or keys. What it does receive is everything else:
      names, places, the story around them. A ticket that says "the customer
      at 14 Wattle Street, Katoomba" still identifies someone after the email
      and phone are masked. Add names and addresses to the custom list, read
      the redacted text, and assume the provider may keep what you send.
  - q: Why wasn't a name or street address redacted?
    a: >-
      Because nothing about them is mechanical. An email has an @ and a
      domain, and a card number has a check digit, but "Dana Whitfield" and
      "Wattle Street" are ordinary words with capitals. Guessing at them would
      also mask every capitalised word at the start of a sentence. Type the
      names, company names and addresses you know are in the text into
      **Custom words to redact** and they are masked wherever they appear.
  - q: Why wasn't my 16-digit number treated as a card number?
    a: >-
      Card numbers carry a Luhn check digit, and the tool only masks digit
      runs that pass it, that are 13 to 19 digits long and that start with 2
      to 6 (the ranges Visa, Mastercard, Amex, Discover, JCB and UnionPay
      use). That is how `4111 1111 1111 1112`, which fails Luhn, is left
      alone while `4111 1111 1111 1111` is masked. If a real card was missed,
      check for a mistyped digit; a mistyped number fails the check too.
  - q: What is the difference between [EMAIL] and [EMAIL_1]?
    a: >-
      Type labels hide which values were the same. Numbered placeholders keep
      that information: the same address becomes `[EMAIL_1]` every time it
      appears, even written in different case, and a second address becomes
      `[EMAIL_2]`. That helps a reader or a chatbot follow who wrote to whom.
      Phone numbers are compared by digits, so `0491 570 156` and
      `+61 491 570 156` share a number. Blocks always use eight █ characters,
      so they don't give away how long the original was.
  - q: How does it recognise TFNs and Medicare numbers?
    a: >-
      By their checksums. A tax file number's nine digits, multiplied by the
      weights 1, 4, 3, 7, 5, 8, 6, 9 and 10, must add up to a multiple of 11.
      A Medicare number's ninth digit must equal the weighted sum of the first
      eight (weights 1, 3, 7, 9, 1, 3, 7, 9) modulo 10. About one random
      nine-digit number in eleven passes the TFN test by chance, so a bare run
      of digits only counts when it is spaced the usual way or labelled "TFN"
      or "Medicare" just before it.
  - q: Can I turn the placeholders back into the real values later?
    a: >-
      Not with this tool. It keeps no mapping between placeholders and
      originals, on purpose, so there is nothing to leak. If you need to
      translate a chatbot's reply back, keep your original text open
      alongside: with numbered placeholders, the preview shows which value
      became `[PHONE_2]`.
  - q: Does my text leave the browser?
    a: >-
      No. Matching is done by JavaScript in this tab, the redacted copy is
      built in memory, and the download is generated on your device. Nothing
      is sent or stored, including your custom word list, which is gone when
      you close the page.
---

## How to use

1. Paste the text into **Text to check**. Press **Load example** to see a sample support ticket containing every type the tool knows.
2. Untick any type you want to keep. For instance, leave IP addresses in when the whole point of the post is a firewall question.
3. Pick a replacement style under **Replace with**: plain labels, numbered placeholders, or blocks.
4. List names, company names, project code names and street addresses under **Custom words to redact**, separated by commas or new lines.
5. Read **What was found**. Highlighted text will be masked; anything not highlighted goes out exactly as written. Then copy or download the **Redacted text**.

Results update as you type. Very long pastes, over 200,000 characters, wait for the **Redact** button and are scanned in slices so the page keeps responding.

## How it works

Each type is a regular expression, and where the format has a checksum, a match must pass that too before it counts.

| Type | What the pattern looks for | Extra check |
|---|---|---|
| Email | name@domain.tld | none |
| Phone | `+` and 8 to 15 digits; Australian 04xx xxx xxx, (0x) xxxx xxxx, 1300 and 1800; North American (415) 555-0132 | digit count |
| IP | four octets 0 to 255, or IPv6 including `::` shorthand | octet range |
| Card | 13 to 19 digits starting 2 to 6, spaces or hyphens allowed | Luhn |
| IBAN | country code, two check digits, account | country length, mod 97 |
| TFN | nine digits, spaced 3-3-3 or after "TFN" | weighted sum, mod 11 |
| Medicare | ten digits starting 2 to 6, plus optional issue number | check digit |
| URL query | an http or https link containing `?` | only the query is masked |
| API keys & secrets | AWS key IDs (AKIA…), GitHub, Slack, Stripe and Google keys, private key blocks, Bearer tokens, values after `password=`, `api_key:` and similar | fixed prefixes |
| JWT | three dot-separated base64url parts, the first two starting `eyJ` | none |
| Date of birth | a date after "DOB", "date of birth" or "born" | label required |

A worked Luhn check: in `4111 1111 1111 1111`, double every second digit from the right. The leading 4 becomes 8, the seven other doubled 1s become 2s (14), and the eight undoubled 1s add 8, for a total of 30. That is a multiple of 10, so it is masked. Change the last digit to 2 and the total is 31, so `4111 1111 1111 1112` stays as it is, along with invoice totals, order numbers and other digits that only look like data.

For TFNs, `123 456 782` gives 1×1 + 2×4 + 3×3 + 4×7 + 5×5 + 6×8 + 7×6 + 8×9 + 2×10 = 253, which is 11 × 23, so it passes.

When two patterns overlap, the longer match wins: an email address sitting inside a link's query string is covered by the query mask. With URLs, the scheme, host and path stay readable, so `https://portal.example.com/reset?token=8f2c91e7` becomes `https://portal.example.com/reset?[URL_QUERY]`. Paths can contain identifiers too, so check them.

## Use cases & limitations

The typical moment is just before pasting: a customer's email into a chatbot to draft a reply, an application log into a GitHub issue, a config file into a forum post, a ticket thread to an outside vendor. If the text has to arrive intact but private, [encrypt it](/tools/text-encryption/) instead. For links you only want to tidy, the [URL cleaner](/tools/url-cleaner/) strips tracking parameters and leaves the rest working, and the [JWT decoder](/tools/jwt-decoder/) shows what a token contains before you decide whether it matters.

What it can't do matters as much:

- **Names, addresses and prose.** "My daughter's school in Katoomba" identifies a family without containing a single pattern. Use the custom list for the names you know about, and read the output.
- **Formats it doesn't know.** Older eight-digit TFNs, unspaced and unlabelled TFNs and Medicare numbers, US Social Security numbers, UK National Insurance numbers, passport and licence numbers, and phone numbers written in unusual groupings are not detected.
- **False positives.** A spaced nine-digit reference number has roughly a one-in-eleven chance of passing the TFN check and being masked. That errs on the safe side, but it can remove something you meant to keep.
- **Text only.** Words inside a screenshot or PDF aren't visible to it. For photos, the [EXIF remover](/tools/exif-remover/) deals with the hidden location and camera data.

## Privacy note

The redactor is JavaScript running in this tab. Your text, the custom word list and the redacted copy are never transmitted, logged or saved, and the download is assembled on your device. You can watch the network tab while pasting to confirm that no request goes out.
