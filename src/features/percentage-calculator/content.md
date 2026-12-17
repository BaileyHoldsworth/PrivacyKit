---
name: Percentage Calculator
title: "Percentage Calculator: Increase, Decrease & Change | PrivacyKit"
description: Percentage calculator for X% of Y, percent change, increases, decreases, percentage difference and reverse percentages, with the working shown, in your browser.
category: math
keywords:
  - percentage calculator
  - percent calculator
  - percentage increase calculator
  - percentage decrease calculator
  - percentage change calculator
  - percentage difference calculator
  - reverse percentage calculator
  - what percent of
  - percent of a number
  - calculate percentage
  - percent off calculator
icon: percentage
related:
  - number-base-converter
  - aspect-ratio-calculator
  - date-calculator
  - random-number-generator
  - unit-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I calculate a percentage of a number?"
    a: >-
      A percentage of a number is the percentage divided by 100, times the number, so 7.5% of
      2,400 is 7.5 ÷ 100 × 2,400 = 180. The order doesn't matter, which gives
      a handy mental shortcut: 8% of 50 is the same as 50% of 8, which is 4.
      Type both numbers into **Percentage of a number** and the working line
      shows the sum with your values in it.
  - q: "How do you calculate a percentage increase?"
    a: >-
      A percentage increase is the new value minus the old value, divided by
      the old value and multiplied by 100. A salary rising from $68,000 to $71,400 is (71,400 −
      68,000) ÷ 68,000 × 100 = 5%. When the new value is smaller the same
      formula gives a negative number, which is a percentage decrease; the
      calculator labels the result as an increase or a decrease for you.
  - q: "What is the difference between percentage change and percentage difference?"
    a: >-
      Percentage change is measured against a starting value and has a
      direction; percentage difference is measured against the average of
      two values and has none. Going from 40 to 50 is a 25% increase and
      going from 50 to 40 is a 20% decrease, yet the percentage difference
      between 40 and 50 is 22.22% either way, because the gap of 10 is
      divided by their average, 45.
  - q: "How do I find the original price before a percentage was added?"
    a: >-
      The original price is the final amount divided by 1 plus the percentage written as a decimal.
      A $253 bill that includes 10% GST was $230 before tax, since 253 ÷ 1.1
      = 230. Taking 10% off $253 gives $227.70, which is wrong because the
      tax was charged on the smaller pre-tax price. For a discount, divide
      by 1 minus the rate: a $68 sale price after 15% off started at $80.
  - q: "Why doesn't a 10% increase followed by a 10% decrease get back to the start?"
    a: >-
      A 10% rise and a 10% fall don't cancel out because the second
      percentage is taken from a bigger base than the first. 500 up 10% is 550, and 550 down 10% is 495, so you finish 1%
      below where you began. In general a rise of r% followed by a fall of
      r% leaves 1 − (r ÷ 100)² of the original, so a 50% gain then a 50% loss
      wipes out a quarter.
  - q: "What is the difference between a percent and a percentage point?"
    a: >-
      A percentage point is the plain gap between two percentages, while a
      percent change is relative. An interest rate moving from 4% to 5% has
      risen by one percentage point, but that is a 25% increase in the rate
      itself. Enter 4 and 5 in **Percentage change** to see the 25%; news
      reports that blur the two can make small moves sound dramatic or the
      reverse.
  - q: "How does this percentage calculator round its answers?"
    a: >-
      The percentage calculator rounds half away from zero on the decimal digits, to anywhere from 0
      to 10 places (2 by default), and marks a rounded answer with ≈ in its
      working line. That means 2.675 shows as 2.68, not the 2.67 a naive
      binary calculation produces. Values carry about 15 significant digits,
      and anything over a quadrillion switches to scientific notation.
---

A percentage calculator answers one of six questions, and the hard part is usually knowing which one you are asking. "What is 12% of 350?", "42 is what percent of 350?" and "what was the price before 12% was added?" use the same three numbers but three different formulas. Each box above handles one question, recalculates as you type and prints the formula with your own numbers substituted, so you can check the arithmetic or copy the method into a spreadsheet.

## How to use

1. Find the calculator whose sentence matches your question. Each reads like the question itself, for example "From 80 to 92" for a percentage change.
2. Type your numbers. Grouped and decimal styles such as 1,250.5 or 1.250,5 are both accepted, and a trailing % sign is ignored.
3. For **Add or take off a percentage** and **Reverse percentage**, pick the direction from the drop-down: increase or decrease, more or less.
4. Read the answer in large type and the working line beneath it. Press **Copy** to take the answer.
5. Change **Round answers to** if you need more or fewer decimal places. All six answers update together.

## How it works

The percentage calculator turns each question into one fixed formula, evaluates it with your numbers, then rounds the answer on its decimal digits. These are the formulas:

| Question | Formula | Example |
|---|---|---|
| X% of Y | X ÷ 100 × Y | 12% of 350 = 42 |
| X is what % of Y | X ÷ Y × 100 | 42 ÷ 350 × 100 = 12% |
| Change from A to B | (B − A) ÷ A × 100 | 185 to 148 = 20% decrease |
| Increase Y by X% | Y × (1 + X ÷ 100) | 350 × 1.12 = 392 |
| Decrease Y by X% | Y × (1 − X ÷ 100) | 350 × 0.88 = 308 |
| Difference of A and B | \|A − B\| ÷ ((A + B) ÷ 2) × 100 | 40 and 60 = 40% |
| Original before X% rise | B ÷ (1 + X ÷ 100) | 59.40 ÷ 1.1 = 54 |

Take a weekly rent that goes from $480 to $552. The change is (552 − 480) ÷ 480 × 100 = 72 ÷ 480 × 100 = 15%, an increase. If the landlord later cut it by 15%, you would pay 552 × 0.85 = $469.20, not $480, because the cut comes off the larger figure. To get from $552 back to the original you divide instead: 552 ÷ 1.15 = $480, which is what the reverse calculator does.

Two details keep the answers trustworthy. First, rounding works on decimal digits rather than the binary value a computer stores: 2.675 is held internally as 2.67499999…, so the usual `Math.round(x × 100) ÷ 100` trick returns 2.67, while this tool returns 2.68. Any answer that was rounded shows ≈ instead of = in its working. Second, noise like 0.1 + 0.2 = 0.30000000000000004 is trimmed to 15 significant digits before display, and numbers are shown in your browser's locale, so a reader in Germany sees 1.234,5 where an Australian sees 1,234.5.

## Use cases & limitations

Shoppers work out what 30% off really saves, small businesses strip 10% GST out of a receipt total, students check homework, and anyone comparing a pay rise, a rent increase or a jump in quarterly sales wants the change as a percentage. To shift a date by a number of days rather than a value by a percentage, the [date calculator](/tools/date-calculator/) does that arithmetic instead.

Some questions have no answer, and the calculator says so instead of printing a number: a change from 0, a share of 0, and the original before a 100% decrease are all undefined. Percentage difference is meant for two positive quantities. Each box applies a single percentage, so compound growth such as 5% a year for ten years (a factor of 1.05¹⁰, about 1.629) needs the steps chained by hand. And with about 15 significant digits, results on the order of trillions lose their last few cents.
