---
name: Keyboard Tester
title: "Keyboard Tester: Check Every Key & Rollover Online | PrivacyKit"
description: "Keyboard tester for all 104 keys: each one lights as you press it, with event.key, code and location shown, plus a rollover count. Keystrokes stay on this page."
category: device
keywords:
  - keyboard tester
  - keyboard test
  - key tester
  - test my keyboard
  - keyboard checker
  - online keyboard test
  - n-key rollover test
  - keyboard ghosting test
  - javascript key code
  - event.code finder
icon: keyboard
related:
  - click-speed-test
  - dead-pixel-test
  - refresh-rate-test
  - screen-resolution
  - what-is-my-browser
  - webcam-test
  - microphone-test
  - browser-fingerprint
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I test my keyboard online?"
    a: >-
      To test a keyboard online, click the on-screen keyboard (or Tab to it),
      then press every key once.
      A key fills with blue while it is held and stays tinted after you let
      go, and the **Keys tested** counter climbs towards 104. Any key still
      untinted when you have pressed everything is the one to look at: try it
      in another program to tell a dead switch from a key the browser never
      receives.
  - q: "Why doesn't a key light up when I press it?"
    a: >-
      A key usually stays dark because the operating system or browser keeps
      that key for itself. The
      Fn key never produces an event at all, Print Screen on Windows sends
      only a key-up (the tester still catches that), and shortcuts such as
      Ctrl+W, Alt+Tab or Cmd+Q are handled before a page sees them. Keys from
      other layouts, such as the extra key beside left Shift on ISO boards,
      appear under the keyboard as "Keys outside this layout". If an ordinary
      letter stays dark, the switch or its connection is the likely fault.
  - q: "What is keyboard ghosting and how do I test for it?"
    a: >-
      Keyboard ghosting is a phantom keypress that appears when three keys sharing
      rows and columns of a simple key matrix are held together; most modern
      boards block the third key instead (called masking or jamming). To
      check, hold the combinations you use, such as W, A, Shift and Space for
      games, and watch **Held right now**. If it stops at 2 or 3 while you
      are holding more, the keyboard is dropping keys in that combination.
  - q: "What does N-key rollover mean?"
    a: >-
      N-key rollover (NKRO) means the keyboard reports every key held at
      once, however many that is. A USB keyboard using the basic boot
      protocol is limited to 6 ordinary keys plus 8 modifiers, which is why
      "6KRO" appears on spec sheets, and many laptop and office keyboards
      manage only 2 or 3 in some combinations. Press a whole row with both
      hands: **Most held at once** records the highest count the board
      delivered.
  - q: "What is the difference between event.key and event.code?"
    a: >-
      `event.key` is the character or action the keypress produces, so it
      changes with the layout and with Shift: "q", "Q" or "a". `event.code`
      names the physical position on a US-style board and never changes.
      Pressing the key labelled A on a French AZERTY keyboard gives key "a"
      but code "KeyQ", because that position holds Q on a US board. Use
      `code` for game controls and `key` for text.
  - q: "Why does a key stay blue after I let go?"
    a: >-
      A key stays blue when the browser never delivered its key-up. On a Mac, keys pressed while
      Command is held do not send a key-up, so the tester releases them all
      when Command comes up. Switching windows mid-press has the same effect,
      which is why everything is released when the test area loses focus. A
      key that stays lit with nothing held, and keeps repeating, is
      physically stuck.
  - q: "Does this page log what I type?"
    a: >-
      No, the keyboard tester keeps no log of what you type. The handler reads each event, updates the readouts and forgets it:
      there is no text buffer, no history and no network request, and only
      the most recent key is ever on screen. Closing or reloading the tab
      clears the tested marks, because they exist only in this page's memory.
---

This keyboard tester shows every key of a full-size layout and lights each one the moment your keyboard reports it, so a dead switch, a sticky key or a combination your keyboard can't handle shows up within a minute.

## How to use

1. Click the keyboard picture, or press Tab until it gets a blue outline. From then on the page captures your keys, including Tab and F5, so nothing else reacts to them.
2. Press each key in turn. While held it turns solid blue; once released it keeps a pale tint, and **Keys tested** counts how many of the 104 you have covered.
3. Read the last event under the board: `event.key`, `event.code`, the legacy `keyCode`, the location (left, right or numpad) and whether the press is an auto-repeat. The line above shows the Caps Lock and Num Lock states.
4. For a rollover check, hold several keys together. **Held right now** shows what the keyboard is reporting and **Most held at once** keeps the peak.
5. Press Esc twice in a row, or click anywhere else, to give the keys back to the page. **Reset test** clears every mark.

## How it works

The keyboard tester listens for `keydown` and `keyup` events on the focused test area and matches each event's `code` to a key on the drawing. Every drawn key carries the `KeyboardEvent.code` value that the [W3C UI Events code specification](https://www.w3.org/TR/uievents-code/) assigns to its position, such as `KeyA`, `ShiftRight` or `NumpadEnter`. When the focused test area receives a `keydown`, the script calls `preventDefault()` so the browser takes no action, adds the code to a set of held keys, colours the matching key and marks it as tested. The `keyup` removes it from the set. The rollover figure is simply the size of that set, and the peak is the largest size seen since the last reset.

A worked example: hold Left Shift, then press the key two places right of L on a US board. The first event reads key `Shift`, code `ShiftLeft`, keyCode 16, location 1 (Left). The second reads key `"` (a double quote, because Shift is down), code `Quote`, keyCode 222, location 0 (Standard), and **Held right now** shows 2. On a UK layout the same physical key gives `@` instead, while the code stays `Quote`. In Chromium browsers the drawing relabels its character keys from your active layout through `navigator.keyboard.getLayoutMap()`, so the faces match what is printed on your keycaps.

| Rollover rating | Keys reported together | Where you find it |
|---|---|---|
| 2KRO | 2 guaranteed, more only in some combinations | Older membrane and many laptop keyboards |
| 6KRO | 6 normal keys plus 8 modifiers | USB boot protocol ([HID 1.11](https://www.usb.org/document-library/device-class-definition-hid-111)), most office boards |
| NKRO | Every key held | Gaming and most mechanical keyboards |

## Use cases & limitations

People reach for this after spilling coffee on a laptop, when buying a second-hand keyboard, after swapping switches or keycaps on a mechanical board, or when a game ignores the jump key while they run diagonally. Developers use the readouts to find the exact `code` or `key` string a handler should match. For the mouse, the [click speed test](/tools/click-speed-test/) includes a button, wheel and double-click check, and the [webcam test](/tools/webcam-test/) covers the camera.

Not every key can reach a web page. Fn is handled inside the keyboard, media keys may go straight to the operating system, and shortcuts like Alt+F4, Ctrl+Alt+Delete or Cmd+Tab are never passed on. The layout drawn is US ANSI, so ISO and JIS extras are listed by code under the board rather than drawn. Phone on-screen keyboards mostly report `Unidentified`, so this is a test for physical keyboards, including Bluetooth ones paired with a tablet.

## Privacy note

Keystrokes are read by a script in this tab and nowhere else. Nothing is typed into a text field, no sequence of keys is kept, and the page sends nothing anywhere as you press; only the last key's details and the set of tested positions are held, in memory, until you reset or leave.
