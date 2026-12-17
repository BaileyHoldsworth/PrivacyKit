---
name: RSA Key Generator
title: "RSA Key Generator: 2048 to 4096-bit PEM, SSH & JWK | PrivacyKit"
description: RSA key generator that makes 2048, 3072 or 4096-bit key pairs with your browser's Web Crypto API. Get PKCS#8 and SPKI PEM, an ssh-rsa line and a JWK.
category: crypto
keywords:
  - rsa key generator
  - generate rsa key pair
  - rsa public private key generator
  - rsa 4096 key generator
  - rsa 2048 key
  - pem key generator
  - ssh-rsa key generator
  - jwk generator
  - pkcs8 private key
  - rs256 key pair
icon: key
related:
  - key-generator
  - jwt-decoder
  - hmac-generator
  - hash-generator
  - text-encryption
  - bcrypt-generator
  - certificate-decoder
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: "Is it safe to use an online RSA key generator?"
    a: >-
      Generating an RSA private key on this page is safe because the key is
      never online: `crypto.subtle.generateKey` builds it inside your browser, and no request carries it anywhere, which
      you can confirm in the network tab. The general advice still stands for
      high-value keys, such as a certificate authority or a production TLS
      key: generate those on the machine or hardware module that will use
      them, so the private half never passes through a clipboard.
  - q: "Should I use a 2048 or 4096-bit RSA key?"
    a: >-
      A 2048-bit RSA key is the minimum worth using and gives about 112 bits
      of security, which
      [NIST SP 800-57](https://csrc.nist.gov/pubs/sp/800/57/pt1/r5/final)
      accepts until 2030. 3072 bits gives 128
      bits of security and has been the `ssh-keygen` default since OpenSSH
      8.0, so it is this tool's default too. 4096 bits buys extra margin at
      the cost of slower signing (about 6 times slower than 2048) and
      a generation step that can take seconds.
  - q: "What is the difference between BEGIN RSA PRIVATE KEY and BEGIN PRIVATE KEY?"
    a: >-
      `BEGIN RSA PRIVATE KEY` is PKCS#1, a structure that can only hold RSA.
      `BEGIN PRIVATE KEY` is PKCS#8, which wraps that same PKCS#1 structure
      with an algorithm identifier so one format covers RSA, EC and Ed25519.
      The key inside is identical. Pick whichever your software asks for with
      the **PEM format** menu, or convert later with
      `openssl pkey -in key.pem -traditional`.
  - q: "Can I use this RSA key for SSH logins?"
    a: >-
      Yes, an RSA key from this page works for SSH logins. Paste the `ssh-rsa` line into `~/.ssh/authorized_keys` on the
      server, save the private PEM as `~/.ssh/id_rsa` and run `chmod 600` on
      it. OpenSSH reads PKCS#8 and PKCS#1 PEM files directly. Modern OpenSSH
      signs with SHA-256 or SHA-512 (`rsa-sha2-256`/`rsa-sha2-512`), so the
      2021 retirement of SHA-1 `ssh-rsa` signatures does not affect these keys.
  - q: "Which settings do I need for a JWT RS256 or PS256 key?"
    a: >-
      A JWT RS256 key needs RSASSA-PKCS1-v1_5 with SHA-256, and a PS256 key
      needs RSA-PSS with SHA-256. The JWK then carries the matching `alg`, `use: "sig"` and a
      `kid` set to its [RFC 7638](https://www.rfc-editor.org/rfc/rfc7638)
      thumbprint. Publish the public JWK inside a
      `{"keys": [...]}` set, keep the private PEM or JWK on the server that
      signs tokens, and check the result with a JWT decoder.
  - q: "Why does a 4096-bit RSA key take so much longer to generate?"
    a: >-
      A 4096-bit RSA key takes longer because the browser has to find two
      random 2048-bit primes, and both the number
      of candidates it tests and the cost of each primality test grow with
      size. Doubling the key length multiplies the average work by more than ten, and the
      time varies run to run because the search is random: one 4096-bit pair
      may take half a second and the next four seconds.
  - q: "Can someone work out my private key from the public key?"
    a: >-
      No one can work out an RSA private key from its public key in practice,
      because recovering it means factoring the modulus n back into its two
      primes. The largest RSA modulus ever factored publicly is
      RSA-250, which is 829 bits, and that took about 2,700 core-years of
      computing in 2020. A 2048-bit modulus is far beyond that, so the public
      half can be shared freely.
---

An RSA key generator has one job: produce a private key and the public key that matches it, in the file format the next program expects. This one asks your browser's Web Crypto engine for the pair and then writes it out four ways, so the same key works for OpenSSL, SSH and JSON Web Tokens without a conversion step.

## How to use

1. Pick a **Key size**. 3072 bits is the default; 4096 takes longer, and the button counts the seconds while the prime search runs.
2. Choose the **Algorithm** and **Hash** that will use the key. These only label the JWK, so you can change them afterwards without losing the pair.
3. Set **PEM format** to PKCS#8 for modern libraries, or PKCS#1 when older software insists on `BEGIN RSA PRIVATE KEY`.
4. Press **Generate key pair** for a new pair. Copy or download each part: the private key, the public key, the OpenSSH line (edit its comment first if you like) and the JWK.

## How it works

RSA key generation picks two large random primes, multiplies them into a public modulus, and derives a private exponent that undoes the public one. Toy numbers show the arithmetic. Take p = 53 and q = 71. Their product n = 3763 is the modulus, and (p − 1)(q − 1) = 3640. With the public exponent e = 17, the private exponent d is the number that satisfies 17 × d leaving remainder 1 when divided by 3640, which is d = 1713. To encrypt the message 1999, compute 1999¹⁷ mod 3763 = 732. Decrypting raises 732 to the power 1713 mod 3763 and gives back 1999. Anyone may know n and e; only the holder of d, or of p and q, can reverse the operation.

A real key does the same with two primes of 1024 to 2048 bits each, found by testing random odd numbers until two pass, and with e fixed at 65537. The browser does that search on a background thread through `crypto.subtle.generateKey`, then exports the result. The formats differ only in packaging:

| Output | First line or shape | Read by |
|---|---|---|
| PKCS#8 private | `-----BEGIN PRIVATE KEY-----` | OpenSSL 3, Node, Java, Go |
| PKCS#1 private | `-----BEGIN RSA PRIVATE KEY-----` | Older OpenSSL, PHP, some routers |
| SPKI public | `-----BEGIN PUBLIC KEY-----` | Nearly every crypto library |
| OpenSSH public | `ssh-rsa AAAAB3NzaC1yc2E…` | `authorized_keys`, GitHub, GitLab |
| JWK | `{"kty": "RSA", "n": …}` | JOSE and OAuth libraries |

The SSH line is assembled from the JWK's `n` and `e` values. Each OpenSSH public key begins `AAAAB3NzaC1yc2E` because those characters are the Base64 of a 4-byte length followed by the text `ssh-rsa`, and `AAAADAQAB` follows straight after because it encodes e = 65537. The fingerprint above the outputs is the SHA-256 of that binary blob, matching what `ssh-keygen -l` prints.

## Use cases & limitations

The usual reasons to reach for this page are an SSH login key for a new server, a signing key for RS256 or PS256 tokens that you can then inspect with the [JWT decoder](/tools/jwt-decoder/), a key for a test certificate, or an RSA-OAEP pair for wrapping small secrets. OAEP can only encrypt short payloads: 190 bytes with a 2048-bit key and SHA-256, so it normally wraps a random symmetric key from the [encryption key generator](/tools/key-generator/) rather than the data itself.

The limits, stated plainly. The private PEM is not passphrase-protected; encrypt it afterwards with `openssl pkey -in key.pem -aes256 -out key.enc.pem` if it will sit on disk. There is no `BEGIN OPENSSH PRIVATE KEY` output, although OpenSSH accepts the PEM files as they are. The public exponent is always 65537, and certificate signing requests still need OpenSSL. For a brand-new SSH key, Ed25519 is smaller and faster; RSA remains the choice where a system demands it.

## Privacy note

Key generation, every export and the fingerprint hashing all run through the Web Crypto API in this tab. Nothing is stored, logged or sent, so closing the page discards the key for good. Download the private key before you leave if you intend to keep it.
