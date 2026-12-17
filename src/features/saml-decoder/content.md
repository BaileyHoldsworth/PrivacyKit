---
name: SAML Decoder
title: 'SAML Decoder: Decode SAMLResponse & SAMLRequest | PrivacyKit'
description: SAML decoder for SAMLResponse and SAMLRequest values. Inflates and decodes them to readable XML with issuer, NameID, audience, expiry and signature details, locally.
category: developer
keywords:
  - saml decoder
  - saml response decoder
  - decode samlresponse
  - samlrequest decode
  - saml assertion viewer
  - saml base64 decode
  - saml inflate
  - saml redirect binding decoder
  - saml debugger
  - saml tracer
icon: id-badge-2
related:
  - jwt-decoder
  - base64-encoder-decoder
  - url-encoder-decoder
  - hash-generator
  - unix-timestamp-converter
  - string-escape
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: 'How do I decode a SAML response?'
    a: >-
      To decode a SAML response, Base64-decode the `SAMLResponse` form field
      and read the XML that comes out. Responses travel by the HTTP-POST
      binding, so there is no compression step. Paste the value here, or the
      whole form body, and the tool detects which encoding was used, shows
      the indented XML, and pulls out the issuer, user, audience and expiry
      times so you do not have to read the XML by hand.
  - q: 'How do I capture a SAMLResponse from my browser?'
    a: >-
      Open the developer tools (F12), go to the Network tab and tick
      **Preserve log**, then sign in. Find the POST request to the service
      provider's assertion consumer URL, often ending in `/acs` or `/saml`,
      and copy the `SAMLResponse` value from its Payload or Request tab. A
      SAMLRequest is easier still: it is in the address of the redirect to
      the identity provider, and you can paste the whole URL here.
  - q: 'Why does a SAMLRequest not decode with a plain Base64 decoder?'
    a: >-
      A SAMLRequest sent by the HTTP-Redirect binding is compressed with raw
      DEFLATE before it is Base64-encoded and URL-encoded, so Base64 alone
      gives binary data instead of XML. The full chain is URL-decode, then
      Base64-decode, then inflate. This tool does all three and reports
      which steps the value needed. A zlib header in front of the DEFLATE
      data is accepted too, with a note, since some libraries add one even
      though the specification says not to.
  - q: 'What does NotOnOrAfter mean in a SAML assertion?'
    a: >-
      NotOnOrAfter is the instant from which a service provider must reject
      the assertion; NotBefore is the instant before which it must not be
      used. Identity providers usually allow about 5 minutes between the two.
      Service providers add a clock skew allowance, often 1 to 3 minutes, so
      a login that fails with an expiry error usually points to a server
      clock that has drifted. The tool marks each window as valid, expired
      or not yet valid relative to your device clock.
  - q: 'Is it safe to paste a SAML response into an online decoder?'
    a: >-
      A SAML response is a bearer credential until it expires and it carries
      personal data, so only paste it into a decoder that works offline.
      This page decodes everything in the browser tab with JavaScript; the
      value is never uploaded, logged or stored. For extra caution, wait the
      few minutes until NotOnOrAfter passes, at which point a correctly
      configured service provider will refuse the response anyway.
  - q: 'Does this tool verify the SAML signature?'
    a: >-
      The SAML signature is reported but not verified. Verification needs
      the identity provider's trusted certificate from its metadata and
      exact exclusive XML canonicalisation, and a decoder that said "valid"
      without them would give false confidence. Instead the tool shows which
      element is signed, the algorithms, whether the reference points at the
      signed element, and the embedded certificate's subject, expiry and
      SHA-256 fingerprint to compare against your metadata.
  - q: 'Why is there no user information in my decoded SAML response?'
    a: >-
      Missing user details usually mean the assertion is encrypted: the
      response contains an `EncryptedAssertion` element instead of an
      `Assertion`. It is encrypted with the service provider's public key,
      so only the service provider's private key can open it, and this tool
      flags it rather than guessing. The surrounding Response still shows
      the issuer, destination and status, which is often enough to debug a
      failed login.
---

This SAML decoder turns the opaque `SAMLRequest` or `SAMLResponse` value from a single sign-on flow back into readable XML, with the facts you actually debug by (who issued it, for which user, for which audience, and when it expires) pulled out into a summary.

## How to use

1. Paste a value into the box. A bare Base64 value, a full redirect URL with `?SAMLRequest=`, or a `SAMLResponse=…&RelayState=…` form body all work; percent-encoding is undone automatically.
2. Read the four counts at the top: message type, which binding encoded it, its size, and what is signed.
3. Check the **Summary**. Times show both the raw value and how long ago or how far ahead they are, and the validity window gets a badge that updates while the page is open.
4. Review **Attributes** for what the identity provider sent about the user, and **Signatures** for the algorithm and certificate fingerprint.
5. Copy or download the indented XML. **Sample response** and **Sample request** load fictional messages if you want to see the output first.

## How it works

SAML 2.0 defines how a message travels in its [bindings specification](https://docs.oasis-open.org/security/saml/v2.0/saml-bindings-2.0-os.pdf), and the two bindings used in browser logins encode it differently. The decoder undoes whichever applies: it URL-decodes when it sees `%` escapes, Base64-decodes, and then checks the first byte. A `<` means plain XML from the POST binding; anything else is inflated as raw DEFLATE from the Redirect binding. The XML goes through the browser's `DOMParser`, and every field in the summary is read by element name, whatever namespace prefixes the identity provider chose.

A worked example, using the sample request preloaded above: the AuthnRequest XML is 548 bytes. DEFLATE squeezes it to 305 bytes, Base64 turns those into 408 characters beginning `fZLLTsMwEEV/JfI`, and URL-encoding turns each `/`, `+` and `=` into a three-character escape, giving a 428-character `SAMLRequest` parameter. Reversing the chain gives back the 548 bytes exactly.

| Binding | Typical message | Encoding | Where the signature goes |
|---|---|---|---|
| HTTP-Redirect | AuthnRequest, LogoutRequest | DEFLATE, then Base64, then URL-encoding in the query string | `SigAlg` and `Signature` query parameters |
| HTTP-POST | Response, LogoutResponse | Base64 in a hidden form field | `<ds:Signature>` inside the XML |

## Use cases & limitations

The tool earns its keep when a single sign-on integration fails: checking that the audience matches the service provider's entity ID exactly, that the NameID format is the one the application expects, that the ACS URL in the request matches the one registered with the identity provider, or that an attribute such as `groups` actually arrives. For OAuth and OpenID Connect tokens, the [JWT decoder](/tools/jwt-decoder/) does the same job.

Limits: signatures are reported but not verified, encrypted assertions cannot be opened without the service provider's private key, and SAML 1.1 or WS-Federation messages decode to XML but get only a partial summary. Artifact binding messages carry a reference rather than the message itself, so there is nothing to decode.

## Privacy note

A SAML response names a person and often includes their email address, display name and group memberships. Everything here, from inflating to XML parsing to hashing the certificate, runs inside this browser tab. Nothing is sent to PrivacyKit or anyone else, and nothing is stored once you close the page.
