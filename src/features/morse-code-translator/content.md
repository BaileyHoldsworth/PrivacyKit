---
name: Morse Code Translator
title: Morse Code Translator with Audio Playback | PrivacyKit
description: Morse code translator that encodes text to dots and dashes and decodes Morse back to text, then plays it as sound with adjustable WPM, pitch and Farnsworth gaps.
category: encoding
keywords:
  - morse code translator
  - morse code
  - morse code to english
  - english to morse code
  - morse code decoder
  - morse code alphabet
  - morse code chart
  - morse code audio
  - morse code generator
  - farnsworth timing
icon: broadcast
related:
  - nato-phonetic-alphabet
  - caesar-cipher
  - text-to-binary
  - hex-to-text
  - case-converter
  - base64-encoder-decoder
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do you translate Morse code to English?"
    a: >-
      Morse code translates to English by splitting the signal into letters
      at each space and into words at each slash, then looking every group of
      dots and dashes up in the Morse alphabet. Paste `.-- .- ...- .` into the
      box above and it reads `WAVE`: W is `.--`, A is `.-`, V is `...-` and E
      is a single dot. Unknown groups show as `#` so a typo stands out.
  - q: "What is SOS in Morse code?"
    a: >-
      SOS in Morse code is `... --- ...`: three dots, three dashes, three
      dots. As a distress signal it is sent as one unbroken sequence with no
      letter gaps, which makes it a prosign rather than three separate
      letters. Typing SOS here gives the same dots and dashes with normal
      letter spacing, which any listener still recognises.
  - q: "How fast is Morse code in words per minute?"
    a: >-
      Morse code speed is measured in words per minute against the standard
      word PARIS, which is exactly 50 dot-lengths long including its trailing
      word gap. One dot therefore lasts 1.2 ÷ WPM seconds: 60 milliseconds at
      20 WPM, 240 at 5 WPM. Learners usually start between 5 and 12 WPM,
      while experienced operators commonly copy 25 to 35 WPM by ear.
  - q: "What is Farnsworth timing in Morse code?"
    a: >-
      Farnsworth timing is a teaching method that sends each letter at a fast
      character speed but stretches the silence between letters and words so
      the overall rate is slower. At 20 WPM letters with a 10 WPM overall
      speed, the gap between letters grows from 180 ms to about 654 ms. You
      learn each letter's rhythm as a whole sound instead of counting dots,
      then shrink the gaps as you improve.
  - q: "How do you write a space in Morse code?"
    a: >-
      A space between words in written Morse code is usually a slash, while
      letters inside a word are separated by a single space. In sound, the
      gap between letters is three dot-lengths of silence and the gap between
      words is seven. This translator writes ` / ` between words and also
      accepts a pipe or two or more spaces as a word break when decoding.
  - q: "Does Morse code have lowercase letters?"
    a: >-
      Morse code has no upper or lower case: each letter has one code, so
      `-..` is simply D. Decoded text is therefore shown in capitals, which
      is the convention for written Morse. Accented letters are folded to
      their base letter when encoding, except É, which has its own code
      (`..-..`) in the international standard.
  - q: "Can this translator decode Morse code from audio?"
    a: >-
      The translator decodes typed or pasted dots and dashes, not recorded
      sound, so it cannot listen to a beeping audio clip. Decoding audio
      means measuring tone lengths through a microphone and guessing the
      sender's speed, which is a separate problem. It does go the other way:
      any message can be played as tones or saved as a WAV file.
---

This Morse code translator turns typed text into dots and dashes, decodes pasted Morse back into letters, and plays the message as audio at the speed and pitch you set.

## How to use

1. Type or paste into **Text or Morse code**. The direction is detected for you: input made only of dots, dashes, spaces and slashes is decoded, and anything else is encoded.
2. When the guess is wrong (a lone `...` meant as an ellipsis, say), set **Direction** by hand. **Swap** moves the result back into the input box.
3. Under **Play it as sound**, choose the speed in words per minute, the tone and the volume, then press **Play**. The lamp lights with each tone and the letter being sent appears beside the buttons. **Stop** or the Esc key ends playback.
4. Tick **Farnsworth spacing** to keep letters quick while widening the gaps, and set **Overall speed** for the slower effective rate.
5. **Copy** the translation, or press **Download WAV** to save the audio.

Written Morse here separates letters with one space and words with ` / `. When decoding, middle dots, bullets and the various dash characters (·, •, −, –, \_) are read as dots and dashes too.

## How it works

Morse code represents every character as a fixed pattern of short and long signals, and all of its timing is measured in one unit: the length of a dot. A dash lasts 3 units, the silence inside a letter 1 unit, between letters 3 units and between words 7, as set out in the ITU's [Recommendation M.1677-1](https://www.itu.int/rec/R-REC-M.1677-1-200910-I/). Speed is defined by the word PARIS, which takes exactly 50 units, so one unit is 1.2 ÷ WPM seconds.

Take the word FOG at 20 WPM, where a unit is 60 ms. F is `..-.`: four signals (1 + 1 + 3 + 1 units) and three inner gaps, 9 units. O is `---`, 11 units, and G is `--.`, 9 units. Two letter gaps add 6 more, so the word lasts 35 units, or 2.1 seconds.

Farnsworth spacing follows the ARRL formula. With letters at 20 WPM and an overall 10 WPM, the total delay per word is (60 × 20 − 37.2 × 10) ÷ (20 × 10) = 4.14 seconds; 3/19 of that becomes each letter gap (about 654 ms) and 7/19 each word gap (about 1.53 s). FOG then takes about 3.05 seconds, though its letters still sound exactly as they do at full speed.

Playback uses the Web Audio API: one sine-wave oscillator runs throughout, and a gain envelope switches it on and off with 5 ms ramps so the tones start and stop without clicks. Tones are scheduled a second and a half ahead of the audio clock, which keeps the rhythm exact even if the page is busy. The WAV download renders the same envelope offline as 16-bit mono audio at 22,050 Hz.

## Morse code alphabet

| Letter | Code | Letter | Code |
|---|---|---|---|
| A | `.-` | N | `-.` |
| B | `-...` | O | `---` |
| C | `-.-.` | P | `.--.` |
| D | `-..` | Q | `--.-` |
| E | `.` | R | `.-.` |
| F | `..-.` | S | `...` |
| G | `--.` | T | `-` |
| H | `....` | U | `..-` |
| I | `..` | V | `...-` |
| J | `.---` | W | `.--` |
| K | `-.-` | X | `-..-` |
| L | `.-..` | Y | `-.--` |
| M | `--` | Z | `--..` |

| Digit | Code | Digit | Code |
|---|---|---|---|
| 1 | `.----` | 6 | `-....` |
| 2 | `..---` | 7 | `--...` |
| 3 | `...--` | 8 | `---..` |
| 4 | `....-` | 9 | `----.` |
| 5 | `.....` | 0 | `-----` |

| Sign | Code | Sign | Code |
|---|---|---|---|
| Full stop . | `.-.-.-` | Comma , | `--..--` |
| Question mark ? | `..--..` | Apostrophe ' | `.----.` |
| Slash / | `-..-.` | Hyphen - | `-....-` |
| Open bracket ( | `-.--.` | Close bracket ) | `-.--.-` |
| Colon : | `---...` | Equals = | `-...-` |
| Plus + | `.-.-.` | Quotation mark " | `.-..-.` |
| At sign @ | `.--.-.` | Accented É | `..-..` |
| Exclamation ! \* | `-.-.--` | Ampersand & \* | `.-...` |
| Semicolon ; \* | `-.-.-.` | Underscore \_ \* | `..--.-` |
| Dollar $ \* | `...-..-` | | |

Signs marked \* are not in the ITU recommendation but are widely used, mostly in North American and amateur radio practice.

## Use cases & limitations

Amateur radio learners drill letters with Farnsworth spacing, scouts and teachers set Morse puzzles, escape-room designers hide a clue in a sound file, and jewellery or tattoo designers check that the dots and dashes of a name are right before committing to them. When a clue mixes Morse with other encodings, the [text to binary converter](/tools/text-to-binary/) handles the bits-and-bytes layer and the [Caesar cipher decoder](/tools/caesar-cipher/) the shifted letters. Reading a callsign aloud is a job for the [NATO phonetic alphabet](/tools/nato-phonetic-alphabet/) instead.

The limits are worth knowing. Decoding depends on clean spacing: `.-.-` with a missing space reads as a single unknown code rather than two letters. Only the Latin alphabet is covered, so the Cyrillic, Greek and Japanese Wabun variants are not. Procedural signals such as SK (`...-.-`) are not interpreted, and AR (`.-.-.`) shows as a plus sign because the two share a code. Typed and pasted Morse are the only input; recorded audio cannot be decoded here.
