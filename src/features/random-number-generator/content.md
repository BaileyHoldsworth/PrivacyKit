---
name: Random Number Generator
title: "Random Number Generator: Dice, Coins & List Picker | PrivacyKit"
description: Draw random numbers in any range, roll dice, flip coins, pick names from a list or shuffle it, with cryptographic randomness and an optional no-repeats mode.
category: math
keywords:
  - random number generator
  - rng
  - pick a random number
  - dice roller
  - coin flip
  - random name picker
  - shuffle list
  - lottery number generator
  - random number no repeats
  - random decimal
icon: dice-5
related:
  - pin-generator
  - password-generator
  - uuid-generator
  - passphrase-generator
  - number-base-converter
  - coin-flip
  - dice-roller
  - wheel-spinner
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: Are these numbers truly random?
    a: >-
      They come from `crypto.getRandomValues()`, your browser's
      cryptographically secure generator, which the operating system seeds
      from hardware noise. Strictly it is a pseudorandom generator, but its
      output can't be predicted even by someone who has seen every earlier
      value, which is the property that matters for draws, games and
      secrets. Nothing here uses `Math.random()`.
  - q: Why did the same number come up twice?
    a: >-
      Repeats are allowed unless you tick **No repeats**, and they turn up
      far more often than intuition suggests. Drawing 10 numbers from 1 to
      100 gives at least one duplicate about 37% of the time (the same maths
      as the birthday problem). Tick **No repeats** when every value must be
      different, such as raffle ticket numbers or a seating order.
  - q: Can I use it to draw a giveaway winner?
    a: >-
      Yes. Paste one entrant per line under **Pick or shuffle a list**, set
      how many winners you need and leave repeats off. Each line is one
      entry, so someone listed twice has twice the chance, which suits
      "extra entry" promotions. Keep a screenshot or the downloaded file as
      your record. The tool can't prove the draw to a third party, so for a
      prize promotion regulated where you live, check whether it needs a
      permit or an independent scrutineer.
  - q: How do decimal places work?
    a: >-
      With decimal places set, the range becomes a grid of evenly spaced
      values and one is chosen uniformly. 0 to 1 with 2 decimal places has
      101 possible results, 0.00 through 1.00, and both ends can come up.
      The minimum and maximum may not have more decimal places than you
      chose, so 1.255 is rejected at 2 places rather than silently rounded.
  - q: What are the odds of a 6 from 45 lottery line?
    a: >-
      One in 8,145,060, because that is how many different sets of 6
      numbers 1 to 45 contains (45 choose 6). The tool shows the figure for
      whatever format you enter, including a separate bonus pool. Every line
      it draws has exactly those odds, the same as numbers you choose
      yourself; no generator can improve them. Avoiding popular picks such
      as birthdays only lowers the chance of sharing a prize you win.
  - q: How many numbers can it generate at once?
    a: >-
      Up to 10,000 results per press, from a range as wide as 2⁵³ (about 9
      quadrillion) possible values, and a list of up to 100,000 lines can be
      picked from or shuffled. A unique draw needs at least as many possible
      values as results, and asking for more shows an error explaining the
      shortfall rather than quietly returning fewer.
---

## How to use

1. Choose what to generate with the buttons along the top: **Numbers**, **Dice**, **Coin flip**, **Pick or shuffle a list**, or **Lottery picks**.
2. Fill in the options for that mode. For numbers that means a minimum, a maximum, how many, decimal places, whether repeats are allowed and what order to list them in; for dice, how many and which die (d4 to d20).
3. Press the button under the options (it is labelled for the mode, such as **Roll dice**). A single result also appears in large type, and the stats row sums things up: total for dice, heads and tails for coins, odds for lottery lines.
4. Pick a separator for the results box (one per line, commas or spaces), then **Copy** or **Download** them as a text file.
5. Read **How this draw was made** under the results. It states the exact rejection rule used for your range.

## How it works

Every value starts as a 32-bit number from `crypto.getRandomValues()`, an integer from 0 to 4,294,967,295. Turning that into a die roll looks easy: divide by 6 and keep the remainder. The catch is that 4,294,967,296 isn't a multiple of 6. Six goes into it 715,827,882 times with 4 left over, so plain remainders would hand faces 1 to 4 one extra chance each. For a die the skew is tiny, but stretch the range to 1 to 3,000,000,000 and the same shortcut makes the first 1,294,967,296 results exactly twice as likely as the rest.

The fix is rejection sampling. The tool works out the largest multiple of the range size that fits in 32 bits (4,294,967,292 for a d6), throws away any draw at or above it, and draws again. Only then does it take the remainder, so every outcome maps from exactly the same number of raw values. For a d6 a redraw happens about once in 1.1 billion rolls; for the 3-billion range it happens 30% of the time, which costs a few microseconds and buys an exactly fair result. Ranges with more than 2³² values join a 21-bit and a 32-bit draw into one 53-bit number and apply the same rule.

The other modes are built on that one primitive. Decimals are drawn as whole numbers on a scaled grid: 2.5 to 7.5 with one decimal place is the 51 integers from 25 to 75, divided by ten afterwards, which keeps 2.5 and 7.5 as likely as anything between. **No repeats** redraws any value already chosen, and when you ask for more than half of the range it instead shuffles the whole range and takes the first results, so a request for all 52 values from 1 to 52 never stalls. **Shuffle the whole list** is a Fisher-Yates shuffle: from the last position down, each line swaps with a randomly chosen line that hasn't been placed yet, making all n! orders equally likely (for a 52-card deck, about 8.1 × 10⁶⁷ of them). A lottery line is a no-repeats draw, sorted.

Fair dice don't make fair-looking totals, and the stats show why. Each face of each die has the same chance, but three d6 can make 10 in 27 of their 216 combinations and 18 in only one, so totals bunch around the 10.5 average. Coin flips likewise produce long streaks: across 100 flips, a run of six or more identical results shows up about 81% of the time, which is why the stats report the longest run.

The [guide to CSPRNGs and Math.random()](/guides/csprng-vs-math-random/) covers why this tool never touches `Math.random()`.

## Use cases & limitations

Teachers pick students and shuffle presentation orders, tabletop players roll whatever handful of dice their character sheet asks for, streamers and small businesses draw giveaway winners from a pasted list, and developers grab a column of test values in a given range. When the number guards something, like an account PIN or a login password, a dedicated [PIN generator](/tools/pin-generator/) or [password generator](/tools/password-generator/) filters weak patterns that a plain random draw doesn't.

The honest limits: results aren't recorded anywhere, so the tool can't prove after the fact what it drew; keep the download if that matters. Each press draws at most 10,000 results. And a fair draw only stays fair if you take the first result, because pressing again until a favourite name comes up is a choice, not chance.

## Privacy note

Names and numbers you paste into the list box stay on the page. Drawing, shuffling and the downloads all happen in your browser, and no result or list item is sent over the network.
