---
name: Spin the Wheel
title: "Spin the Wheel: Random Name Picker Wheel | PrivacyKit"
description: Spin the wheel to pick a random name or option. Paste up to 200 entries, weight some with x3 and remove winners as you go. Every draw is made fairly in your browser.
category: math
keywords:
  - spin the wheel
  - wheel spinner
  - random name picker
  - wheel of names
  - name picker wheel
  - random wheel
  - decision wheel
  - spinner wheel
  - prize wheel
  - random picker
  - wheel of fortune generator
icon: chart-pie
related:
  - random-number-generator
  - coin-flip
  - dice-roller
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "Is the spin the wheel result truly random?"
    a: >-
      The wheel's result is random and is settled before the wheel moves. A
      weighted draw from `crypto.getRandomValues()` picks the winner, with
      rejection sampling so no entry gets even a sliver of extra chance, and
      the spin is then calculated to stop inside that winner's slice. Where
      it stops within the slice is random too, so stops near a boundary look
      as natural as stops in the middle, but the motion itself never decides
      anything.
  - q: "How do I make one name more likely to win?"
    a: >-
      A name gets extra chances when you add a weight after it, such as
      `Sushi x3` (`×3` and `*3` work too). That entry then counts as three
      shares and its slice is drawn three times as wide, so the wheel shows
      the real odds. With Pizza, Sushi x3 and Tacos, Sushi wins 3 times in 5
      on average. Weights run from 1 to 100.
  - q: "Can I remove names from the wheel after they win?"
    a: >-
      Winners are removed automatically when **Remove the winner after each
      spin** is ticked: the winning line is deleted from the list as soon as
      the result is announced, and the wheel redraws without it. That suits
      drawing several raffle prizes or setting a presentation order, where
      nobody should come up twice. A weighted line is removed whole, weight
      and all.
  - q: "How many names can the wheel hold?"
    a: >-
      The wheel holds from 2 to 200 entries. Labels shrink as slices get
      thinner, and once a slice is too narrow for legible text (on a phone,
      somewhere past 60 entries) it is drawn without a label but still
      counts exactly the same. The winner's full name always appears in
      large type under the wheel and in the winners list.
  - q: "Does the wheel remember my list?"
    a: >-
      The wheel remembers your list in this browser's local storage, on this
      device only, so it is still there when you come back. Nothing is sent
      to a server and there is no account. Clearing site data, or browsing in
      a private window, starts you again from the sample list.
  - q: "Is a spinning wheel fairer than drawing names from a hat?"
    a: >-
      A spinning wheel and a hat are equally fair when each is done
      properly, but a hat is easy to do badly: slips folded differently,
      names added last sitting on top, or a draw from a corner. This wheel's
      draw is uniform by construction. Its weak point is human: spinning
      again until a favourite comes up. The winners list keeps every result
      in order so a group can see each spin.
---

Spin the wheel to settle whose turn it is, which student answers next or what's for dinner tonight. Type or paste the options, one per line, press the hub or the button, and the wheel spins for about five seconds before landing on a winner that is announced in large type and added to the list of results.

## How to use

1. Replace the sample list with your own entries, one per line. Two to 200 lines are allowed, and blank lines are ignored.
2. To give an entry better odds, add a weight after it, like `Ana x2`. Its slice grows to match.
3. Tick **Remove the winner after each spin** when every name should come up once, such as a raffle with several prizes.
4. Press **Spin the wheel**, tap the hub in the middle, or press <kbd>Space</kbd> when nothing else has focus.
5. Read the winner under the wheel. **Shuffle** reorders the list, and **Copy** takes the full list of winners.

## How it works

The wheel spinner chooses the winner first, using a weighted draw from the cryptographic randomness built into your browser, and only then turns the wheel so that it stops on that entry.

Take four entries: Pizza, Sushi x3, Tacos and Curry. The weights add up to 6, so the tool draws a whole number from 0 to 5 with equal odds: 0 is Pizza, 1 to 3 are Sushi, 4 is Tacos and 5 is Curry. The slices follow the same shares, measured clockwise from the pointer at the top: Pizza covers 0° to 60°, Sushi 60° to 240°, Tacos 240° to 300° and Curry 300° to 360°.

Suppose the draw is 2, so Sushi wins. A second draw picks the stopping point, somewhere from 12% to 88% of the way through Sushi's slice to keep clear of the edges; at the halfway mark that is 150°. To bring 150° under the pointer from a resting position of 0°, the wheel must turn 210° plus six full turns for show, 2,370° in all. It covers that over 5.2 seconds on a steep ease-out curve, fast at first and creeping into place, while the line under the wheel names whichever slice is passing the pointer.

If your system asks for reduced motion, the wheel skips the spin and turns straight to the winner. The same goes for the draw: identical code picks the result either way, so turning animation off changes nothing about the odds.

## Use cases & limitations

Teachers use a name wheel to cold-call fairly, streamers and clubs draw giveaway winners, teams pick who runs the next stand-up, and friends use it to stop arguing about food. For a single yes-or-no call the [coin flip](/tools/coin-flip/) is quicker, and to pick several names in one go or shuffle a whole list, use the list mode of the [random number generator](/tools/random-number-generator/).

The wheel can't prove a result to people who weren't watching, so share your screen when the stakes matter. Long names are cut short on the wheel itself, though the announced winner shows the full text. And with 200 thin slices the wheel becomes a colour blur; it still works, but a list picker suits draws that big better.
