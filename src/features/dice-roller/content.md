---
name: Dice Roller
title: "Roll a Dice Online: Dice Roller with D&D Notation | PrivacyKit"
description: Roll a dice online, from one d6 to twelve d20s, or type notation like 3d6+2, 2d20kh1 or 4d6dl1. Shows every die, the total, its odds and a history, in your browser.
category: math
keywords:
  - roll a dice
  - dice roller
  - roll dice online
  - virtual dice
  - roll a d20
  - d20 roller
  - 2d6 roller
  - dnd dice roller
  - 4d6 drop lowest
  - advantage roller
  - d100 roller
  - dice notation
icon: dice-5
related:
  - coin-flip
  - wheel-spinner
  - random-number-generator
  - percentage-calculator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I roll with advantage or disadvantage?"
    a: >-
      Rolling with advantage means rolling two d20s and keeping the higher,
      written `2d20kh1`; disadvantage keeps the lower, `2d20kl1`. Both have
      a button under the notation box. Advantage lifts the average from 10.5
      to 13.825 and the chance of 15 or more from 30% to 51%, while
      disadvantage cuts that chance to 9%, which is why the rules treat
      either as roughly a 5-point swing.
  - q: "What does 4d6 drop lowest mean?"
    a: >-
      4d6 drop lowest, written `4d6dl1`, means rolling four six-sided dice,
      setting the smallest aside and adding the other three. It is the
      standard way to generate Dungeons & Dragons ability scores. The range
      stays 3 to 18, like 3d6, but the average climbs from 10.5 to about
      12.24, and the dropped die shows faded in the tray so you can see what
      was discarded.
  - q: "What is the most likely total with two dice?"
    a: >-
      Seven is the most likely total with two six-sided dice: 6 of the 36
      equally likely combinations add up to 7, a chance of 16.67%. Totals of
      2 and 12 each need one exact combination, so each comes up 2.78% of
      the time. Roll `2d6` and the stats row gives the exact chance of
      matching or beating whatever total you got.
  - q: "Is an online dice roller fair?"
    a: >-
      This online dice roller is exactly fair, because each die comes from
      `crypto.getRandomValues()` with rejection sampling rather than
      `Math.random()`. For a d20 it takes a 32-bit number and redraws
      anything at or above 4,294,967,280, the largest multiple of 20 below
      2³², which happens about once in 268 million throws, so all twenty
      faces have identical odds. Cheap physical dice are often less even
      than that, thanks to off-centre pips and rounded edges.
  - q: "How does a d100 percentile roll work?"
    a: >-
      A d100 roll picks a whole number from 1 to 100, each with a 1% chance.
      At the table it is usually two ten-sided dice, one read as tens and one
      as units, with 00 and 0 counted as 100. The roller draws the number in
      one step, which gives the same odds without needing to remember which
      die was the tens. `d%` is accepted as another way to write it.
  - q: "Can I roll different kinds of dice at once?"
    a: >-
      Mixed dice are written by joining terms with + or −, such as
      `1d8+1d6+3` for a weapon die, a bonus die and a flat modifier. One roll
      can hold up to 100 dice with 2 to 1,000 sides each, and the result line
      lists every term's dice separately so you can check the arithmetic.
  - q: "What does the 'chance of this or more' figure mean?"
    a: >-
      The 'chance of this or more' figure is the exact probability of rolling
      the total you got or anything higher with the same notation. For 3d6,
      a total of 15 or more has a 9.26% chance (20 of 216 combinations). The
      roller works it out by combining each die's distribution, or by
      counting every outcome for keep and drop rolls; for very large rolls
      it shows a dash instead of an estimate.
---

Roll a dice here by choosing how many and which kind, or type the notation straight from your rulebook: `3d6+2`, `2d20kh1` or `4d6dl1` all work. Each die lands in the tray drawn as itself, pips on a d6 and a numbered shape for the rest, with the total, the exact odds of that total and a running history underneath.

## How to use

1. Pick a number of dice from 1 to 12 and a type from d4 to d100. The notation box fills in to match.
2. Or type in the notation box directly. Anything it can't read is explained under the box before you roll.
3. Press **Roll**, press <kbd>Enter</kbd> in the box, or press <kbd>Space</kbd> when nothing else on the page has focus. The buttons for advantage, disadvantage, ability scores and percentile set the notation and roll in one press.
4. Read the total and the line beneath it, which lists each die. The highest face a die can show is picked out in blue, and dropped dice appear faded.
5. **Copy** the history to paste your rolls elsewhere, or **Clear** it to start again.

## How it works

The dice roller reads your notation as a list of terms, draws every die from the browser's cryptographic generator, applies any keep or drop rule, and adds the terms together. These forms are understood:

| Notation | Meaning | Totals | Average |
|---|---|---|---|
| `d20` or `1d20` | one twenty-sided die | 1–20 | 10.5 |
| `3d6+2` | three d6 plus 2 | 5–20 | 12.5 |
| `2d20kh1` | two d20, keep the highest (advantage) | 1–20 | 13.825 |
| `2d20kl1` | two d20, keep the lowest (disadvantage) | 1–20 | 7.175 |
| `4d6dl1` | four d6, drop the lowest | 3–18 | 12.245 |
| `3d10dh1` | three d10, drop the highest | 2–20 | 8.525 |
| `1d8+1d6` | different dice added together | 2–14 | 8 |
| `d%` or `1d100` | percentile | 1–100 | 50.5 |

Here is `4d6dl1+2` from start to finish. Suppose the four dice come up 5, 2, 6 and 2. The rule drops the single lowest die, and when two dice tie for lowest the earlier one goes, so the first 2 is set aside. That leaves 5 + 6 + 2 = 13, plus the flat 2, for a total of 15. The detail line reads `4d6dl1 [5, 6, 2; dropped 2] + 2 = 15`.

The odds figure comes from the full probability distribution of the notation. Plain dice are combined by convolution, adding one die's spread to the next, so 2d6 gives the familiar triangle that peaks at 7. Keep and drop rolls can't be built that way, so the roller counts every combination instead: all 1,296 for 4d6 and all 400 for 2d20. Above about 60,000 combinations it skips the figure rather than guess.

## Use cases & limitations

Tabletop players use it when the dice bag is across the room or a session runs online, board gamers use it to replace a lost die, and teachers use 2d6 to show why middle totals turn up more than the ends. For a quick heads-or-tails call the [coin flip](/tools/coin-flip/) is quicker, and the [random number generator](/tools/random-number-generator/) covers draws from any numeric range or a list.

Some notation from specialist systems is not supported yet: exploding dice (`!`), rerolls (`r`), and success counting for dice pools such as `10d10>7`. One roll is capped at 100 dice. History stays in the open tab only, so copy it if you need a record of the session.
