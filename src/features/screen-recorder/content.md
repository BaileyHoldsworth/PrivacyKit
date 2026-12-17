---
name: Screen Recorder
title: "Screen Recorder: Record Your Screen in the Browser | PrivacyKit"
description: "Record a screen, window or tab with optional tab audio and microphone, then save it as WebM or MP4. Runs in a desktop browser with no upload, account or install."
category: media
keywords:
  - screen recorder
  - record screen
  - online screen recorder
  - browser screen recorder
  - record tab with audio
  - screen capture
  - record screen without software
icon: screen-share
related:
  - webcam-test
  - microphone-test
  - image-compressor
  - exif-remover
  - voice-recorder
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: Can I record my phone or tablet screen with this?
    a: >-
      Not from a web page. Safari on iPhone and iPad and Chrome on Android
      don't offer the screen-capture API that this tool depends on, so the page
      tells you so instead of showing a Start button that can't work. Both
      systems have a recorder built in: on iOS add Screen Recording to Control
      Centre, and on most Android phones it sits in the Quick Settings panel.
  - q: Why does my recording have no sound?
    a: >-
      Audio has to be offered by the browser and switched on in its share
      dialog, which has its own audio checkbox. Chrome and Edge can include the
      sound of a shared tab, and on Windows the whole system's sound when you
      share an entire screen; sharing a single window carries no audio. Firefox
      and Safari capture video only. When system audio isn't available, tick
      **Microphone narration** to at least record your voice.
  - q: How long can a recording be?
    a: >-
      The limit is memory, not a timer. At the Standard setting a busy screen
      produces up to about 1.1 GB an hour, and every byte stays in this tab
      until you download it. Most desktops cope with an hour or two; the page
      warns you once a recording passes 1 GB. For long sessions choose
      Compact, or stop and start a fresh recording every 30 to 60 minutes so a
      crash can only cost you one part.
  - q: Should I choose WebM or MP4?
    a: >-
      WebM with VP9 gives the smallest file for screen content and plays in
      Chrome, Edge, Firefox and VLC. Pick MP4 with H.264 if the video is going
      into iMovie, Final Cut, PowerPoint or an upload form that rejects WebM,
      or if you'll watch it in QuickTime. The list greys out whichever formats
      your browser can't write, so the choice you see depends on the browser
      and its version.
  - q: Why is part of my recording black?
    a: >-
      Streaming services such as Netflix, Disney+ and Prime Video protect their
      video with DRM, and browsers deliberately blank that content in any
      capture, so the player area records as a black rectangle while the rest
      of the screen comes through normally. Some apps also mark their windows
      as excluded from capture. Neither can be worked around from a web page.
  - q: What happens if I press Stop sharing in the browser's bar?
    a: >-
      The recording ends at that moment and is finished exactly as if you had
      pressed Stop here. The page notices that the shared video track has
      ended, closes the file and shows the playback with its Download button,
      so nothing captured before that point is lost.
  - q: Is my recording uploaded anywhere?
    a: >-
      No. The encoder runs inside your browser, and each second's output is
      appended to a list of chunks held by this tab. Download turns that list
      into a single file on your disk through a local blob link. There is no
      server-side copy, which also means there is no way to recover a
      recording after the tab closes, so download it before you leave.
---

## How to use

1. Choose a **Format**, a **Quality** and a **Frame rate**. WebM with VP9 at Standard and 30 fps suits most tutorials and bug reports. Pick Sharp text for small code or spreadsheet cells, and 60 fps only for fast motion such as games.
2. Under **Sound**, keep **Tab or system audio** ticked if the thing you're recording makes noise, and tick **Microphone narration** to talk over it.
3. Press **Start recording**. Your browser opens its own share dialog listing screens, windows and tabs; pick one, and turn on its audio switch if you want sound. With narration on, the microphone prompt follows.
4. Go and do the thing you want to capture. The **Elapsed** timer and **Size so far** keep counting here. **Pause** suspends the file without ending it, and **Resume** carries on.
5. Press **Stop** here, or **Stop sharing** in the browser's bar. Play the result in **Your recording**, then press **Download**. **Discard** throws it away, and starting a new recording replaces it.

## How it works

The page cannot see your screen until you pick something in the browser's dialog. `navigator.mediaDevices.getDisplayMedia()` opens that dialog, and only the surface you choose comes back, as a `MediaStream` with one video track and, if you allowed it, one audio track. Its settings report whether you shared a whole screen, a window or a tab, and at what size, which is what the **Capturing** readout shows.

Narration is a second stream from `getUserMedia`. A recorder writes one audio track, so when both tab audio and the microphone are present they are mixed with Web Audio: each track becomes a `MediaStreamAudioSourceNode`, both connect to one `MediaStreamAudioDestinationNode`, and that node's output becomes the single audio track for the recording. With only one source, its track is used directly.

`MediaRecorder` then encodes video and audio together. The format list tries VP9 first, because it handles flat colours and sharp text efficiently, then VP8, then MP4 with H.264, keeping whichever `MediaRecorder.isTypeSupported()` accepts. Audio is Opus in WebM and AAC in MP4, at 128 kbit/s.

Quality sets `videoBitsPerSecond`, a target the encoder aims for rather than a fixed rate. Standard is 2.5 Mbit/s: 2,500,000 ÷ 8 = 312,500 bytes a second, or 18.75 MB a minute for a screen that keeps changing. A 12-minute product demo with constant scrolling therefore lands near 12 × 18.75 = 225 MB, plus about 11.5 MB of audio. The same 12 minutes spent on mostly static slides often comes out under 50 MB, because unchanged frames cost almost nothing.

The recorder is started with a one-second timeslice, so every second it hands over a chunk of encoded data, which is kept in a list and added to **Size so far**. Pause calls `recorder.pause()`, and the paused time is left out of both the timer and the file. Stop ends the recorder and every capture track, which also removes the browser's sharing indicator straight away.

There is one repair step. WebM is written as a stream, before anyone knows how long it will be, so Chrome, among others, never puts a Duration element in the file's header; players then show no length and seek poorly. Once the recorder stops, the tool reads the start of the file, finds the Segment Info element and adds an 11-byte Duration holding the elapsed recording time. The video data itself is untouched.

## Use cases & limitations

A browser recorder fits the quick jobs: a bug report that shows the steps instead of describing them, a two-minute walkthrough for a colleague, a recording of a web app for a support ticket, or a lecture slide sequence with your voice over it. Nothing has to be installed, which matters on a locked-down work laptop. Before sending a recording, check the camera and audio side of a call with the [webcam test](/tools/webcam-test/), and if you also capture stills, the [EXIF remover](/tools/exif-remover/) cleans photos before you share them.

Know the boundaries:

- **Desktop browsers only.** Mobile Safari and Chrome on Android don't support screen capture from a page.
- **Only this tab does the recording.** Closing or reloading it, or the browser discarding it under memory pressure, loses an unsaved recording. The page asks before you leave while a recording is running or not yet downloaded.
- **Long recordings sit in memory.** Expect roughly 1.1 GB an hour at Standard on a busy screen.
- **No editing.** There's no trimming, cropping or webcam overlay; use a video editor afterwards.
- **Whatever is visible is recorded.** Notifications, chat pop-ups and open tabs all end up in the video if they appear on the shared surface. Turn on Do Not Disturb first, or share one window rather than the whole screen.

## Privacy note

The page gets pixels only from the surface you choose in the browser's own dialog, and only until you stop sharing. Encoded chunks stay in this tab and are never sent anywhere; you can record with the network unplugged once the page has loaded. The downloaded file is assembled locally and written straight to your downloads folder. When you press Stop, or the sharing ends any other way, every capture and microphone track is stopped at once, and the browser's recording indicators go out.
