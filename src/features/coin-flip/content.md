---
name: Flip a Coin
title: "Flip a Coin Online: Heads or Tails | PrivacyKit"
description: Flip a coin online for a fair heads or tails. A 3D coin toss with a running tally, streaks and full history, or flip up to 100 coins at once, all in your browser.
category: math
keywords:
  - flip a coin
  - coin flip
  - coin toss
  - heads or tails
  - toss a coin
  - coin flipper
  - virtual coin flip
  - flip a coin 100 times
  - random coin flip
  - flip 2 coins
icon: coin
related:
  - dice-roller
  - wheel-spinner
  - random-number-generator
  - percentage-calculator
  - pin-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "Is an online coin flip really 50/50?"
    a: >-
      An online coin flip on this page is exactly 50/50, because each result
      is one draw from `crypto.getRandomValues()` with even numbers mapped to
      heads and odd numbers to tails, and the 4,294,967,296 possible values
      split into two equal halves. Real coins are slightly less fair: a 2023
      study that recorded 350,757 hand flips found coins landed on the side
      that started facing up 50.8% of the time.
  - q: "What are the odds of getting heads 5 times in a row?"
    a: >-
      The odds of five heads in a row are 1 in 32, or 3.125%, counted from
      before the first flip (½ multiplied by itself five times). Ten in a row
      is 1 in 1,024. Once four heads have already landed, though, the fifth
      flip is still a plain 50% chance, since a coin has no memory of what
      came before.
  - q: "How many heads should I get in 100 coin flips?"
    a: >-
      The expected number of heads in 100 flips is 50, but landing on exactly
      50 happens only about 8% of the time (7.96%). A result between 45 and
      55 heads turns up in 72.9% of sessions and one between 40 and 60 in
      96.5%, so 43 heads is unremarkable while 30 would be worth a second
      look. Set **Coins per flip** to 100 to try it in one press.
  - q: "Can I flip more than one coin at once?"
    a: >-
      Multiple coins can be flipped together by setting **Coins per flip**
      to any whole number from 1 to 100. Each coin is an independent draw,
      the result line reads like "6 heads, 4 tails", and every coin is added
      to the tally and history, so ten presses of 100 coins gives you a
      1,000-flip sample.
  - q: "Should I call heads or tails?"
    a: >-
      Calling heads or tails makes no difference on a digital coin, where
      each side has exactly half the chance. With a real thumb-flipped coin
      the small same-side bias means the best call is whichever face is up
      before the toss, worth about 0.8 of a percentage point. The same study
      found no overall lean towards heads or towards tails, so when you can't
      see how the coin starts, neither call is better.
  - q: "Can anyone predict or rig the result?"
    a: >-
      The result can't be predicted from earlier flips, because the browser's
      cryptographic generator is designed so that past output reveals nothing
      about the next value. The face is chosen before the animation starts
      and the spin is then built to land on it, so the motion is display
      only. No result is sent anywhere, and the tally lives only in the open
      tab.
---

Flip a coin here whenever two options deserve exactly the same chance and nobody has a coin in their pocket. Press the button, tap the coin or hit Space: the coin tosses, lands on heads or tails, and the tally below keeps count of every result, its share and the longest streak so far.

## How to use

1. Press **Flip coin**, tap the coin itself, or press <kbd>Space</kbd> or <kbd>Enter</kbd> while nothing else on the page has focus.
2. Read the face that lands. The result also appears in words under the coin, and screen readers announce it.
3. Watch the stats fill in: coins flipped, heads and tails with their percentages, and the longest run of one side.
4. To toss several at once, set **Coins per flip** (1 to 100). Each coin shows as a small disc, with a count of heads and tails.
5. **Copy** the history to get the whole sequence as H and T, or press **Reset tally** to start a fresh count.

## How it works

The coin flip draws one random 32-bit number from the browser's cryptographic generator and turns it into a face by its remainder after dividing by 2: even is heads, odd is tails. Suppose the generator returns 2,846,193,077. That number is odd, the remainder is 1, and the coin shows tails. Because 2³² is itself even, the two outcomes each own exactly 2,147,483,648 of the possible values, so no value ever has to be thrown away and redrawn to keep things fair.

Only after the face is decided does the animation begin. The coin rises, spins four full turns about its horizontal axis plus an extra half turn when the answer is tails, and drops back over 1.1 seconds while its shadow shrinks and returns. With reduced motion switched on in your system settings, the coin skips the toss and shows the result at once.

Streaks are where intuition goes wrong. Fair coins produce long runs of one side far more often than people expect, and the **Longest run** stat makes that visible:

| Flips | Run of 3+ | Run of 4+ | Run of 5+ | Run of 6+ |
|---|---|---|---|---|
| 10 | 82.6% | 46.5% | 21.7% | 9.4% |
| 20 | 97.9% | 76.8% | 45.8% | 23.7% |
| 50 | over 99.9% | 98.1% | 82.1% | 54.4% |

Each figure is the chance of at least one run that long, of either face, somewhere in the session.

## Use cases & limitations

People reach for a coin to decide who kicks off or serves first, to break a tie between two restaurants, to pick which of two equal tasks to do first, or to teach probability by flipping 100 coins and comparing the share of heads with 50%. For rolling dice, picking from a longer list or drawing numbers, the [random number generator](/tools/random-number-generator/) covers those draws.

The tally and history last only as long as the tab is open; nothing is saved, so copy the sequence if you need a record. A screen result also proves nothing to someone who isn't watching, so for a decision between people in different places, flip while sharing your screen. And for a match with a referee, the rules almost always require a physical coin.
