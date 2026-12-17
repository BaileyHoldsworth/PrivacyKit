---
name: Unit Converter
title: "Unit Converter: Length, Weight, Temperature and More | PrivacyKit"
description: Convert length, weight, temperature, volume, area, speed, time, pressure and energy using exact definitions, with the value in every unit shown at once.
category: math
keywords:
  - unit converter
  - metric converter
  - convert units
  - cm to inches
  - kg to lbs
  - celsius to fahrenheit
  - litres to gallons
  - kpa to psi
  - kj to calories
  - km to miles
  - imperial to metric
icon: ruler-measure
related:
  - number-base-converter
  - color-converter
  - timezone-converter
  - unix-timestamp-converter
  - random-number-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How many centimetres are in an inch?"
    a: >-
      An inch is exactly 2.54 centimetres. The figure is a definition, not a
      measurement: since the international yard and pound agreement of 1959,
      the inch has been fixed at 0.0254 metres. A 27-inch screen diagonal is
      therefore exactly 68.58 cm, and 1 cm is about 0.3937 inches.
  - q: "How do I convert Celsius to Fahrenheit?"
    a: >-
      To convert Celsius to Fahrenheit, multiply by 9/5 (that is, 1.8) and
      add 32. A warm day of 25 °C is 25 × 1.8 + 32 = 77 °F, and body
      temperature of 37 °C is 98.6 °F. Going the other way, subtract 32 and
      multiply by 5/9. The two scales agree at exactly one point, −40, where
      −40 °C and −40 °F are the same temperature.
  - q: "Why is 0 °C not 0 °F?"
    a: >-
      0 °C and 0 °F are different temperatures because the two scales start
      from different zero points as well as using different-sized degrees.
      0 °C is where water freezes, which is 32 °F; 0 °F is about −17.8 °C.
      That is why temperature needs an offset, unlike length or mass. A
      change in temperature has no offset: a rise of 10 °C is a rise of
      18 °F, and the difference tickbox converts that way.
  - q: "How many pounds are in a kilogram?"
    a: >-
      One kilogram is about 2.20462 pounds, because the pound is defined as
      exactly 0.45359237 kg and 1 ÷ 0.45359237 = 2.2046226218... For a quick
      mental estimate, double the kilograms and add 10%: 70 kg is roughly 140
      + 14 = 154 lb, against an exact 154.32 lb.
  - q: "What is the difference between a US gallon and an imperial gallon?"
    a: >-
      A US gallon is 3.785411784 litres (defined as 231 cubic inches), while
      an imperial gallon is 4.54609 litres exactly, about 20% larger. The
      pints and fluid ounces differ too: a US pint holds 16 US fluid ounces
      (473 mL) and an imperial pint 20 imperial fluid ounces (568 mL), yet
      the US fluid ounce (29.57 mL) is the larger of the two ounces.
  - q: "How do I convert kilojoules to calories?"
    a: >-
      To convert kilojoules to food Calories (kilocalories), divide by 4.184.
      An Australian food label showing 8,700 kJ, the reference daily intake,
      equals about 2,079 kcal. Food packaging in Australia and New Zealand
      leads with kilojoules, while US labels give the same energy in
      Calories, which are kilocalories.
  - q: "How many significant figures does the converter show?"
    a: >-
      The converter shows 10 significant figures by default, enough to keep
      every exact definition intact, such as 1 mile = 1.609344 km. You can
      choose 4, 6, 8 or 12 instead. Very large and very small results switch
      to scientific notation, so a light-year in metres reads 9.460730473e15.
---

This unit converter covers the nine quantities people convert most often: length, mass, temperature, volume, area, speed, time, pressure and energy. Every unit is tied to the SI by its exact legal or scientific definition, so the answers carry no hidden rounding from a table of approximations.

## How to use

1. Pick a quantity with the buttons across the top. Each opens on a common pair, such as inches to centimetres or kilopascals to psi.
2. Type a number in **From** and choose its unit. Whole numbers, decimals, thousands separators (1,250), scientific notation (3e8), negatives and fractions (1/2 or 2 3/4) all work.
3. Choose the target unit under **To**. You can also type in the **To** box; the conversion then runs the other way.
4. **Swap** exchanges the two units and keeps your number on the left.
5. Read the formula line for the factor and where it comes from, and the table for the same value in every unit of that quantity. Set **Significant figures** to match how precise your number really is.

## How it works

Each unit stores one number: its size in the SI unit for that quantity (metre, kilogram, cubic metre, square metre, metre per second, second, pascal or joule). Converting multiplies by the source unit's size and divides by the target's, so every pair goes through the same exact anchor. The definitions follow [NIST Special Publication 811](https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors) and, for the electronvolt, the 2019 revision of the [SI](https://www.bipm.org/en/publications/si-brochure).

Worked example: a car tyre placard asks for **220 kPa**. The psi is not defined directly. It is one pound-force on one square inch, so it is built from three exact numbers:

1. One pound-force = 0.45359237 kg × 9.80665 m/s² (standard gravity) = 4.4482216152605 N.
2. One square inch = 0.0254 m × 0.0254 m = 0.00064516 m².
3. One psi = 4.4482216152605 ÷ 0.00064516 = 6,894.757293… Pa.

So 220 kPa = 220,000 ÷ 6,894.757293 = **31.91 psi**.

Temperature is different, because the scales don't share a zero. The tool converts any temperature to kelvins first (K = °C + 273.15, or (°F + 459.67) × 5/9), then out to the target scale. Tick **Convert a temperature difference** for a change or a gap, and the offset is dropped: only the 9:5 size ratio between Fahrenheit and Celsius degrees remains.

| Unit | Exact definition |
|---|---|
| Inch | 0.0254 m |
| Mile | 1,609.344 m |
| Nautical mile | 1,852 m |
| Pound | 0.45359237 kg |
| Ounce | 28.349523125 g |
| US gallon | 3.785411784 L |
| Imperial gallon | 4.54609 L |
| Acre | 4,046.8564224 m² |
| Mile per hour | 0.44704 m/s |
| Standard atmosphere | 101,325 Pa |
| Calorie (thermochemical) | 4.184 J |
| Electronvolt | 1.602176634 × 10⁻¹⁹ J |

## Use cases & limitations

Typical jobs: recipe quantities between metric, US and Australian measures (an Australian tablespoon is 20 mL, a US one about 14.8 mL), tyre pressures between kPa and psi, body weight between kilograms, pounds and stone, nutrition labels between kilojoules and Calories, and engineering figures in whatever unit a datasheet chose.

Limits worth knowing: arithmetic uses double-precision numbers, good to about 15 digits, which is why the precision tops out at 12 significant figures. Mixed units such as 5 ft 11 in need converting one part at a time. Months and years use average lengths (30.436875 and 365.2425 days), so for calendar maths use the [date calculator](/tools/date-calculator/). The US "legal cup" on nutrition labels is 240 mL, slightly larger than the customary cup used here. For number bases rather than units, the [number base converter](/tools/number-base-converter/) handles binary, octal and hex.
