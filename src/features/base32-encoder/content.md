---
name: Base32 Decoder and Encoder
title: 'Base32 Decode & Encode Online, Plus Base58 & Base85 | PrivacyKit'
description: Base32 decode or encode text and hex bytes, plus base32hex, Bitcoin Base58 and Base58Check with checksum checks, Ascii85 and Z85. Converted in your browser.
category: encoding
keywords:
  - base32 decode
  - base32 encode
  - base32 decoder
  - base32hex
  - base58 decode
  - base58check decoder
  - ascii85 decode
  - base85 encoder
  - z85
  - totp secret decode
icon: transform
related:
  - base64-encoder-decoder
  - base64-file
  - number-base-converter
  - totp-generator
  - hash-generator
  - url-encoder-decoder
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: 'How do I Base32 decode a TOTP or 2FA secret?'
    a: >-
      To Base32 decode an authenticator secret, paste it here with the scheme
      set to Base32 and the direction to Decode; spaces, lowercase letters and
      missing `=` padding are all accepted. A TOTP secret is random key
      material rather than text, so the 16 to 32 characters usually decode to
      10 or 20 bytes that the tool shows as hex. To turn the same secret into
      live six-digit codes, use the [TOTP generator](/tools/totp-generator/).
  - q: 'What is the difference between Base32 and Base64?'
    a: >-
      Base32 carries 5 bits per character using A to Z and 2 to 7, while
      Base64 carries 6 bits per character using upper and lowercase letters,
      digits, `+` and `/`. That makes Base32 output about 60% larger than the
      input against Base64's 33%, but Base32 is case-insensitive and has no
      punctuation, so it survives being read aloud, typed by hand, used in a
      file name or placed in a DNS label.
  - q: 'Why does my decoded Base32 show as hex instead of text?'
    a: >-
      Decoded bytes appear as hex whenever they are not valid UTF-8, which is
      normal for keys, hashes and random secrets. The tool tries UTF-8 first
      and falls back to space-separated hex rather than printing garbled
      characters. Pick **Hex** under *Show decoded bytes as* to always see the
      raw bytes, or press **Download** to save them as a binary file.
  - q: 'What is Base58 and why does Bitcoin use it?'
    a: >-
      Base58 is a binary-to-text encoding that takes Base64's alphabet and
      removes six characters: `0`, `O`, `I`, `l`, `+` and `/`. Bitcoin adopted
      it so that addresses copied by eye are not misread and so that a
      double-click selects the whole value, since there is no punctuation to
      break the word. Because 58 is not a power of two, the input is treated
      as one large number, which is why this page caps Base58 at 1,024 bytes.
  - q: 'How does the Base58Check checksum catch typos?'
    a: >-
      Base58Check appends the first 4 bytes of SHA-256 applied twice to the
      payload, then encodes payload and checksum together. A decoder repeats
      the hash and compares, so a mistyped character is caught with
      probability 1 − 1/2³², missing only about one random error in 4.3
      billion. The tool shows **Valid** or **Mismatch**, both checksums in
      hex, and what the first (version) byte usually means, such as `0x00`
      for a legacy Bitcoin address.
  - q: 'What is the difference between Ascii85 and Z85?'
    a: >-
      Ascii85 and Z85 both pack 4 bytes into 5 characters, a 25% overhead,
      but they use different 85-character alphabets. Ascii85, used in PDF and
      PostScript, takes the consecutive ASCII range `!` to `u`, which
      includes quotes and a backslash, and writes `z` for four zero bytes.
      Z85 picks characters that are safe inside source-code strings and XML,
      and it only accepts input whose length is a multiple of 4 bytes.
  - q: 'Is Base32 a form of encryption?'
    a: >-
      Base32 is an encoding, not encryption: the alphabet is public and
      anyone can reverse it without a key. The same applies to Base58 and
      Base85. These schemes exist to carry bytes through channels that only
      accept certain characters, so a Base32-encoded secret is exactly as
      sensitive as the secret itself.
---

Paste a value to Base32 decode it, or flip the direction to encode, and the same box also speaks base32hex, Bitcoin's Base58 and Base58Check, Adobe's Ascii85 and ZeroMQ's Z85.

## How to use

1. Choose the **Scheme**. The line under the controls shows that scheme's alphabet, so you can check whether a value fits before you paste it.
2. Set **Direction**. When decoding, *Show decoded bytes as* picks UTF-8 text or hex; when encoding, the same menu decides whether your input is read as text or as hex bytes (spaces, colons and `0x` prefixes are ignored).
3. Type or paste into the input. Conversion runs as you type, and a mistake is reported with the offending character and its position.
4. For Base32 encoding, untick the padding box if the consumer expects no `=` signs; for Ascii85, choose whether to wrap the output in `<~` and `~>`.
5. Copy the result, or press **Download** to save it. A decode downloads the raw bytes as `decoded.bin`. **Swap** feeds the output back in with the direction reversed, a quick round-trip check.

## How it works

Base32 slices the input bits into 5-bit groups and maps each group (0 to 31) to one symbol of a 32-character alphabet, as defined in [RFC 4648](https://www.rfc-editor.org/rfc/rfc4648). Take the three bytes of the word `Kea`: `0x4B 0x65 0x61`, or `01001011 01100101 01100001` in binary. Cut into fives, that is `01001 01101 10010 10110 0001`, and the last group is topped up with a zero bit to `00010`. The values 9, 13, 18, 22 and 2 pick `J`, `N`, `S`, `W` and `C`. Output comes in blocks of 8 characters, so three `=` signs fill the block: `JNSWC===`. The base32hex variant runs the same arithmetic over `0` to `9` then `A` to `V`, giving `9DIM2===`; its advantage is that encoded strings sort in the same order as the bytes they hold.

Base58 cannot slice bits, because 58 is not a power of two. Instead it reads the whole input as one big-endian number and divides by 58 repeatedly. `Kea` is the number 4,941,153, whose base-58 digits are 25, 18, 48 and 17, written `SKqJ`. Leading zero bytes would otherwise vanish in that arithmetic, so each one is written as a `1`.

Ascii85 and Z85 take 4 bytes at a time as a 32-bit number and write it as 5 base-85 digits. Ascii85 adds 33 to each digit to land on a printable character; Z85, specified in [ZeroMQ RFC 32](https://rfc.zeromq.org/spec/32/), looks each digit up in its own table instead.

| Scheme | Symbols | Output size | Padding | Found in |
|---|---|---|---|---|
| Hex (Base16) | 16 | +100% | none | Hashes, debugging dumps |
| Base32 | 32 | +60% | `=` to 8 characters | TOTP secrets, Tor onion addresses |
| base32hex | 32 | +60% | `=` to 8 characters | DNSSEC NSEC3 records |
| Base58 | 58 | about +37% | none | Bitcoin and Solana addresses, IPFS CIDv0 |
| Base64 | 64 | +33% | `=` to 4 characters | Email, data URIs, JWTs |
| Ascii85 | 85 | +25% | none | PDF and PostScript streams |
| Z85 | 85 | +25% | input must be whole 4-byte blocks | ZeroMQ CURVE keys |

## Use cases & limitations

Typical jobs: reading the bytes behind an authenticator QR code's secret, checking a Bitcoin address for a typo before sending funds to it, pulling an Ascii85 stream out of a PDF to inspect, or producing a Z85 key for a ZeroMQ config. For Base64 itself, the [Base64 encoder / decoder](/tools/base64-encoder-decoder/) adds URL-safe output and MIME line wrapping.

Limits worth knowing. Input is capped at 1 MB, and Base58 at 1,024 bytes, because its repeated division slows down with the square of the length. Crockford's Base32 (used by ULIDs), the btoa `y` shortcut for four spaces, Bech32 SegWit addresses and the RFC 1924 Base85 alphabet are not covered. Base58Check decoding reports the version byte but does not check that the payload length suits that version.

## Privacy note

Decoding and encoding, including the SHA-256 hashing for Base58Check, run in this tab through JavaScript and the browser's Web Crypto API. Secrets you paste are never sent to a server, which matters because an encoded TOTP seed or private key is the key itself.
