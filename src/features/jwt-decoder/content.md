---
name: JWT Decoder
title: "JWT Decoder: Inspect JSON Web Tokens Online | PrivacyKit"
description: Decode a JWT in your browser, read exp, nbf and iat as plain dates, and optionally verify the signature with a secret, PEM key or JWK. Nothing is uploaded.
category: encoding
keywords:
  - jwt
  - jwt decode
  - json web token
  - jwt debugger
  - decode token
icon: id
related:
  - base64-encoder-decoder
  - hash-generator
  - hmac-generator
  - unix-timestamp-converter
  - saml-decoder
privacy: local
popular: true
updated: 2026-12-18
jsonLdCategory: DeveloperApplication
faqs:
  - q: Does decoding a JWT verify it?
    a: >-
      No. Decoding a JWT only reads the header and payload, which are
      Base64URL-encoded JSON that anyone can read and anyone can forge.
      Verification means recomputing the signature with the issuer's shared
      secret (HMAC) or checking it against their public key (RSA, ECDSA or
      EdDSA). This page does that only when you add a key in the **Verify**
      box, using the browser's Web Crypto API; until then the badge reads
      **Not checked**, and claims from an unchecked token should not be
      trusted.
  - q: Is it safe to paste a token into this page?
    a: >-
      Decoding runs entirely in your browser: open the network tab and paste
      away, and the token never appears in a request. But a live token is a bearer credential:
      whoever holds it can use it until it expires. The safe habit is to never
      paste production tokens into any website, ours included. Reach for an
      expired token, one from a test environment, or the **Load sample**
      button, which builds a synthetic token locally.
  - q: Why isn't my JWT encrypted if anyone can read it?
    a: >-
      A standard JWT (technically a JWS) is signed, not encrypted; Base64URL
      is an encoding, not a cipher. The signature stops tampering; it does
      nothing to stop reading. Treat everything in the payload as visible to
      whoever holds the token, so issuers should keep secrets out of claims.
      Encrypted tokens do exist (JWE, five dot-separated segments instead of
      three), but those need the decryption key, not a decoder.
  - q: What do the exp, nbf and iat claims mean?
    a: >-
      They are the registered time claims from RFC 7519, stored as NumericDate
      values (seconds since the Unix epoch). `exp` is when the token stops
      being acceptable, `nbf` means "not valid before", and `iat` records when
      it was issued. The decoder converts each into a readable local date and
      keeps a live badge on expiry, so a token that lapses while you look at it
      flips to **Expired** in real time. To convert an epoch value by hand, the
      [Unix timestamp converter](/tools/unix-timestamp-converter/) does the
      same arithmetic.
  - q: Why won't my token decode?
    a: >-
      The inline error names which segment failed. The common causes: the
      token was truncated during copy-paste (the Base64URL length no longer
      adds up), a `Bearer ` prefix or surrounding quotes came along (this tool
      strips both automatically), line breaks were inserted by an email or
      chat client (also stripped), or the input has five segments, which
      makes it a JWE that cannot be read without its decryption key.
  - q: What does "alg":"none" in the header mean?
    a: >-
      It marks an unsecured JWT: no signature at all, just an empty third
      segment. Several older libraries accepted attacker-supplied `alg: none`
      tokens as if they were validly signed, one of the classic JWT
      vulnerabilities, so servers must reject it unless unsecured tokens are
      explicitly expected. The decoder flags an empty signature so it doesn't
      slip past you.
  - q: Why does exp show a date thousands of years away?
    a: >-
      The issuing code almost certainly wrote milliseconds. NumericDate is
      defined in seconds, but JavaScript's `Date.now()` returns milliseconds,
      so tokens minted with it directly carry values a thousand times too
      large. The decoder warns when a time claim looks like milliseconds; the
      fix is dividing by 1,000 wherever the token is issued.
---

## How to use

1. Paste your token into the **Encoded token** box. A full `Authorization: Bearer …` header, or a token wrapped in quotes copied from a log line, works too, because the prefix, the quotes and any line breaks are stripped before decoding.
2. Read the header, payload and signature panes below, which fill in as you type; the decode fires about 150 ms after you stop typing.
3. Glance at the three stat tiles: the detected **Algorithm**, a live **Token status** badge, and the **Signature** size in bytes.
4. Scan the time-claims list, where `exp`, `nbf` and `iat` show up as local dates with relative times such as "Expired 3 days ago".
5. To check the signature, paste the shared secret (for HS256, HS384 or HS512) or the issuer's public key as PEM, a certificate, a JWK or a JWKS into **Verify with secret or public key**. The badge changes to valid or invalid.
6. The page opens with a sample token signed with a demo secret, so you can see a valid result straight away; **Load sample** brings it back and **Clear** empties every field.

## How it works

A signed JWT (technically a JWS) is three Base64URL strings joined by dots: `header.payload.signature`. The decoder splits on those dots, insists on exactly three parts, then decodes the first two from Base64URL to UTF-8 bytes and parses each as JSON. Base64URL is ordinary Base64 with two swaps (`+` becomes `-`, `/` becomes `_`) and the `=` padding dropped, so a token survives inside a URL untouched.

Worked example: take the payload segment `eyJpc3MiOiJrZXN0cmVsLWFwaSIsInN1YiI6ImFjY3RfNTU2NyIsImV4cCI6MjM1NzAzNTIwMH0`. Decoding those characters yields the JSON `{"iss":"kestrel-api","sub":"acct_5567","exp":2357035200}`. The `exp` value is a NumericDate, counted in seconds since 1 January 1970 UTC, so the tool multiplies by 1000 and formats it as 9 September 2044 (12:00 UTC). Because that moment is still ahead of now, the status badge reads **Not expired** and counts down live; let the clock pass it and the badge flips to **Expired** with no reload. Verification is a separate step: for HS256 the page recomputes HMAC-SHA256 over `header.payload` with your secret and compares it with the decoded signature bytes, and for RS256, ES256 or EdDSA it hands the same bytes, the signature and your public key to `crypto.subtle.verify`.

## Use cases & limitations

You reach for a decoder when a login returns a token and you want to see what the server actually put inside it (which scopes it granted, which audience it names, when it lapses), or when an API keeps rejecting a request and you suspect the token expired or isn't valid yet. It also settles the argument about whether a millisecond value slipped into a time claim.

The limitation to keep in mind: decoding is not verification. Anyone can read a JWT and anyone can forge one, so a decoded token proves nothing about who minted it until its signature checks out against a key you trust. A valid signature still only proves the issuer signed it; your server must also check `exp`, `aud` and `iss`, and must refuse `alg: none`. Encrypted tokens (JWE, five dot-separated parts) cannot be decoded or verified here. To recompute an HMAC by hand, the [HMAC generator](/tools/hmac-generator/) does that arithmetic; to convert a raw epoch claim on its own, the [Unix timestamp converter](/tools/unix-timestamp-converter/) handles it.

## Privacy note

Every segment is decoded, and every signature checked, on your device using the browser's own Base64, JSON and Web Crypto facilities; neither the token nor any key you paste is sent in a network request, which you can confirm by watching your browser's network tab while you paste. Even so, a valid token is a live credential that lets whoever holds it act as you until it expires, so treat production tokens as secrets and decode expired, test, or **Load sample** tokens instead. The underlying Base64URL step is the same operation the [Base64 encoder/decoder](/tools/base64-encoder-decoder/) exposes on its own.
