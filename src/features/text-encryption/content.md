---
name: Encrypt Text (AES-256)
title: Encrypt Text with a Password (AES-256-GCM) | PrivacyKit
description: "Encrypt and decrypt text with a passphrase in your browser: AES-256-GCM, keyed by 600,000 rounds of PBKDF2. Paste the result anywhere; only the passphrase opens it."
category: crypto
keywords:
  - encrypt text
  - decrypt text
  - aes text encryption
  - encrypt message with password
  - password protect text
  - aes-256-gcm
  - pbkdf2
  - secret message
icon: lock-code
related:
  - passphrase-generator
  - password-strength-checker
  - key-generator
  - hash-generator
  - hmac-generator
  - base64-encoder-decoder
  - text-redactor
  - online-notepad
privacy: local
affiliateGroup: passwords
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: What happens if I forget the passphrase?
    a: >-
      The text is gone, by design. The passphrase never leaves your device and
      is not stored anywhere, the key is rebuilt from it each time, and AES-256
      has no known shortcut. The only way back in is to guess the passphrase,
      which is precisely what a strong one prevents. If you can't trust your
      memory, keep the passphrase in a password manager.
  - q: Can I decrypt the text without this website?
    a: >-
      Yes. The format is documented on this page: a version byte, the round
      count, the salt and the IV, then the AES-GCM ciphertext and tag, all
      base64url-encoded after `pk1.`. Any language with PBKDF2 and AES-GCM can
      read it, and the Node.js function in the article does it using only the
      built-in `crypto` module.
  - q: Why does encrypting the same text twice give two different results?
    a: >-
      Each run draws a new 16-byte salt and a new 12-byte IV from
      `crypto.getRandomValues()`, so both the key and the cipher stream
      change. That is deliberate: if equal messages produced equal output, an
      observer could tell when you sent the same thing twice. Both lines
      decrypt to the same text with the same passphrase.
  - q: Is this as safe as sending the message on Signal or WhatsApp?
    a: >-
      No, and it isn't meant to replace them. A messenger exchanges keys for
      you, lets you verify you're talking to the right person, and rotates keys
      so that one compromise doesn't expose old messages. This tool rests on a
      single passphrase that you share yourself, and whoever learns it can open
      every message made with it. Use it for the occasional secret that has to
      travel through an ordinary channel.
  - q: Why 600,000 rounds of PBKDF2 and not Argon2?
    a: >-
      600,000 is the OWASP recommendation for PBKDF2 with HMAC-SHA-256.
      Argon2 and scrypt resist GPU attacks better because they also demand
      memory, but browsers don't offer them through WebCrypto, and a JavaScript
      port would slow you down without slowing an attacker who runs native
      code. At this count PBKDF2 costs you a fraction of a second and costs an
      attacker 600,000 HMAC operations for every single guess.
  - q: What does "Couldn't decrypt" mean?
    a: >-
      The AES-GCM authentication tag didn't match. That happens when the
      passphrase is wrong (one letter off, or a capital where there wasn't
      one) and also when the encrypted text was altered or cut short, because
      the tag covers every byte of the header and ciphertext. The two cases
      look identical by design. Check the passphrase first, then check that the
      whole line was copied, including `pk1.`.
  - q: Can my passphrase include accents, emoji or spaces?
    a: >-
      Yes. The passphrase is normalised to Unicode NFC before it is encoded,
      so an "é" typed as one character on one device and as "e" plus a
      combining accent on another still produces the same key. Spaces count as
      part of the passphrase, including any at the start or end, and the
      strength note points out leading or trailing ones so they don't catch
      you out later.
---

## How to use

1. Leave the mode on **Encrypt** and type or paste the message into the top box.
2. Enter a passphrase, then type it again under **Confirm passphrase**. The badge rates it as you type; if it says Weak or Fair, lengthen it, or take a fresh one from the [passphrase generator](/tools/passphrase-generator/).
3. Press **Encrypt**, or Enter in either passphrase box. Deriving the key takes a noticeable moment on purpose.
4. Copy or download the single line that appears. It starts with `pk1.` and contains only letters, digits, hyphens and underscores, so it survives email, chat apps, notes and even being written down.
5. To read it later, paste the line into the top box. The tool recognises the `pk1.` prefix and flips to **Decrypt**; enter the passphrase and press **Decrypt**.

Send the passphrase by a different route from the encrypted line, such as a phone call or in person. Anyone who holds both can read the message.

## How it works

Three WebCrypto operations, all built into your browser, do the work.

**Stretching the passphrase.** A passphrase is too short and too guessable to serve as a key directly, so the tool feeds it through PBKDF2 with HMAC-SHA-256 for 600,000 rounds, mixed with a 16-byte random salt that is new every time. The result is a 256-bit AES key. Each guess an attacker makes has to repeat all 600,000 rounds, and because every message has its own salt, no precomputed table works against more than one of them.

**Encrypting.** That key encrypts your text, as UTF-8 bytes, with AES-256 in GCM mode under a random 12-byte IV. GCM appends a 16-byte authentication tag calculated over the ciphertext and the header in front of it. When you decrypt, a wrong key or a single changed byte makes the tag check fail, and the browser returns an error rather than garbage. That is why the tool can report that decryption failed but never why.

**Packaging.** Everything needed to decrypt, apart from the passphrase, travels inside the line:

| Bytes | Field | Contents |
|---|---|---|
| 1 | Version | `01` |
| 4 | PBKDF2 rounds, big-endian | `00 09 27 C0`, which is 600,000 |
| 16 | Salt | random |
| 12 | IV | random |
| n | Ciphertext | as many bytes as your UTF-8 text |
| 16 | GCM tag | computed |

Those bytes are base64url-encoded and given the `pk1.` prefix. The first five bytes never vary, so every line this page writes begins with `pk1.AQAJJ8`. A worked size: the 31-character message `Meet at the north gate at 07:40` becomes 33 + 31 + 16 = 80 bytes, which encode to 107 characters, or 111 with the prefix. The round count lives in the header, so a later version can raise it without breaking older lines; decryption runs whatever count the header states, up to 10 million.

### Decrypting without this page

You are never locked in. This Node.js function, which needs no packages, reads any `pk1.` line, and we checked it against output from this page:

```js
const { pbkdf2Sync, createDecipheriv } = require('node:crypto');

function decryptPk1(line, passphrase) {
  const raw = Buffer.from(line.replace(/\s+/g, '').slice(4), 'base64url');
  const header = raw.subarray(0, 33);
  const rounds = header.readUInt32BE(1);
  const key = pbkdf2Sync(passphrase.normalize('NFC'), header.subarray(5, 21), rounds, 32, 'sha256');
  const decipher = createDecipheriv('aes-256-gcm', key, header.subarray(21, 33));
  decipher.setAAD(header);
  decipher.setAuthTag(raw.subarray(raw.length - 16));
  return Buffer.concat([decipher.update(raw.subarray(33, raw.length - 16)), decipher.final()]).toString('utf8');
}
```

## Use cases & limitations

It suits a door code or Wi-Fi key that has to sit in a shared document, recovery codes kept in a notes app you don't fully trust, or a message left somewhere public (a support ticket, a gist, a printout) that only one person should open. It also makes authenticated encryption easy to see in action: change any one character of the output and decryption refuses.

The limits, stated plainly:

- **The passphrase is everything.** We never see it and nothing is saved, so a forgotten passphrase means lost text. There is no reset link, no recovery key and no backdoor.
- **Guessing is the attack.** Anyone holding the line can try passphrases offline as fast as their hardware allows. Working from published hashcat SHA-256 benchmarks, we estimate one current high-end GPU manages 15,000 to 20,000 guesses a second at 600,000 rounds. Against a hundred of those, a random five-word passphrase (about 64.6 bits) lasts around 225,000 years on average; eight random lowercase letters last about 14 hours. The strength badge starts from zxcvbn's estimate, but for a phrase made only of words it assumes the attacker knows the 7,776-word list and counts just those combinations, because zxcvbn on its own would overrate it. Test a candidate with the [password strength checker](/tools/password-strength-checker/) if you want a second opinion.
- **It is not a messenger.** Signal and WhatsApp negotiate keys for you, let you check who is on the other end and keep giving messages fresh keys, so one leak doesn't open the whole history. Here you share a passphrase by hand, and every line made with it falls together if it leaks. For ongoing conversations, use an end-to-end encrypted messenger.
- **Length shows.** GCM adds no padding, so the output reveals the message's length to the byte. The decrypt view even displays it under **Message inside**.

If what you actually need is a raw random key for your own code, the [encryption key generator](/tools/key-generator/) makes 256-bit keys, and the guide on why [Base64 is not encryption](/guides/base64-is-not-encryption/) sets out the difference between scrambling text and protecting it.

## Privacy note

Encryption and decryption happen in this tab through `crypto.subtle`. Your text, the passphrase and the output are never transmitted or stored, and closing the tab discards them. The only downloads involved are the page itself and, the first time you type a passphrase, the zxcvbn dictionaries (around 800 KB) used for the strength rating. They come from this site, and no request ever carries the passphrase.
