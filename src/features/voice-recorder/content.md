---
name: Online Voice Recorder
title: "Online Voice Recorder: Record and Download as WAV | PrivacyKit"
description: "A free online voice recorder with a live level meter, pause and resume, named takes, playback and WebM, M4A or WAV downloads. The audio never leaves your device."
category: media
keywords:
  - online voice recorder
  - voice recorder
  - record my voice
  - audio recorder online
  - record audio online
  - voice memo online
  - record voice to wav
  - free voice recorder no sign up
  - microphone recorder
  - sound recorder
icon: player-record
related:
  - microphone-test
  - screen-recorder
  - webcam-test
  - tone-generator
  - text-to-speech
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "Is my voice recording uploaded anywhere?"
    a: >-
      No, a recording made with this voice recorder is never uploaded. The
      browser's MediaRecorder writes the compressed audio into memory inside
      this tab, one chunk per second, and the page has no code that sends it
      over the network. Playback uses a local blob: address and the WAV
      conversion runs on your own processor. Close the tab and every take is
      gone unless you downloaded it.
  - q: "What audio format does the online voice recorder save?"
    a: >-
      The online voice recorder saves your browser's native format, plus WAV
      on request. Chrome, Edge and Firefox produce WebM files with the Opus
      codec; Safari produces M4A files with AAC. Opus at the Standard setting
      of 128 kbit/s takes about 0.96 MB per minute. Download WAV decodes the
      take to uncompressed 16-bit PCM, which every audio editor, DAW and
      transcription service accepts.
  - q: "Can I save a voice recording as an MP3?"
    a: >-
      MP3 isn't offered, because browsers have no built-in MP3 encoder and
      this page doesn't ship one. Download the WAV instead and convert it in
      Audacity, GarageBand or any audio app if a service insists on MP3. For
      most uses that is unnecessary: WebM, M4A and WAV all play in current
      browsers, and Opus generally matches MP3 quality at a lower bitrate.
  - q: "How long can I record my voice online?"
    a: >-
      Recording length has no fixed cap; the limit is your device's memory.
      At the Speech setting of 64 kbit/s an hour is about 29 MB, which any
      computer or phone holds easily. WAV export is limited to takes under 30
      minutes, because the browser has to decode the whole take into memory
      as 32-bit samples first, around 345 MB for half an hour of mono audio.
  - q: "Why is my voice recording silent or very quiet?"
    a: >-
      A silent or faint recording usually means the browser is listening to
      a different input than the one you are speaking into. Press Check level
      first, talk, and watch the bar: if it barely moves, choose another
      device in the Microphone list or raise the input level in your system
      sound settings. A hardware mute switch on a headset, or a Bluetooth
      headset that hasn't switched into its microphone mode, gives the same
      flat line.
  - q: "Does the recorder keep recording if I switch to another tab?"
    a: >-
      Yes, the recorder keeps capturing while its tab sits in the
      background, so you can read a script from another window. The meter
      and clock pause their drawing to save power and catch up when you
      return. Phones are stricter: locking the screen or leaving the browser
      on iOS and Android can suspend the page, so keep it in front for long
      mobile recordings.
  - q: "Should I turn noise suppression off when recording?"
    a: >-
      Noise suppression is worth leaving on for speech in an ordinary room,
      where it removes fan noise, air conditioning and keyboard clatter. Turn
      it off for music, singing or ambient sound, because the filter treats
      sustained notes as noise and can make them warble. Echo cancellation
      only helps when audio is playing from your speakers while you record,
      so it starts off.
---

This online voice recorder keeps every take on your device and saves it in the browser's own format or as WAV.

## How to use

1. Choose an input from **Microphone** (or keep **Default microphone**) and a **Quality**: Speech at 64 kbit/s suits notes and interviews, Standard at 128 kbit/s suits most voice work, High at 192 kbit/s suits music.
2. Optionally press **Check level first**. The microphone opens without recording, and the bar shows how loud you are: solid ink for average level, a lighter band for peaks, and red if a sample hits full scale.
3. Press **Start recording**. The large clock counts the recorded time. **Pause** freezes the take and **Resume** continues the same file.
4. Press **Stop**. The take appears in the list with a player, its length, size and format.
5. Click a take's name to rename it; the name becomes the filename. Download it in the browser's own format or as WAV, or delete it. Deleting a take you haven't downloaded asks for a second press.

## How it works

The voice recorder is built on three browser APIs: one opens the microphone, one measures it, and one turns it into a file. `getUserMedia` opens the microphone after you grant permission and returns a live audio track, with noise suppression, echo cancellation and automatic gain requested as constraints. A Web Audio `AnalyserNode` reads that track about sixty times a second to drive the meter: the peak is the largest sample in a 2,048-sample window and the average is its root mean square, both converted with 20 × log₁₀ to decibels below full scale. `MediaRecorder`, defined in the W3C [MediaStream Recording](https://www.w3.org/TR/mediastream-recording/) specification, compresses the same track with your browser's speech codec and hands over a chunk every second.

Format negotiation happens when you press record. The page asks the browser, in order, whether it can write WebM with Opus, Ogg with Opus, or MP4 with AAC, and uses the first yes. Chrome's WebM output has no length written in its header, so after stopping, the page inserts the measured duration; otherwise players would show a blank length and seek poorly.

WAV export goes the other way. The take is decoded by an `OfflineAudioContext` back to floating-point samples, each sample is clamped to ±1 and scaled to a signed 16-bit integer, and a 44-byte RIFF header describing the rate and channel count is put in front. A worked example: a take of 3 minutes 20 seconds at the Speech setting is 200 s × 64,000 bit/s ÷ 8 = 1,600,000 bytes, about 1.6 MB. As WAV at 48,000 Hz mono it is 200 × 48,000 samples × 2 bytes = 19,200,000 bytes plus the header, about 19.2 MB, twelve times larger.

| Download | Produced by | Size per minute | Best for |
|---|---|---|---|
| WebM (Opus) | Chrome, Edge, Firefox | 0.48–1.44 MB | Sharing, archiving speech |
| M4A (AAC) | Safari | 0.48–1.44 MB | Apple devices, messaging |
| WAV (16-bit PCM) | Any browser, on request | 5.76 MB at 48 kHz mono | Editing, transcription, uploads that reject compressed audio |

## Use cases & limitations

Reach for it when you want the file on the computer you are sitting at: recording a voice-over to drop into a slide deck, leaving spoken feedback on a draft, practising a talk and listening back, capturing a quick idea, or sending a pronunciation sample. The [microphone test](/tools/microphone-test/) gives deeper readings such as sample rate and clipping counts, and the [screen recorder](/tools/screen-recorder/) suits narration over a screen.

The limits are honest ones. There is no MP3 output and no editing beyond pause and resume, so trimming the ends needs an audio app. Takes live only in this tab: reloading or closing it discards everything not yet downloaded, which is why the page asks before you leave. The browser decides the codec, so you cannot force WebM in Safari or AAC in Chrome.

## Privacy note

Microphone audio flows from the device to the meter and the recorder inside this tab and nowhere else. No take is uploaded or written to browser storage. Stopping a take releases the microphone, so the browser's recording indicator goes out, unless you started from **Check level first**, in which case **Turn microphone off** releases it.
