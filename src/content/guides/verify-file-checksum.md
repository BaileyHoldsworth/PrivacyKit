---
title: How to Verify a File Checksum
description: Verify a SHA-256 checksum on macOS, Linux and Windows, compare it without eyeballing, and see what a match proves, what it doesn't, and why MD5 and SHA-1 fall short.
tools:
  - hash-generator
relatedGuides:
  - hibp-k-anonymity
  - how-password-hashing-works
  - electronic-vs-digital-signatures
updated: 2026-12-17
---

Compute the SHA-256 of the file you downloaded and compare it with the value the publisher lists: `shasum -a 256 file` on macOS, `sha256sum file` on Linux, or `Get-FileHash file` in Windows PowerShell. If every character matches, the bytes on your disk are exactly the bytes the checksum was made from. A match does not tell you who made them, so the checksum has to come from somewhere you trust, ideally a file signed by the publisher.

## What a match proves, and what it doesn't

SHA-256 turns any input into a 256-bit fingerprint, printed as 64 hex characters. Change one bit anywhere in a 4 GB disk image and about half of those 256 output bits flip, so a truncated download, a flipped bit on a failing drive or a mirror serving a different build all produce a completely different value. No one knows how to construct a second file with a given SHA-256, so a match is strong evidence of integrity.

What it cannot show is authenticity. In February 2016 attackers broke into the Linux Mint website and pointed its download link at an ISO with a backdoor added. Anyone able to change a download link can usually change a checksum printed on the same page, and a file and checksum supplied by the same attacker will match perfectly. A checksum protects you against corruption and against a tampered mirror only when the checksum itself arrives by a route the attacker does not control.

That is the gap a signature closes. Many projects publish a checksum list plus a signature over it, made with a key you can check against a fingerprint published somewhere else. Verifying the signature proves the list came from the key holder; verifying the checksum then proves your file matches the list.

## The commands on each system

All of these print the same 64 characters for the same file, because a hash function is deterministic. Only the formatting differs.

| System | Command | Notes |
|---|---|---|
| macOS | `shasum -a 256 FILE` | Built in; recent releases also include `sha256sum` |
| Linux | `sha256sum FILE` | GNU coreutils; `shasum -a 256` usually works too |
| Windows PowerShell | `Get-FileHash FILE` | SHA-256 is the default; prints uppercase hex |
| Windows Command Prompt | `certutil -hashfile FILE SHA256` | Leave off `SHA256` and you get SHA-1 instead |
| Anywhere with OpenSSL | `openssl dgst -sha256 FILE` | Useful in containers and CI images |

A worked example with a real download: Node.js publishes a `SHASUMS256.txt` file for every release. For v24.21.0 it contains this line for the 581,396-byte C headers archive:

```
7497abc2fac1d332fae580046b6b39d0de283dfaf267207a32b59753739c1517  node-v24.21.0-headers.tar.xz
```

On macOS, after downloading the archive:

```
$ shasum -a 256 node-v24.21.0-headers.tar.xz
7497abc2fac1d332fae580046b6b39d0de283dfaf267207a32b59753739c1517  node-v24.21.0-headers.tar.xz
```

`sha256sum` gives an identical line, and OpenSSL 3 or later prints `SHA2-256(node-v24.21.0-headers.tar.xz)= 7497abc2…1517`. On Windows the same file gives the same digest, in each command's own layout:

```
PS> Get-FileHash .\node-v24.21.0-headers.tar.xz | Format-List
Algorithm : SHA256
Hash      : 7497ABC2FAC1D332FAE580046B6B39D0DE283DFAF267207A32B59753739C1517
Path      : C:\Users\you\Downloads\node-v24.21.0-headers.tar.xz

C:\> certutil -hashfile node-v24.21.0-headers.tar.xz SHA256
SHA256 hash of node-v24.21.0-headers.tar.xz:
7497abc2fac1d332fae580046b6b39d0de283dfaf267207a32b59753739c1517
CertUtil: -hashfile command completed successfully.
```

Letter case never matters. `7497ABC2` and `7497abc2` are the same bytes written two ways.

## Let the computer do the comparison

Eyeballing is the weak point. People check the first few and last few characters, and that is far less than it seems. Matching the first four and last four hex digits is 32 bits, or 16⁸ = 4,294,967,296 possibilities. An attacker who appends junk bytes to a malicious file and rehashes until those eight characters line up needs on average about four billion attempts, which a single modern graphics card can run in seconds. All 64 characters have to match, and a program should do the checking.

With a checksum list, both `sha256sum` and macOS `shasum` can check every file you have and skip the ones you don't:

```
$ sha256sum -c --ignore-missing SHASUMS256.txt
node-v24.21.0-headers.tar.xz: OK
$ echo $?
0
```

`shasum -a 256 -c --ignore-missing SHASUMS256.txt` prints the same result. For a single published value, feed it in as a line of its own (two spaces between hash and name):

```
$ echo "7497abc2fac1d332fae580046b6b39d0de283dfaf267207a32b59753739c1517  node-v24.21.0-headers.tar.xz" | sha256sum -c -
node-v24.21.0-headers.tar.xz: OK
```

In PowerShell, compare the property directly. The `-eq` operator ignores case for strings, so a lowercase published value still matches:

```
PS> (Get-FileHash .\node-v24.21.0-headers.tar.xz).Hash -eq '7497abc2fac1d332fae580046b6b39d0de283dfaf267207a32b59753739c1517'
True
```

If you would rather not use a terminal, the [hash generator](/tools/hash-generator/) computes SHA-256 in the browser, streaming the file in chunks so a multi-gigabyte image never leaves your machine. Then paste the published value into the browser's find bar (Ctrl+F, or Cmd+F on a Mac): if all 64 characters highlight in the SHA-256 row, the file matches.

## Checking the signature too

Node.js signs that checksum list. With the releaser's public key imported from the project's `release-keys` repository, GnuPG reports:

```
$ gpg --verify SHASUMS256.txt.sig SHASUMS256.txt
gpg:                using EDDSA key 5BE8A3F6C8A5C01D106C0AD820B1A390B168D356
gpg: Good signature from "…" [unknown]
gpg: WARNING: This key is not certified with a trusted signature!
```

"Good signature" (the signer's name and address are trimmed here) means the list was signed by that key and not changed since. The warning means GnuPG cannot tell on its own whether the key belongs to the person it names, so you compare the fingerprint with the list in the Node.js README, which lives on a different server from the downloads. Do it once and the chain is complete: README to key, key to checksum list, checksum list to file.

## MD5 and SHA-1 are past their use-by date

Some projects still publish only MD5 or SHA-1 sums. Both are broken for anything involving an adversary:

- **MD5.** The first practical collisions were published in 2004. RFC 6151 says plainly that "MD5 is no longer acceptable where collision resistance is required such as digital signatures."
- **SHA-1.** The SHAttered team published two different PDFs in 2017. Each is 422,435 bytes, they differ in 62 bytes, and both have the SHA-1 `38762cf7f55934b34d179ae6a4c80cadccbb7f0a`. Their SHA-256 values are entirely different (`2bb787a7…70d0` and `d4488775…a5ff`). NIST's deadline for phasing SHA-1 out is 31 December 2030.

The nuance: a collision lets someone make two files with the same hash, so it threatens you when an attacker can influence the original before it is hashed. Neither algorithm has a practical attack that matches a file somebody else already published. An MD5 sum still catches a corrupted download; it cannot be relied on against a capable adversary. When a publisher offers SHA-256 or SHA-512, use that.

## Sources

- [FIPS 180-4: Secure Hash Standard](https://csrc.nist.gov/pubs/fips/180-4/upd1/final)
- [GNU coreutils manual: sha2 utilities](https://www.gnu.org/software/coreutils/manual/html_node/sha2-utilities.html)
- [Microsoft Learn: Get-FileHash](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/get-filehash)
- [Microsoft Learn: certutil](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/certutil)
- [Node.js README: verifying binaries](https://github.com/nodejs/node#verifying-binaries)
- [RFC 6151: Updated security considerations for MD5 and HMAC-MD5](https://www.rfc-editor.org/rfc/rfc6151)
- [SHAttered: the first SHA-1 collision](https://shattered.io/)
- [NIST: NIST retires SHA-1 cryptographic algorithm (December 2022)](https://www.nist.gov/news-events/news/2022/12/nist-retires-sha-1-cryptographic-algorithm)
- [Linux Mint blog: Beware of hacked ISOs (February 2016)](https://blog.linuxmint.com/?p=2994)
