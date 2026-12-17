---
name: Number to Words Converter
title: Number to Words Converter for Cheques & Ordinals | PrivacyKit
description: Convert a number to words in English, as cardinal, ordinal or cheque text like “one hundred and twenty dollars and 50/100”, and turn words back into digits.
category: math
keywords:
  - number to words
  - numbers to words converter
  - write number in words
  - amount in words
  - cheque amount in words
  - spell out numbers
  - ordinal numbers in words
  - words to numbers
  - dollars in words
  - number spelling
icon: abc
related:
  - number-base-converter
  - word-counter
  - case-converter
  - credit-card-validator
  - iban-validator
  - random-number-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do you write a number in words?"
    a: >-
      To write a number in words, split it into groups of three digits from
      the right, say each group as a number under a thousand, and follow it
      with its scale word: thousand, million, billion and so on. Hyphenate
      the tens and units from twenty-one to ninety-nine. So 3,000,416,019 is
      “three billion four hundred and sixteen thousand and nineteen”, and the
      empty middle group is left out.
  - q: "How do you write a cheque amount in words?"
    a: >-
      A cheque amount is written with the whole currency units in words and
      the cents as a fraction of 100: $120.50 becomes “One hundred and twenty
      dollars and 50/100”. Start at the far left of the line, capitalise the
      first word and rule a line through any space left over, so nothing can
      be added. The Cheque row of the converter produces exactly this form.
  - q: "Is it “one hundred and five” or “one hundred five”?"
    a: >-
      Both are correct: British, Australian and most Commonwealth English say
      “one hundred and five”, while formal American style leaves the “and”
      out. Some American style guides reserve “and” for the decimal point on
      cheques. The British “and” checkbox switches between the two, and also
      controls the “and” before a final group, as in “two thousand and nine”.
  - q: "How do you write decimals in words?"
    a: >-
      Decimals are written by saying the whole part, then “point”, then each
      digit after the point on its own: 3.14 is “three point one four”, not
      “three point fourteen”. For money the decimals are read as cents
      instead, so 7.25 dollars is “seven dollars and twenty-five cents”. The
      converter shows both readings side by side.
  - q: "What comes after a trillion?"
    a: >-
      After a trillion (10¹²) come quadrillion (10¹⁵), quintillion (10¹⁸),
      sextillion (10²¹), septillion (10²⁴), octillion (10²⁷), nonillion
      (10³⁰) and decillion (10³³), each a thousand times the one before.
      This converter names every value up to 999 decillion, a 36-digit
      number, exactly.
  - q: "How do you write ordinal numbers in words?"
    a: >-
      An ordinal number in words changes only its last word: one becomes
      first, two second, three third, five fifth, eight eighth, nine ninth
      and twelve twelfth; words ending in -y swap it for -ieth (twenty,
      twentieth); every other word adds -th. So 121 is “one hundred and
      twenty-first” and 1,000,000 is “one millionth”.
  - q: "How many zeros are in a billion?"
    a: >-
      A billion has nine zeros: 1,000,000,000. That is the short scale used
      in English today, including by the UK government since 1974. The older
      British long scale made a billion a million million (twelve zeros),
      which is why historical texts can disagree. Type “one billion” into the
      Words to number box to see the figure.
---

This number to words converter writes any value up to 36 digits as plain English, as an ordinal, as a money amount and in cheque style, and a second box reads words back into digits. Amounts in words turn up on cheques, contracts, invoices and anywhere a figure must be hard to alter.

## How to use

1. Type the figure into **Number**. Separators are optional: `4075.5`, `4,075.50` and `4 075.50` all give the same result, and a leading minus sign works.
2. Leave **British “and”** ticked for “one hundred and five” (British and Australian usage) or untick it for the American “one hundred five”.
3. Choose the **Currency** for the money and cheque rows, and a **Letter case**. Cheque text always starts with a capital, even in lowercase mode.
4. Copy whichever row you need. The stats underneath give the figure with separators, the ordinal in figures (such as 21st) and a short form like “about 3 billion”.
5. To go the other way, type words into **Words to number**. It understands “twenty-first”, “2.5 billion”, “a hundred” and cheque wording like “dollars and 50/100”.

## How it works

Number words in English are built from groups of three digits, each read as a number under a thousand and followed by its scale word. The converter splits the whole part into those groups from the right using JavaScript BigInt, so no digit is lost to floating-point rounding, then reads each group with a small table of words for 0 to 19 and the tens.

Take 3,000,416,019. The groups are 3, 000, 416 and 019. The first reads “three” plus the scale word billion; 000 contributes nothing, so its scale word (million) is left out; 416 is “four hundred and sixteen thousand”; 019 is nineteen, and because it is the last group, under 100 and follows other words, British usage puts “and” in front. The result is “three billion four hundred and sixteen thousand and nineteen”. With the checkbox off it becomes “three billion four hundred sixteen thousand nineteen”.

The ordinal row swaps only the final word, here nineteen for nineteenth. The money row rounds to two decimal places half up, working on the digits as typed, so 1.005 becomes one dollar and one cent rather than suffering a binary rounding slip. The cheque row keeps the cents in figures as a fraction of 100, the form banks expect.

Reading words back runs the same idea in reverse: unit and tens words add to a running group, “hundred” multiplies it, and each scale word moves the group into the total. Scales must fall in size, so “one thousand two million” is rejected instead of guessed at.

| Scale word | Value | Zeros |
|---|---|---|
| thousand | 10³ | 3 |
| million | 10⁶ | 6 |
| billion | 10⁹ | 9 |
| trillion | 10¹² | 12 |
| quadrillion | 10¹⁵ | 15 |
| quintillion | 10¹⁸ | 18 |
| sextillion | 10²¹ | 21 |
| septillion | 10²⁴ | 24 |
| octillion | 10²⁷ | 27 |
| nonillion | 10³⁰ | 30 |
| decillion | 10³³ | 33 |

## Use cases & limitations

People reach for it when filling in a cheque or a deposit slip, writing a contract clause that states an amount in words and figures, checking an invoice total, or teaching place value. Developers use it to check their own number-spelling code against a known answer. To count the words in the result or change its capitalisation further, the [word counter](/tools/word-counter/) and [case converter](/tools/case-converter/) take it from there.

The limits are deliberate. Only English is supported, with short-scale names (a billion is 10⁹), and Indian lakh and crore grouping is not offered. Scientific notation such as 1.5e6 must be typed out in full. Fractions are read digit by digit after “point”, so the tool will not say “three quarters”. Cheque conventions also vary by bank and country: some want “only” after a whole amount, others write cents in words, so check what your bank prefers before you sign.
