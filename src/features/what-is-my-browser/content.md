---
name: What Is My Browser
title: "What Is My Browser? Version, OS & Settings Check | PrivacyKit"
description: "What is my browser? See your browser name and exact version, engine, operating system, device type and key settings, with a plain-text report to copy for support."
category: device
keywords:
  - what is my browser
  - what browser am i using
  - browser version check
  - which browser do i have
  - my user agent
  - browser and os version
  - is cookies enabled
  - check javascript enabled
  - browser info for support
icon: browser
related:
  - browser-fingerprint
  - screen-resolution
  - what-is-my-ip
  - webrtc-leak-test
  - keyboard-tester
  - refresh-rate-test
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "What browser am I using?"
    a: >-
      The browser you are using is named in large type at the top of this
      page, with its major version, for example Chrome 131, Safari 18 or
      Firefox 133. The rows below add the full version number, the rendering
      engine (Blink, WebKit or Gecko), your operating system and whether the
      device counts as a desktop, phone or tablet.
  - q: "How do I find my browser version?"
    a: >-
      Your browser version is the **Full browser version** row on this page.
      To see it inside the browser instead: in Chrome open Settings > About
      Chrome, in Edge Settings > About Microsoft Edge, in Firefox Settings >
      General > Firefox Updates, and in Safari the Safari menu > About Safari.
      Those About pages also check for updates, which this page cannot do.
  - q: "Why does it say Windows 10 or 11?"
    a: >-
      "Windows 10 or 11" appears when only the user agent string is
      available, because both versions send the same `Windows NT 10.0`
      token. Chrome, Edge and other Chromium browsers reveal the difference
      through client hints: a platform version of 13 or higher means Windows
      11. Firefox does not offer client hints, so it shows both names.
  - q: "Why does my Mac show macOS 10.15.7?"
    a: >-
      macOS 10.15.7 shows because Safari, Chrome and Firefox all freeze the
      Mac version in the user agent string at 10.15.7 (Catalina), whatever
      you actually run, to reduce fingerprinting. In Chrome and Edge this
      page asks client hints for the real version, such as 15.2 (Sequoia);
      in Safari and Firefox the frozen number is all a website can see.
  - q: "What is a user agent string?"
    a: >-
      A user agent string is a line of text your browser sends in the
      `User-Agent` header with every request, naming the browser, its engine
      and the operating system. Each browser piles on compatibility tokens,
      so Chrome's string also says Mozilla, AppleWebKit and Safari. The
      complete string is the last row of the details list.
  - q: "What is the difference between Do Not Track and Global Privacy Control?"
    a: >-
      Do Not Track and Global Privacy Control are both signals asking sites
      not to track you, but only Global Privacy Control has legal weight:
      California's privacy regulations require covered businesses to treat
      it as an opt-out of selling or sharing personal data. Do Not Track was
      widely ignored and Safari removed it. This page shows whether your
      browser sends each one.
  - q: "Is my browser up to date?"
    a: >-
      This page can't tell whether your browser is up to date, because it
      makes no network request to look up the latest release. It shows your
      exact version so you can compare it with the vendor's release notes,
      or open the browser's About page, which checks and installs updates.
      Chrome, Edge and Firefox update themselves after a restart; Safari
      updates with macOS or iOS.
---

Answering "what is my browser" is the first thing most help desks ask for, and this page does it for you: the browser and its version, the engine underneath, your operating system and device, and the settings that most often break websites, ready to copy into a support ticket.

## How to use

1. Read the headline for the short answer, such as "Chrome 131 on Windows 11".
2. Check the four stats for browser, engine, operating system and device type, then the details list for the full version, cookies, storage, languages, time zone, screen and the privacy signals.
3. Press **Copy report for support** to put everything in plain text on your clipboard, then paste it into the email, chat or bug report.
4. Resize the window if someone needs your viewport; that row updates live.

## How it works

The page identifies your browser from two sources the browser itself provides: User-Agent Client Hints where available, and the user agent string everywhere. Chromium browsers expose `navigator.userAgentData`, whose brand list says "Microsoft Edge" or "Google Chrome" directly; the page then calls `getHighEntropyValues()` for the full version, the real operating system version, the processor architecture and, on Android, the phone model. Safari and Firefox lack client hints, so the page reads `navigator.userAgent`, the same text sent in the `User-Agent` request header defined in [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110#name-user-agent).

Tokens are checked from most to least specific, because nearly every string contains words borrowed from others. Take `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36 Edg/132.0.0.0`. It mentions Chrome and Safari, but `Edg/` is tested first, so the result is Microsoft Edge 132. `Chrome/132` gives the Blink engine version, and `Windows NT 10.0` narrows the system to Windows 10 or 11. If client hints then report a platform version of 15.0.0, which is 13 or higher, the answer becomes Windows 11.

| Token in the string | Means |
|---|---|
| `Edg/`, `EdgA/`, `EdgiOS/` | Microsoft Edge |
| `OPR/` | Opera |
| `Firefox/`, `FxiOS/` | Firefox |
| `CriOS/` | Chrome on iPhone or iPad |
| `Chrome/` with none of the above | Chrome or another Chromium browser |
| `Version/` plus `Safari/` | Safari |

Settings come from standard properties: `navigator.cookieEnabled`, a test write to `localStorage`, `navigator.languages`, the `Intl` time zone, `navigator.maxTouchPoints`, `navigator.doNotTrack` and `navigator.globalPrivacyControl`.

## Use cases & limitations

Support teams ask for this when a site misbehaves in one browser, developers use it to confirm what a tester was running, and it is a quick way to check that cookies and storage aren't blocked before blaming a login page.

The answer is only as honest as the browser. Extensions and developer tools can spoof the user agent, Brave deliberately looks like Chrome in its string (the page asks Brave's own API to tell them apart), and all iPhone browsers run on WebKit whatever their name. Privacy settings that trim client hints reduce the detail. These values also feed tracking scripts; the [browser fingerprint viewer](/tools/browser-fingerprint/) shows how they combine into an identifier.

## Privacy note

Everything is read by this page from your browser's own properties and shown only to you. No request carries the results anywhere, and the report exists only when you copy it.
