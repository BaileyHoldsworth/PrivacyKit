---
name: Tone Generator
title: "Tone Generator: Online Frequency Generator & Sweeps | PrivacyKit"
description: "An online tone generator for sine, square, triangle and sawtooth waves from 1 Hz to 22 kHz, with frequency sweeps, white and pink noise, and left or right output."
category: media
keywords:
  - tone generator
  - frequency generator
  - online tone generator
  - hz generator
  - sine wave generator
  - test tone
  - frequency sweep
  - white noise generator
  - pink noise generator
  - 440 hz tone
  - speaker test tone
  - left right audio test
icon: wave-sine
related:
  - voice-recorder
  - microphone-test
  - webcam-test
  - screen-recorder
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "What is the highest frequency a person can hear?"
    a: >-
      The highest audible frequency is about 20,000 Hz for a healthy young
      adult, and it falls with age. Many people over 40 hear little above 14
      to 15 kHz, and by 60 the ceiling is often near 10 to 12 kHz. Try the
      15 kHz and 17.4 kHz presets at a low volume: the 17.4 kHz "mosquito"
      tone is usually inaudible past the mid-twenties. Laptop and phone
      speakers can also roll off before your ears do, so use headphones for
      a fairer check.
  - q: "How do I test speakers or headphones with a tone generator?"
    a: >-
      A tone generator tests speakers in three passes. Set Channel to Left,
      then Right, to confirm the two sides aren't swapped. Run a slow
      logarithmic sweep from 20 Hz to 20,000 Hz at a modest volume and listen
      for buzzing, rattles or sudden dips. Finally hold 50 to 100 Hz to check
      a subwoofer, or play pink noise, which shows up uneven treble or bass
      far better than music does.
  - q: "Can a tone generator damage my hearing or speakers?"
    a: >-
      A tone generator can harm both if it is played loudly for long. The US
      [NIOSH recommended limit](https://www.cdc.gov/niosh/docs/98-126/) for workplace noise is 85 dBA over 8 hours, with the allowed time halved for every
      3 dB louder, and a steady tone in headphones can pass that without
      feeling loud, especially above 10 kHz. Small tweeters can overheat on
      sustained high-frequency or full-scale square waves. The volume here
      starts at -20 dB for that reason; turn your device volume down before
      pressing play.
  - q: "What is the difference between white noise and pink noise?"
    a: >-
      White noise has equal power at every frequency, while pink noise has
      equal power in every octave. Because each octave up spans twice as many
      hertz, white noise piles its energy into the treble and sounds like a
      hiss. Pink noise falls by 3 dB per octave, sounds more like steady rain,
      and is the standard signal for balancing speakers and measuring rooms.
  - q: "What frequency is middle C?"
    a: >-
      Middle C (C4) is 261.63 Hz in standard twelve-tone equal temperament,
      where A4 is 440 Hz. Each semitone multiplies the frequency by the
      twelfth root of 2, about 1.0595, and middle C sits nine semitones below
      A4, so its frequency is 440 × 2^(-9/12) = 261.626 Hz. The note picker
      here uses the same formula for every note from C0 at 16.35 Hz to B8 at
      7,902 Hz.
  - q: "Why can't I hear very low tones from my laptop?"
    a: >-
      Laptop and phone speakers are too small to move enough air below about
      150 to 200 Hz, so low tones come out faint or not at all. Anything under
      20 Hz is infrasound, felt more than heard even on large speakers. Plug
      in headphones or a speaker with a woofer to hear the bottom octaves, and
      watch the volume, because you may turn it up to compensate and then
      get a shock when you switch back to a higher tone.
  - q: "How do sine, square, triangle and sawtooth waves sound different?"
    a: >-
      The four waveforms differ in their harmonics, the whole-number multiples
      of the base frequency. A sine wave has none and sounds pure, like a
      tuning fork. A triangle wave adds odd harmonics that fade quickly, so it
      is soft and flute-like. A square wave has odd harmonics that fade more
      slowly and sounds hollow and buzzy, and a sawtooth has every harmonic,
      giving the bright, brassy tone used in synthesiser leads.
---

This tone generator plays a pure tone, a sweep or noise through your own speakers or headphones, with nothing to install.

## How to use

1. Turn your device volume down first. Then choose **Steady tone**, **Sweep** or **Noise** along the top.
2. For a steady tone, pick a **Waveform** and set the pitch with the logarithmic slider, the **Exact frequency** box, or a **Preset** such as A4 at 440 Hz or middle C. The **Fine steps** buttons nudge it by 10, 1 or 0.1 Hz, and **Octave up** and **Octave down** double or halve it. The **Note** pickers jump to any note from C0 to B8.
3. For a sweep, enter a start, an end and a duration, and choose a logarithmic or linear curve. Tick **Repeat the sweep** to cycle it.
4. Set **Volume** (it starts at -20 dB) and **Channel**: left, right or both.
5. Press **Play**. Frequency, waveform, volume and channel changes are heard immediately; press **Stop** to fade out.

## How it works

The tone generator synthesises sound with the [Web Audio API](https://www.w3.org/TR/webaudio/), in which an `OscillatorNode` produces the waveform at the requested frequency. Its output passes through a gain stage for the volume, a short envelope that fades in and out over 20 to 30 milliseconds so starting and stopping doesn't click, and a channel merger that sends it to the left speaker, the right, or both. Square and sawtooth waves are trimmed by about 5 dB and 3 dB, because their extra harmonics make them sound louder than a sine at the same peak level.

The slider is logarithmic because pitch is. Each of its 10,000 positions multiplies the frequency by 22,000^(1/10,000), about 1.001, so every octave gets the same 693 or so positions. Worked example: position 7,000 gives 22,000^0.7 = 1,095.7 Hz, rounded to 1,096 Hz. The readout then names the nearest note with 69 + 12 × log₂(1,096 ÷ 440) = 84.80, which is MIDI note 85, C♯6, 20 cents flat. The period is 1 ÷ 1,096 = 0.912 ms, and at 343 m/s the wavelength in air is 31.3 cm.

A logarithmic sweep uses `exponentialRampToValueAtTime`, so a 20-second sweep from 20 Hz to 20,000 Hz spends equal time on each of its 9.97 octaves, about 2 seconds each, matching how you hear pitch. A linear sweep covers the same hertz every second and races through the low notes. Noise is built from 4 seconds of cryptographically random samples, shaped for pink noise by Paul Kellet's bank of first-order filters, levelled to the same loudness, and looped with a 50 ms crossfade so the join is inaudible.

| Waveform | Harmonics | Harmonic n amplitude | Sound |
|---|---|---|---|
| Sine | None | 0 | Pure, like a tuning fork |
| Triangle | Odd only (3, 5, 7…) | 1/n² | Soft, flute-like |
| Square | Odd only (3, 5, 7…) | 1/n | Hollow, reedy, buzzy |
| Sawtooth | All (2, 3, 4…) | 1/n | Bright, brassy |

## Use cases & limitations

Musicians tune to A4 or check intonation against the cents readout, audio hobbyists hunt rattles and dead spots with sweeps, and anyone setting up a new pair of speakers can confirm left from right in five seconds. Teachers use it to show octaves and harmonics, and people with tinnitus sometimes use it to describe the pitch they hear to a clinician. Pair it with the [online voice recorder](/tools/voice-recorder/) to capture how a room or microphone responds to a tone.

Two limits matter. The volume is in decibels relative to full scale, not sound pressure, so nothing here can say how loud the tone is at your ear; that depends on your device volume, amplifier and speakers. That is also why this is not a hearing test: audiologists use calibrated equipment and a quiet booth. Only one tone plays at a time, so dual-tone, beat and binaural experiments need two devices. Output above half your device's sample rate, 22,050 Hz at 44.1 kHz, is impossible, and the tool says so if your hardware runs lower.
