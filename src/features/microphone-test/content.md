---
name: Microphone Test
title: "Microphone Test: Live Level Meter & Test Recording | PrivacyKit"
description: "Check your microphone in the browser with live peak and RMS levels in dBFS, clipping alerts, sample rate and a 5-second test clip. Audio stays on your device."
category: media
keywords:
  - microphone test
  - mic test
  - test my microphone
  - mic level meter
  - microphone clipping
  - dbfs meter
  - online mic test
icon: microphone
related:
  - webcam-test
  - screen-recorder
  - webrtc-leak-test
  - browser-fingerprint
  - voice-recorder
  - tone-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: What level should my microphone show when I talk?
    a: >-
      For calls and voice recordings, aim for peaks between about -18 and -6
      dBFS at your normal speaking distance, with the RMS reading somewhere
      around -30 to -20 dBFS. That leaves headroom for a laugh or a cough
      without clipping. If your peaks barely reach -35 dBFS, raise the input
      level in your system sound settings or move closer; if the Clipping
      badge lights up, back off or turn the gain down.
  - q: What does clipping mean, and why does it matter?
    a: >-
      A digital recording has a ceiling, 0 dBFS, where the sample value is at
      its largest. Sound louder than that cannot be stored, so the tops of the
      waveform are sliced flat. You hear it as a harsh crackle on loud
      syllables, and no later processing can rebuild the missing part. The
      meter counts every burst where a sample reaches full scale, which is the
      cue to lower the gain before an important call or recording.
  - q: Should I leave echo cancellation and noise suppression on?
    a: >-
      For video calls on laptop speakers, yes: echo cancellation stops the
      other person hearing themselves through your microphone, and noise
      suppression removes steady hums such as fans and air conditioning. For
      music, a podcast recorded on headphones, or diagnosing the hardware,
      switch them off, because both filters can make a voice sound thin or
      watery and can mask a fault in the microphone itself. Automatic gain is
      off by default here so that the meter shows your true level.
  - q: Why does my Bluetooth headset microphone sound muffled?
    a: >-
      When a Bluetooth headset's microphone is in use it switches to the
      hands-free profile, which carries audio at 16 kHz or even 8 kHz in each
      direction, compared with 48 kHz for a wired or USB microphone. Speech
      loses its crisp consonants and music playback degrades at the same time.
      Record a test clip and compare it with your laptop's built-in microphone;
      if the difference is obvious, use a wired or USB microphone for important
      calls. Some browsers resample the input before reporting it, so the
      recording is a better guide than the sample rate figure.
  - q: Can this test my speakers or headphones too?
    a: >-
      Only indirectly. The meter and readouts measure input. Playing back
      the 5-second recording uses your output device, so if you hear nothing
      when you press play, check the system output and the volume before
      blaming the microphone. The live sound is never sent to your speakers,
      which avoids a feedback howl on laptops.
  - q: Is my voice uploaded or saved anywhere?
    a: >-
      No. Microphone audio feeds a Web Audio analyser inside this tab, which
      overwrites its small buffer roughly sixty times a second, and the page
      makes no network request with any of it. The optional test recording is
      held in memory as a Blob. It disappears when you close or leave the page
      unless you choose Download recording.
  - q: Why does my microphone show 1 channel when it is a stereo mic?
    a: >-
      Browsers commonly deliver one channel while voice processing is on,
      because echo cancellation and noise suppression work on a single mixed
      signal. Untick all three processing options and the input restarts; a
      genuinely stereo USB microphone or audio interface will then often report
      2. Built-in laptop arrays with several capsules still arrive as mono,
      because the system combines them before the browser sees the sound.
---

## How to use

1. Pick an input in **Microphone**, or leave **Default microphone** to use whatever your system has selected. The real device names fill in once access is granted.
2. Decide on **Voice processing**. Echo cancellation and noise suppression start ticked because that is how call apps run; untick them to hear and measure the bare microphone. Automatic gain starts off so the readings reflect your actual level.
3. Press **Start microphone** and allow access. Talk normally. The bar shows RMS in solid ink over the lighter peak level, with a thin marker holding the highest recent peak for 1.5 seconds, and the strip above scrolls the last four seconds of sound.
4. Watch **Peak**, **RMS**, **Loudest peak** and **Clipping**. A red bar and a Clipping badge mean the signal touched 0 dBFS. The second row shows the sample rate, bit depth, channel count and which processing the browser actually applied.
5. Press **Record 5 seconds**, say a sentence or two, and play the clip back. **Download recording** saves it. **Copy results** copies a text summary. **Stop microphone** releases the device.

## How it works

Your microphone delivers a stream of numbers between -1 and +1, tens of thousands per second, and dBFS (decibels relative to full scale) describes how close they come to that limit. The page connects the stream to a Web Audio `AnalyserNode` and, on every animation frame, copies its latest 2,048 samples with `getFloatTimeDomainData`. At 48,000 Hz that block spans 42.7 milliseconds.

Two numbers come out of each block. Peak is the largest absolute sample, converted with 20 × log₁₀(peak). RMS is the square root of the mean of the squared samples, which tracks loudness as you perceive it far better than a single spike. Worked example: a block whose largest sample is 0.25 has a peak of 20 × log₁₀(0.25) = -12.0 dBFS. If that block is a steady tone, its RMS is 0.25 ÷ √2 = 0.177, which is -15.1 dBFS. A full-scale sine therefore reads -3.0 dBFS RMS here; some hardware meters add 3 dB so that the same tone reads 0, and this one deliberately does not.

Clipping is flagged when any sample reaches 0.999 of full scale, which displays as 0.0 dBFS. A converter cannot store anything louder, so a block that hits the ceiling has almost certainly been flattened. Readings a little above zero, such as +1.7 dBFS, are possible too: Web Audio works in floating point and does not clamp, so resampling or automatic gain applied after the converter can overshoot. Those count as clipping as well. Samples that clip within 300 ms of each other count as one event, so one shout reads as one, not dozens.

The bar falls at 24 dB per second after a peak, which keeps it readable. The scrolling view draws one column per frame on a dB scale from -60 to 0, peak in a light shade and RMS in ink, with clipped columns in red. A dB scale makes quiet speech visible; on a linear scale anything below -30 dBFS would be a hairline.

The processing switches become `echoCancellation`, `noiseSuppression` and `autoGainControl` constraints on `getUserMedia`. The browser may ignore a request, so the readout comes from `track.getSettings()`, along with the sample rate, bit depth and channel count. A stat marked with an asterisk means the browser hid the device rate and the figure is the audio engine's rate instead.

The test recording uses `MediaRecorder` on the same stream. Chrome, Edge and Firefox produce WebM with the Opus codec at about 128 kbit/s, so 5 seconds comes to roughly 80 KB. Browsers that can't write WebM, older Safari versions among them, produce MP4 audio with AAC instead, saved as `.m4a`. Chrome's WebM files are written without a length in their header, which makes players show a blank duration, so the page inserts the measured duration into the file's Info section before you play or download it.

## Use cases & limitations

The usual moment is just before something important: a job interview on Teams, a podcast session, a first stream, or the third time a colleague says "you're breaking up". The meter answers the quick question (is any sound arriving at all?) and the deeper one (is it too quiet, too hot, or being mangled by processing?). Comparing two microphones under the same conditions is a matter of switching the list while you keep talking. For checking the camera half of the same call, use the [webcam test](/tools/webcam-test/).

What it cannot do:

- **It measures digital level, not loudness in the room.** dBFS depends on the microphone's sensitivity and the system input gain, so it cannot tell you how many decibels of sound pressure reached the capsule.
- **Your call app may process differently.** Zoom and Teams run their own echo and noise filters on top of, or instead of, the browser's, so a clip recorded here is a close guide rather than an exact preview.
- **Output isn't measured.** Silent playback points to your speakers or volume, not the microphone.
- **Safari ignores some switches.** On iPhone and iPad the system decides on voice processing, and the in-effect readout shows what was really applied.

## Privacy note

The audio path is a closed loop inside this tab: microphone, analyser, a muted output node and the screen. Nothing is streamed or uploaded, and the meter never writes audio to storage. The 2,048-sample buffer is overwritten every frame. The only copy that outlives a frame is the 5-second clip, and only if you press record; it sits in memory until you download it, record again or leave. Stop ends every track, and switching to a different tab releases the microphone too, so the browser's recording indicator goes away.
