---
name: Roman Numeral Converter
title: "Roman Numeral Converter: Numbers to Roman & Back | PrivacyKit"
description: Roman numeral converter that works both ways, explains why a numeral like IIII or IC is invalid, and writes numbers up to 3,999,999 with overlines, in your browser.
category: math
keywords:
  - roman numeral converter
  - roman numerals
  - roman numerals to numbers
  - numbers to roman numerals
  - roman numeral translator
  - roman numeral year
  - 2026 in roman numerals
  - roman numeral chart
  - roman numerals 1 to 100
  - vinculum roman numerals
  - what is mcmxcix
icon: building-arch
related:
  - number-base-converter
  - date-calculator
  - week-number
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do you write 2026 in Roman numerals?"
    a: >-
      2026 in Roman numerals is MMXXVI: MM for 2,000, XX for 20 and VI for 6,
      written from largest to smallest. The years either side follow the same
      pattern, MMXXV for 2025 and MMXXVII for 2027. Press **This year** in the
      converter to get the current year whenever you visit.
  - q: "Why is 4 written IV and not IIII?"
    a: >-
      The number 4 is written IV in the standard form because a smaller
      symbol placed before a larger one is subtracted, and that rule also
      caps any symbol at three repeats. IIII is still common on clock faces,
      where it balances VIII on the other side of the dial, and Roman
      inscriptions used it freely. The converter flags IIII as non-standard
      and shows IV instead.
  - q: "Why can't 99 be written IC?"
    a: >-
      99 can't be written IC because I may only be subtracted from the next
      two symbols up, V and X. So 99 is built in two parts, XC for 90 and IX
      for 9, giving XCIX. The same rule turns 49 into XLIX rather than IL,
      and 999 into CMXCIX rather than IM.
  - q: "What is the largest number in Roman numerals?"
    a: >-
      The largest number in standard Roman numerals is 3,999, written
      MMMCMXCIX, because M (1,000) may repeat only three times. A bar over a
      symbol, called a vinculum, multiplies it by 1,000, which stretches the
      range to 3,999,999: M̅M̅M̅C̅M̅X̅C̅I̅X̅CMXCIX. Tick **Use overlines** to
      convert numbers that size.
  - q: "Is there a Roman numeral for zero?"
    a: >-
      Roman numerals have no symbol for zero, since the system was built for
      counting and tallying rather than place-value arithmetic. When medieval
      scholars needed one, around AD 725 in tables for working out the date
      of Easter, they wrote the word nulla or its first letter, N. The
      converter explains this when you enter 0.
  - q: "How do I read a Roman numeral year like MCMLXXXIV?"
    a: >-
      A Roman numeral year is read by splitting it into the largest pieces
      you recognise and adding them: M (1,000), CM (900), LXXX (80) and IV
      (4) make 1984. Whenever a smaller symbol sits before a larger one,
      those two form a single subtracted pair. Paste the numeral into the
      converter and the breakdown line shows exactly this split.
  - q: "How do I type a Roman numeral with a line over it?"
    a: >-
      A Roman numeral with a line over it can be typed here by putting an
      underscore before the letter, so `_X` becomes X̅ (10,000). Pasting a
      letter followed by the Unicode [combining overline](https://www.unicode.org/charts/PDF/U0300.pdf) (U+0305) or macron
      also works. The converter's own output uses U+0305, which most fonts
      draw as a bar over the preceding letter.
---

This Roman numeral converter turns numbers into numerals and numerals back into numbers as you type, and it is strict about spelling: a numeral such as IIII, VX or IC is rejected with the specific rule it breaks and the standard form you probably meant. Numbers from 1 to 3,999 use the ordinary symbols, and overline notation extends that to 3,999,999.

## How to use

1. Type a number in **Number** or a numeral in **Roman numeral**. The other box fills in, and lower case letters are fine.
2. Read the large line underneath, and the breakdown beneath it, which splits the numeral into thousands, hundreds, tens and units.
3. If a numeral is rejected, the message under the box names the rule and gives the standard spelling.
4. For 4,000 and above, tick **Use overlines**. Type `_V` for V̅ when entering overlined letters.
5. Press **Copy** beside either box to copy its contents.

## How it works

The Roman numeral converter writes a number one decimal place at a time from a fixed table of seven symbols and six subtractive pairs, and it reads a numeral back by checking it against those same rules.

| Symbol | I | V | X | L | C | D | M |
|---|---|---|---|---|---|---|---|
| Value | 1 | 5 | 10 | 50 | 100 | 500 | 1,000 |

Take 3,494. The thousands digit is 3, so MMM. The hundreds digit is 4, which is the subtractive pair CD (500 less 100). The tens digit is 9, the pair XC (100 less 10). The units digit is 4, the pair IV. Joined together that is MMMCDXCIV, and the breakdown line reads MMM (3,000) + CD (400) + XC (90) + IV (4) = 3,494.

### The subtractive rules

Modern usage settled on a short list of rules, and together they give every number from 1 to 3,999 exactly one correct spelling:

- Symbols run from largest to smallest and are added up.
- A smaller symbol before a larger one is subtracted, but only in six pairs: IV (4), IX (9), XL (40), XC (90), CD (400) and CM (900). Only I, X and C subtract, each from the next two symbols up.
- Only one symbol is subtracted at a time, so 8 is VIII, never IIX.
- I, X, C and M repeat at most three times in a row; V, L and D never repeat.

With overlines on, the overlined part is read as a number of thousands and must come first, and the rest must be under 1,000: 12,345 is X̅I̅I̅CCCXLV.

Years you are likely to need:

| Year | Numeral | Year | Numeral |
|---|---|---|---|
| 1900 | MCM | 2020 | MMXX |
| 1950 | MCML | 2024 | MMXXIV |
| 1990 | MCMXC | 2025 | MMXXV |
| 1999 | MCMXCIX | 2026 | MMXXVI |
| 2000 | MM | 2027 | MMXXVII |
| 2001 | MMI | 2030 | MMXXX |
| 2010 | MMX | 2100 | MMC |

## Use cases & limitations

People reach for it to date a building or a film's copyright line, plan a tattoo or an engraved anniversary year, number book chapters, outlines and Super Bowls, and check homework. For other number systems, such as binary or hexadecimal, the [number base converter](/tools/number-base-converter/) does the same job.

The strict rules describe modern convention, not every historical text. Ancient inscriptions show IIII, and even XIIX for 18, and those forms are flagged here as non-standard rather than read. Fractions, zero and negative numbers have no standard numerals, and overline notation was never fully standardised, so a few older sources write large numbers in other ways.
