---
name: Online Notepad
title: "Online Notepad: Private Notes Saved in Your Browser | PrivacyKit"
description: A private online notepad that autosaves to this browser only. Keep several notes, count words, download .txt or .md, and lock them with an encrypted passphrase.
category: privacy
keywords:
  - online notepad
  - notepad online
  - private notepad
  - online notes
  - browser notepad
  - notepad with autosave
  - encrypted notepad
  - password protected notepad
  - distraction free writing
  - online text editor
  - scratchpad
icon: notes
related:
  - text-encryption
  - word-counter
  - markdown-preview
  - text-redactor
  - passphrase-generator
  - case-converter
  - text-diff
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "Where does this online notepad save my notes?"
    a: >-
      The notepad saves notes in your browser's localStorage for
      privacykit.dev, on the device you are using, and nowhere else. No
      account exists and no server keeps a copy, so the notes appear only in
      the same browser profile on the same device. Open the page in another
      browser, or on your phone, and you get a separate, empty notepad.
  - q: "Can other people read my notes?"
    a: >-
      Anyone who can use this browser profile can read unlocked notes, either
      by opening this page or by looking under Local storage in the browser's
      developer tools. On a shared or family computer, set a passphrase lock:
      the stored copy then becomes AES-256-GCM ciphertext that shows nothing
      until the passphrase is typed. The notes can't be read from another
      device, because they never leave this one.
  - q: "Will clearing my browser history delete my notes?"
    a: >-
      Clearing history alone usually leaves the notes, but clearing cookies
      and site data deletes them, locked or not. Private and incognito windows
      throw everything away when the last private window closes, and Safari
      removes a site's stored data after seven days of browsing without a
      visit to it. Use **Download all notes (.zip)** as a backup before any
      clean-up.
  - q: "How does the passphrase lock protect my notes?"
    a: >-
      The passphrase lock turns your passphrase into a 256-bit key with
      600,000 rounds of PBKDF2-HMAC-SHA-256 and a random 16-byte salt, then
      encrypts all notes with AES-256-GCM before every save, using a new
      12-byte IV each time. Only the salt, round count, IV and ciphertext are
      stored. The key exists in page memory while the notes are open and is
      dropped on **Lock now** or when the tab closes.
  - q: "What happens if I forget the notepad passphrase?"
    a: >-
      A forgotten notepad passphrase means the locked notes are lost. The
      passphrase is never stored, so there is no reset link and no recovery
      key, and guessing is slowed on purpose by the 600,000 key-derivation
      rounds. The lock screen offers to delete the locked notes so you can
      start again; anything you downloaded earlier is unaffected.
  - q: "How much text can the notepad hold?"
    a: >-
      Browsers give each site roughly 5 MB of localStorage, shared by every
      page on privacykit.dev, which is still several hundred thousand words
      of plain text. A lock adds about a third, because ciphertext is stored
      as base64. When storage fills, the status line says the note was not
      saved instead of failing quietly.
  - q: "Can I sync notes between my phone and computer?"
    a: >-
      Notes don't sync between devices, by design: there is no account and no
      server for them to travel through. To move a note, download it as .txt
      or .md and use **Open file** on the other device, or download every
      note at once as a .zip and open the ones you need.
---

An online notepad is only as private as the place it keeps your words, and this one keeps them in exactly one place: the storage your browser sets aside for this site, on this device. No account, no sync, no server copy.

## How to use

1. Start typing in the **Note** box. Each pause of under half a second saves the text, and the line beneath reads **Saved on this device** with the time of the last write.
2. Add a **Title** if you like; otherwise the first line names the note in the **Note** list. **New note** starts another one, the list switches between them, and **Delete note** removes the note on screen after asking.
3. **Focus mode** gives the writing the whole window; **Esc** brings the page back. Tick **Monospace** for code or columns lined up with spaces.
4. **Download .txt** saves the text as is; **Download .md** puts the title on top as a Markdown heading. **Download all notes (.zip)** bundles every note as its own .md file, which is the nearest thing to a backup. **Open file** turns a .txt or .md file into a new note.
5. To encrypt everything, open **Passphrase lock**, type a passphrase twice and press **Encrypt my notes**. **Lock now** clears the notes from the page until the passphrase goes in again.

## How it works

Saving is a single `localStorage.setItem` call: the page serialises every note (an id, the title, the text and two timestamps) to JSON and writes it under one key, `pk-notepad-v1`, which the browser keeps on disk in its profile folder until something deletes it. The word count treats each run of letters or digits as one word and lets an apostrophe or hyphen join two runs, so "don't" and "well-known" count once each. The character figure counts Unicode code points, which makes an emoji one character rather than two.

With a lock, the JSON is encrypted before it reaches storage. Locking with the passphrase `tram-quiet-maple-ninety` goes like this:

1. The page draws a 16-byte salt from `crypto.getRandomValues()`.
2. PBKDF2 ([RFC 8018](https://www.rfc-editor.org/rfc/rfc8018)) with HMAC-SHA-256 stretches passphrase and salt through 600,000 rounds, the figure in [OWASP's password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), into a 256-bit AES key. That costs you well under a second once; it costs someone guessing millions of passphrases the same for every guess.
3. Every save draws a fresh 12-byte IV, encrypts the JSON with AES-256-GCM and stores the salt, round count, IV and ciphertext. The 16-byte GCM tag makes a wrong passphrase, or one altered byte, fail cleanly rather than produce garbage.

While the notes are open, the key sits in page memory as a non-extractable `CryptoKey`; **Lock now** or closing the tab discards it. The passphrase itself is never written down.

## Use cases & limitations

It suits small, private writing that shouldn't land in a cloud document: a reference number read out during a call, a draft reply left to cool off, a packing list, or notes on a work laptop that you lock before stepping away.

The limits are worth stating plainly:

- **Unlocked means readable.** Anyone using this browser profile can open unlocked notes, and so can a browser extension allowed to read every site. A lock protects the stored copy, not text that is open on screen.
- **Clearing site data deletes them.** So does a private window closing, and Safari can purge a site's storage after seven days of use without a visit. Download a .zip now and then.
- **No sync.** Chrome and Firefox on the same computer keep separate notepads. With the page open in two tabs, each follows the other's saves, but typing in both at once can lose a few words from one.
- **The lock hides content, not existence.** The ciphertext still shows that notes exist and roughly how long they are.

For one-off secrets you need to send, the [text encryption tool](/tools/text-encryption/) makes a sealed string you can paste anywhere; for word and sentence statistics on a finished draft, use the [word counter](/tools/word-counter/).

## Privacy note

Saving, encrypting, zipping and downloading all happen on your device, and no request the notepad makes carries a title, a note or the passphrase.
