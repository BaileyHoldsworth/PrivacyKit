---
name: Webcam Test
title: "Webcam Test: Check Camera Resolution & Frame Rate | PrivacyKit"
description: "Test your webcam in the browser with a live preview, the real resolution, a measured frame rate, a lighting check and PNG snapshots. Video never leaves your device."
category: media
keywords:
  - webcam test
  - camera test
  - test my webcam
  - webcam resolution
  - webcam fps
  - check camera
  - online camera test
icon: camera-selfie
related:
  - microphone-test
  - screen-recorder
  - qr-code-reader
  - webrtc-leak-test
  - browser-fingerprint
  - exif-remover
  - keyboard-tester
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: Why does it say my camera is in use or could not start?
    a: >-
      The browser received a `NotReadableError`, meaning the operating system
      refused to hand the camera over. On Windows a webcam can usually serve
      only one program at a time, so Zoom, Teams, Skype, OBS or a second
      browser tab holding it is enough to block this page. Quit those (check
      the system tray too, since some keep running after you close their
      window), then press **Start camera** again. On a Mac the same error
      more often points to a stuck camera service; restarting the browser
      normally clears it.
  - q: My webcam is 1080p, so why does the test show 640 × 480?
    a: >-
      When a page asks for "any camera" without naming a size, most browsers
      open it in a modest default mode, commonly 640 × 480. Choose 1920 × 1080
      under **Ask the camera for** and the request changes to an ideal of that
      size. If it still comes back smaller, the status line says so, and the
      usual culprits are a USB 2.0 port or hub without the bandwidth for full
      HD, or a virtual camera (OBS, NVIDIA Broadcast) that outputs a fixed
      size of its own.
  - q: Why is the measured frame rate lower than the one the camera reports?
    a: >-
      The reported figure is the mode the driver agreed to; the measured one
      counts frames that actually reached the page. Dim light is the most
      common reason they differ: auto exposure lengthens each frame to 1/15 s
      to gather light, and a sensor cannot finish more than 15 such frames a
      second. Turn on a lamp and the number usually climbs back to 30. A busy
      CPU and a hidden or minimised tab also lower it.
  - q: I blocked the camera by mistake. How do I allow it again?
    a: >-
      In Chrome and Edge, click the icon at the left of the address bar, open
      the site settings and set Camera to Allow. In Safari use Safari >
      Settings for This Website; in Firefox click the crossed-out camera in the
      address bar and clear the block. If the browser itself has no access,
      the message mentions the system: on a Mac that is System Settings >
      Privacy & Security > Camera, and on Windows it is Settings > Privacy &
      security > Camera. Reload this page afterwards.
  - q: Is the video recorded or sent to a server?
    a: >-
      Neither. The camera stream is attached to a `<video>` element and
      nothing else: this page has no recorder and opens no connection for the
      picture. Once a second a frame is shrunk to 64 × 36 pixels in memory to
      compute brightness, then overwritten by the next. A snapshot exists only
      when you press the button, and it goes straight to your downloads folder.
  - q: Why is my picture mirrored, and is that what other people see?
    a: >-
      Self-view is mirrored by convention because it matches a bathroom mirror,
      which makes it easier to frame yourself. The person on the other end of a
      call normally receives the unmirrored image, so text on a shirt or a
      whiteboard reads correctly for them. Untick **Mirror preview** to see that
      version. Snapshots follow the checkbox, so what you save is what the
      preview shows.
  - q: The camera light stayed on after I pressed Stop. Is something still watching?
    a: >-
      Not this page. Stop calls `track.stop()` on the stream, which releases the
      device; the hardware light reflects whether any program still has it
      open. If it stays lit, another tab, a video-call app or a background
      utility is holding the camera. Closing this tab, or even switching to a
      different one, also releases it, because the test stops itself whenever
      the page is hidden.
---

## How to use

1. If the computer has more than one camera, choose it in **Camera**. Leave it on **Default camera** otherwise. Real names replace the generic entry once you grant access, because browsers keep device names hidden until then.
2. Pick a size under **Ask the camera for**, or keep **Its default size** to see what an ordinary website gets without asking. Picking 1920 × 1080 checks whether a "full HD" webcam really delivers it.
3. Press **Start camera** and choose Allow in the permission prompt. The preview appears and the stats fill in: the resolution and frame rate the driver reports straight away, the measured rate and brightness after about a second.
4. Untick **Mirror preview** to see the view people on a call receive. **Save snapshot (PNG)** downloads the current frame at full resolution, flipped or not to match the preview.
5. **Copy** above the camera details puts a plain-text summary on the clipboard for an IT ticket or a forum post. Press **Stop camera** when finished and the camera's light should go out.

## How it works

Pressing Start is the first moment the page touches the camera. It calls `navigator.mediaDevices.getUserMedia({ video: … })`, and when you have chosen a size the request carries `width: { ideal: 1920 }, height: { ideal: 1080 }`. The word *ideal* tells the browser to pick the closest mode the camera supports instead of failing outright, which is why a 720p camera asked for 1080p still starts and the status line reports the gap. A device choice is sent as `deviceId: { exact: … }`, so a missing camera produces a clear error rather than a silent swap to a different one.

The stream that comes back holds one video track. Its `getSettings()` describes what was actually negotiated: width, height, frame rate, device id and, on phones, which way the lens faces. Where the browser implements it (Chromium browsers and Safari; Firefox does not), `getCapabilities()` adds the largest size and fastest rate the driver advertises, shown under Camera details.

The measured frame rate comes from `requestVideoFrameCallback`, which fires each time a new camera frame is composited into the page. Every callback carries a running `presentedFrames` count, and the tool compares it across one-second windows. Worked example: the count moves from 412 to 442 while 1,003 ms pass, so the rate is 30 × 1000 ÷ 1003 = 29.9 fps. Browsers without that callback fall back to the frame total in `getVideoPlaybackQuality()`.

Brightness uses a scratch canvas just 64 × 36 pixels. Once a second the current frame is drawn onto it, shrinking it to 2,304 pixels, and each pixel's luma is computed with the Rec. 709 weights: 0.2126 × red + 0.7152 × green + 0.0722 × blue. A mean luma of 97 out of 255 reads as 38%. Below 35% the details suggest adding light from the front, and above 75% they flag a likely window or lamp behind you.

Stop calls `stop()` on every track and detaches the stream from the video element. The operating system then sees no open handle from this page, so the indicator light goes off unless something else is using the camera. The page also lets go of the camera by itself when you switch tabs or navigate away.

## Use cases & limitations

People reach for a camera check right before it matters: a job interview, a telehealth appointment, a proctored exam, the first meeting on a new laptop. It is equally handy after plugging in a new USB webcam, when a call app shows a black square and you need to know whether the fault lies with the camera or the app, or when comparing a built-in camera with an external one under the same light. If the problem is sound rather than picture, the [microphone test](/tools/microphone-test/) covers that half of the call.

Some limits are worth knowing:

- **Sizes depend on the link, not just the sensor.** A 4K webcam on a USB 2.0 port or a shared hub may cap out at 1080p, or offer 4K at a few frames per second.
- **The measured rate can't exceed the display's refresh rate**, because frames are counted as they are drawn. A 120 fps camera on a 60 Hz screen reads about 60.
- **Image controls aren't exposed.** Focus, exposure lock, white balance and zoom stay with the camera's own software; this page only reads.
- **Virtual cameras report what they output.** OBS, NVIDIA Broadcast and similar tools appear as ordinary cameras, so their fixed canvas size is what you will see.
- **Phones list cameras differently.** Mobile browsers usually offer just front and rear, and Safari on iOS may name them generically.

## Privacy note

Frames travel from the camera to the preview element in this tab and stop there. No recorder runs on this page, and nothing about the picture is transmitted; turning off Wi-Fi after the page loads changes nothing about how the test behaves. Two copies of pixels are ever made: the 64 × 36 brightness sample, replaced every second, and a snapshot when you ask for one, which becomes a PNG on your own device. One side effect is worth knowing. After you allow camera access, any page on this site could read the names of your cameras, which is how the list above gets filled; device names are one of the signals trackers combine, as the [browser fingerprinting guide](/guides/browser-fingerprinting/) explains. You can withdraw the permission at any time from the site settings in your address bar.
