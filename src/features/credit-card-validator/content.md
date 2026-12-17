---
name: Credit Card Validator
title: 'Credit Card Validator: Luhn Check & Card Type | PrivacyKit'
description: Check a card number with the Luhn algorithm, every doubling step shown, and identify Visa, Mastercard, Amex and six other networks. Works offline in your browser.
category: text
keywords:
  - credit card validator
  - luhn check
  - luhn algorithm calculator
  - credit card number checker
  - check credit card number
  - card type from number
  - mod 10 check
  - credit card checksum
  - test credit card numbers
  - iin lookup
icon: credit-card
related:
  - text-redactor
  - barcode-generator
  - regex-tester
  - number-base-converter
  - iban-validator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What does a credit card validator check?"
    a: >-
      A credit card validator checks that a card number is well formed: its
      Luhn (mod 10) checksum works out and its length suits the network named
      by its first digits. This one also prints the full working and the check
      digit a failing number would need. No validator can say whether the card
      exists or has credit, because only the issuing bank knows that.
  - q: "How does the Luhn algorithm work?"
    a: >-
      The Luhn algorithm doubles every second digit, counting leftwards from
      the check digit, takes 9 off any doubled result above 9, then adds every
      digit together; a valid number gives a total that is a multiple of 10.
      For 4012 8888 8888 1881 the total is 90. The last digit is picked to make
      the total come out right, which is why it is called the check digit.
  - q: "Does a valid card number mean the card is real?"
    a: >-
      A card number that passes the Luhn check is not necessarily real: one in
      every ten random strings of digits passes by chance. A pass shows only
      that the digits were not mistyped. Whether the account exists, is open
      and has funds is known only to the issuing bank, and a merchant finds
      out by asking for an authorisation through a payment gateway.
  - q: "How do I find the card type from the number?"
    a: >-
      The card type comes from the first digits, the issuer identification
      number (IIN, often called the BIN): 4 is Visa, 51–55 and 2221–2720 are
      Mastercard, 34 and 37 are American Express, 6011 and 65 are Discover,
      3528–3589 is JCB and 62 is UnionPay. The validator matches the longest
      prefix it knows as you type, so it usually names the network within
      two to four digits.
  - q: "What test credit card numbers can I use?"
    a: >-
      Test credit card numbers are Luhn-valid numbers that payment processors
      publish for sandbox use, such as 4242 4242 4242 4242 (Visa), 5555 5555
      5555 4444 (Mastercard) and 3782 822463 10005 (American Express). They
      pass format checks like this one and are declined by live payment
      systems. The table on this page lists one or more per network, and the
      buttons above the result load them.
  - q: "How many digits are in a credit card number?"
    a: >-
      A credit card number has 16 digits in most cases, but American Express
      uses 15, Diners Club cards starting with 36 use 14, and Visa, Discover,
      JCB, UnionPay and Maestro issue some numbers of up to 19 digits.
      ISO/IEC 7812 caps the length at 19, and the final digit is always the
      Luhn check digit.
  - q: "Is it safe to type my card number into this page?"
    a: >-
      A card number typed here is never sent anywhere: the Luhn check and the
      network lookup run as JavaScript inside your browser tab, and the page
      keeps working with the network disconnected. Autocomplete is switched
      off on the field so the browser does not offer to save it. For testing,
      the published test numbers do the same job with no real card involved.
---

This credit card validator answers two questions about a card number without asking anyone else: is the checksum right, and which network issued it? Type or paste the digits and the Luhn arithmetic is laid out column by column, so you can see exactly where a failing number goes wrong.

## How to use

1. Type or paste into **Card number**. Spaces, hyphens and dots are ignored, so `4012-8888-8888-1881` works as pasted.
2. Read the badge beside **Result**. *Valid* means the Luhn sum is a multiple of 10 and the length suits the detected network; *Check length* means the checksum passes but a digit is probably missing or extra.
3. Scan the step-by-step strip to see which digits were doubled and what each one adds. When a number fails, the **Check digit** figure shows the last digit that would have passed.
4. Press a button under **Load a published test number** to try a sandbox number for each network, or **Copy** to take the number grouped the way it is printed on the card.

## How it works

The Luhn algorithm (also called mod 10) validates a card number by doubling every second digit from the right, taking 9 off any doubled result above 9, and checking that the sum of all the digits is a multiple of 10. Hans Peter Luhn of IBM [patented the method in 1960](https://patents.google.com/patent/US2950048A/en), and [ISO/IEC 7812](https://www.iso.org/standard/70484.html) makes it the check digit scheme for payment card numbers.

Here it is for the Visa test number 4012 8888 8888 1881, counting from the right. The check digit 1 is added as it is; the 8 beside it is doubled to 16, which counts as 7. The eight doubled digits (8, 1, 8, 8, 8, 8, 1 and 4, reading leftwards) contribute 7 + 2 + 7 + 7 + 7 + 7 + 2 + 8 = 47, and the eight untouched ones contribute 1 + 8 + 8 + 8 + 8 + 8 + 2 + 0 = 43. The total is 90, a multiple of 10, so the number passes. Change the final 1 to a 4 and the total becomes 93, which fails.

Doubling is what makes Luhn better than a plain digit sum: every one-digit typo shifts the total by something other than a multiple of 10, and swapping two neighbouring digits is caught too, apart from 09 and 90.

The network comes from the first digits, the issuer identification number. The tool matches the longest prefix it knows, then checks the length against what that network issues:

| Network | Starts with | Lengths |
|---|---|---|
| Visa | 4 | 13, 16, 19 |
| Mastercard | 51–55, 2221–2720 | 16 |
| American Express | 34, 37 | 15 |
| Discover | 6011, 644–649, 65 | 16–19 |
| JCB | 3528–3589 | 16–19 |
| UnionPay | 62 | 16–19 |
| Diners Club | 30, 36, 38–39 | 14–19 |
| Maestro | 5018, 5020, 5038, 5893, 6304, 6759, 6761–6763 | 12–19 |
| Mir | 2200–2204 | 16–19 |

## Test card numbers

These pass the Luhn check and appear in the sandbox documentation of payment processors such as Stripe and Braintree. Live payment systems decline them, which is the point: a checkout form can be tested end to end without a real card.

| Network | Test number |
|---|---|
| Visa | 4242 4242 4242 4242 |
| Visa | 4111 1111 1111 1111 |
| Visa | 4012 8888 8888 1881 |
| Mastercard | 5555 5555 5555 4444 |
| Mastercard (2-series) | 2223 0031 2200 3222 |
| American Express | 3782 822463 10005 |
| American Express | 3714 496353 98431 |
| Discover | 6011 1111 1111 1117 |
| JCB | 3566 0020 2036 0505 |
| UnionPay | 6200 0000 0000 0005 |
| Diners Club | 3622 720627 1667 |
| Maestro | 6304 0000 0000 0000 |

## Use cases & limitations

Developers add a Luhn check to checkout forms because catching a mistyped number before it reaches the gateway saves a failed authorisation. Testers use it to confirm fixtures are well formed, and the same rule guards other identifiers, including the IMEI on every phone. Retail barcodes use a different mod 10 scheme with weights of 3 and 1, which the [barcode generator](/tools/barcode-generator/) works through.

The big limitation: a valid checksum is not a real card. Exactly one in ten random digit strings passes, so passing proves only that the number is not mistyped. Whether the account exists, is open, has funds or belongs to the person typing it can only be answered by the issuing bank, through an authorisation that no offline check can make. Network detection is coarse too. The co-branded range 622126–622925 shows as UnionPay although those cards also run on Discover's network, and regional schemes such as RuPay and Verve, whose prefixes overlap the big networks, are not identified.

## Privacy note

Nothing typed into this validator is transmitted. The checks run as JavaScript in this tab, the field sits outside any form that could submit it, and autocomplete is off so the browser does not offer to remember it. If you need to share a log or screenshot that contains card numbers, mask them first with the [text redactor](/tools/text-redactor/).
