---
name: Text to Speech
title: "Text to Speech: Read Text Aloud with Private Voices | PrivacyKit"
description: "Text to speech in your browser: read any text aloud with voices installed on your device, word-by-word highlighting, and speed, pitch and volume controls."
category: media
keywords:
  - text to speech
  - tts
  - read aloud
  - read text aloud online
  - text reader
  - speech synthesis
  - text to voice
  - free text to speech
  - listen to text
  - offline text to speech
icon: volume
related:
  - voice-recorder
  - image-to-text
  - word-counter
  - tone-generator
  - microphone-test
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "Does this text to speech tool send my text to a server?"
    a: >-
      This text to speech tool keeps your text on the device as long as you
      use a voice listed under "On this device", which is all you see by
      default. Those voices are speech engines built into your operating
      system. Online voices, such as Chrome's "Google" voices and Edge's
      "Online (Natural)" voices, send the text to Google or Microsoft to be
      spoken, so they stay hidden until you tick the box and are labelled
      with the company they report to.
  - q: "Can I download the speech as an MP3 or WAV file?"
    a: >-
      Speech from this page can't be downloaded, because the Web Speech API
      plays straight to your speakers and gives a web page no access to the
      audio. Capturing the tab's sound usually misses it too, since the
      system speaks outside the page. If you need a file, your operating
      system can make one: on a Mac, `say -o reading.aiff -f notes.txt`
      in Terminal saves a text file as audio with the same voices.
  - q: "Why does the voice list look different on another computer?"
    a: >-
      The voice list comes from the operating system and browser, not from
      this page. Windows ships a few Microsoft voices, macOS offers dozens
      plus downloadable Enhanced and Premium versions, and Android uses the
      Google speech engine. To add voices, go to System Settings >
      Accessibility > Spoken Content on a Mac, or Settings > Time & language >
      Speech on Windows, then reload this page.
  - q: "Why doesn't word highlighting work with every voice?"
    a: >-
      Word highlighting depends on boundary events, which the speech engine
      sends as it reaches each word, and not every engine sends them. Most
      on-device voices in Chrome, Edge and Safari do; many online voices and
      some Linux engines don't. When none arrive, the read-along view
      highlights the whole passage being spoken instead, and the progress
      line says so when reading ends.
  - q: "Why does text to speech stop after a few seconds in Chrome?"
    a: >-
      Chrome's online voices are known to cut off a single utterance after
      roughly 15 seconds of speech. This page avoids that by splitting the
      text at sentence boundaries into passages of at most 220 characters,
      about 13 seconds at normal speed, and queueing them one after another.
      The same split lets speed, pitch or voice changes take effect from the
      passage being read.
  - q: "What reading speed should I choose?"
    a: >-
      A reading speed of 1.0× is about 150 to 170 words per minute for most
      voices, close to a relaxed speaking pace. Proofreading by ear works
      best at 0.8× to 1.0×, where small errors stand out, while 1.3× to 1.5×
      suits skimming a long article. Above 1.5× many voices start clipping
      syllables. The word count under the text box estimates the reading time
      at the speed you set.
  - q: "Can text to speech read a PDF or a photo of a page?"
    a: >-
      Text to speech reads any text you can paste, so copy the words out of a
      PDF, web page or document and paste them into the box. A scanned PDF or
      a photo holds pictures of letters, not text; run it through the
      [image to text](/tools/image-to-text/) tool first to recognise the
      words on your device, then paste the result here.
---

Text to speech turns typed or pasted words into spoken audio, and here it uses only the voices already on your device unless you choose otherwise.

## How to use

1. Put the words you want spoken in **Text to read aloud**. The line under it counts words and estimates the reading time.
2. Pick a **Language** to narrow the list, then a **Voice**. Only voices that run on this device are listed; tick **Also list online voices** to add the cloud ones, each labelled with the company it sends text to.
3. Set **Speed** (0.5× to 2×), **Pitch** and **Volume**.
4. Press **Speak**, or Ctrl+Enter (Cmd+Enter on a Mac) in the text box. **Pause** and **Resume** hold your place; **Stop** ends it. Changing a setting mid-way restarts the current passage with it.
5. Follow along in **Read-along**, where the current word is highlighted and finished text fades.

## How it works

This page reads text through the browser's [Web Speech API](https://webaudio.github.io/web-speech-api/), which passes each passage to a speech engine and plays the sound it makes. The engine is part of your operating system or browser, and every voice it offers carries a `localService` flag: true means synthesis runs on this device, false means the text is sent to a remote server. The tool lists only `localService` voices until you opt in.

Before speaking, the text is cut into passages of up to 220 characters at sentence breaks, falling back to commas and then spaces for very long sentences. Every passage becomes a `SpeechSynthesisUtterance` carrying the chosen voice, speed, pitch and volume, and all of them are queued at once, inside your click, so that browsers which only allow speech after a tap still play the whole text.

As the engine reaches each word it fires a boundary event with a character index counted from the start of that passage, and the page adds the passage's own offset to find the word in your full text. Worked example: in "Meet at the Fitzroy Gardens gate at 4:15 on Saturday. Bring the blue folder and the spare key for the shed." (107 characters, a single passage), the boundary for "gate" arrives with index 28 and length 4, so characters 28 to 31 are highlighted. Had that text been the second passage, starting at character 220, the same event would highlight characters 248 to 251. At 1.0× its 21 words take about 8 seconds.

| | On-device voices | Online voices |
|---|---|---|
| Where your text goes | Stays on this device | Sent to Google, Microsoft or another provider |
| Works offline | Yes | No |
| Word highlighting | Usually | Often not |
| Shown by default | Yes | Only after you tick the box |
| Examples | Windows "Microsoft Zira", macOS "Karen" and "Samantha" | Chrome "Google UK English Female", Edge "Microsoft Natasha Online (Natural)" |

## Use cases & limitations

People use it to proofread by ear (a missing word that the eye skips is obvious when a voice stumbles over it), to listen to an article while cooking, to check how a name or foreign phrase might be pronounced, to give tired eyes a rest, and as a reading aid for dyslexia or low vision. A [word counter](/tools/word-counter/) helps trim a script to length before you listen.

Voice quality depends entirely on what your system provides, so the same text sounds polished on a recent Mac and robotic on an older Windows install. There is no audio download, because browsers don't expose speech output to pages. Pause is unreliable on Android, where some versions stop instead, and the highlight drifts slightly with voices that report positions loosely.

## Privacy note

With an on-device voice, your text goes from this page to your operating system's speech engine and out of your speakers; the page makes no network request with it. Only if you tick **Also list online voices** and choose one is the text sent across the internet, to the company named in that voice's label. Your chosen voice, speed and pitch are remembered in this browser's local storage for next time; the text itself is never stored.
