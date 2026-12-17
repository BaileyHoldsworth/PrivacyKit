---
title: How a Password Leak Check Works Without Seeing Your Password
description: The k-anonymity range protocol behind Have I Been Pwned, walked through with a real SHA-1 hash, showing why five hex characters keep your password private.
tools:
  - password-leak-checker
  - hash-generator
relatedGuides:
  - how-password-managers-work
  - password-entropy
updated: 2026-12-17
---

A k-anonymity leak check hashes your password with SHA-1 on your own device, sends only the first five hex characters of that hash to Have I Been Pwned, and receives every leaked-hash suffix that shares that prefix. Your device looks for a match locally, so the server never sees your password or its full hash, only a prefix shared by around two thousand other leaked hashes.

Typing your real password into a website to ask "has this leaked?" sounds like exactly the thing security people tell you never to do. Yet a well-built breach checker does precisely that, and it is safe. The password, and even its full fingerprint, never actually reach the server being queried. The trick is a protocol called *k-anonymity*, and once you see the mechanism it is obvious why it works. This guide walks through it byte by byte.

## The problem with the naive approach

Have I Been Pwned (HIBP) maintains a corpus of roughly two billion passwords pulled from real breaches. The obvious way to check yours against that list is to send it and let the server look it up. That is a terrible idea: you would be handing your live password to a third party in plaintext, trusting their logs, their TLS termination, and everyone with access to either.

The next idea most developers reach for is: hash the password first, send the hash. Better, but still broken. A hash of a specific password is a stable identifier. The server can log it, and because breach lists are essentially giant precomputed hash-to-password tables, a logged hash of a common password is trivially reversed. Sending the full hash tells the server exactly which password you asked about.

What you actually want is a way to ask the question while giving the server too little information to know *what* you asked. That is the k-anonymity model: your query is deliberately ambiguous between k different possible inputs, so the server cannot single yours out.

## The range protocol, step by step

HIBP's [Pwned Passwords range API](https://haveibeenpwned.com/API/v3#PwnedPasswords) implements this with SHA-1 hashes and a five-character prefix. The flow is:

1. Your browser computes the SHA-1 hash of the password locally.
2. It splits the 40-character hex hash into a **5-character prefix** and a **35-character suffix**.
3. It sends only the prefix to the API endpoint `range/<prefix>`.
4. The server responds with every leaked-hash suffix that shares that prefix: typically around two thousand lines, each with a breach count.
5. Your browser scans that list for your suffix. A match means the password is in the corpus; no match means it is not.

The comparison happens on your machine. The server sees a five-character prefix and nothing else. It never gets the suffix, the password, or which of the returned candidates (if any) was yours.

## A worked example

Take the password `sunshine-42`. Its SHA-1 digest is:

```
SHA1("sunshine-42") = 8F448BBDCF884F65A2687AED04C3A06BA2D9005B
```

Split at character five:

| Part      | Value                                  | Sent to server? |
|-----------|----------------------------------------|-----------------|
| Prefix    | `8F448`                                | Yes             |
| Suffix    | `BBDCF884F65A2687AED04C3A06BA2D9005B`  | No              |

Your browser requests:

```
GET https://api.pwnedpasswords.com/range/8F448
```

The server streams back a block of suffix:count pairs, all beginning (implicitly) with `8F448`. This excerpt is from the live response in December 2026:

```
... (about 1,490 earlier lines) ...
BBB559731B125E7AE651245ABD86DCEA697:12
BBBBACF881C9ADB1113537B9C1EBE94C3CC:8
BBDCF884F65A2687AED04C3A06BA2D9005B:1
BBF3B84AA92D97D1B2B30F1FCCC113DB20B:10
... (about 550 more lines) ...
```

Your client walks the list looking for `BBDCF884F65A2687AED04C3A06BA2D9005B`. It is there, with a count of 1, so `sunshine-42` has turned up in the breach data, and the checker flags it. Change one character to `sunshine-43` and the entire SHA-1 changes (avalanche effect), landing in a completely different prefix bucket with, most likely, no match at all.

## Why five characters is the right size

A SHA-1 hash is 160 bits, written as 40 hexadecimal characters. Each hex character encodes 4 bits, so a 5-character prefix pins down 20 bits, or one bucket out of 2²⁰:

```
16^5 = 1,048,576 possible prefixes
```

Spread a corpus of roughly two billion leaked hashes across those ~1.05 million buckets and each bucket holds, on average:

```
2,000,000,000 / 1,048,576 ≈ 1,907 candidate hashes
```

The live API agrees: six prefixes we sampled in December 2026 returned between 1,879 and 2,509 suffixes each. That is the *k* in k-anonymity: your query is indistinguishable from a query for any of the ~2,000 other passwords whose hashes land in the same bucket. The server genuinely cannot tell which one you hold. That number is a deliberate balance:

| Prefix length | Buckets | Avg. candidates | Trade-off |
|---------------|---------|-----------------|-----------|
| 4 chars       | 65,536  | ~30,500         | More private, huge responses |
| **5 chars**   | **1,048,576** | **~1,900**  | The sweet spot HIBP uses |
| 6 chars       | 16.7M   | ~120            | Small responses, weak anonymity |

Five characters keeps the anonymity set in the thousands while keeping each response small enough to fetch in a single request (about 40 KB compressed after the corpus grew in late 2025).

## What the server can and cannot infer

It helps to be precise about the residual information leak, because "anonymous" is not "invisible":

- **Can infer:** that someone queried bucket `8F448`, the requester's IP address, and rough timing.
- **Cannot infer:** your password, your full hash, your suffix, or which of the ~1,900 candidates you were checking, including whether your hash was even in the returned list.

HIBP hardens this further with **[response padding](https://www.troyhunt.com/enhancing-pwned-passwords-privacy-with-padding/)**: when a client sends the `Add-Padding: true` header, the API mixes random dummy suffixes into every response so payload size stops tracking the bucket. Without padding, an eavesdropper watching encrypted traffic could sometimes guess the bucket from the response length; padding flattens that signal. The dummy entries carry a count of 0, so your client discards them.

## Practical advice

A few things follow directly from how this works:

- **Verify it yourself.** Open your browser's network tab while running the [password leak checker](/tools/password-leak-checker/). Alongside the page's own files and ads, the check adds a single request, carrying five hex characters and nothing more. Honest tools survive that inspection.
- **Not found is not the same as safe.** The corpus only contains passwords that have *already* leaked. A freshly invented weak password, such as a street name plus a birth year, can be absent from every breach list and still fall in seconds to a targeted guess. Breach absence is necessary, not sufficient; length and randomness are what make a password hard to crack. See [how password entropy actually works](/guides/password-entropy/) for the maths behind that.
- **Found means burned.** If your password appears even once, retire it everywhere you reused it. The same lists that power this check power the credential-stuffing tools attackers run.
- **You can reproduce the hash.** Paste any string into the [hash generator](/tools/hash-generator/), select SHA-1, and you will get the same 40-character digest the checker computes internally. That is handy for understanding the prefix/suffix split with your own values.

## After the check: retiring burned passwords

The check tells you which passwords are compromised; the fix is to stop having reusable secrets at all. A password manager generates a unique random string per account, so a leak in one place cannot cascade, and a single breached entry is a five-minute rotation rather than a weekend of damage control. If you are choosing one, [how password managers work](/guides/how-password-managers-work/) covers the trade-offs. Run your current passwords through the leak checker first; the ones that come back with a count next to them are the ones to change today.

## Sources

- [Have I Been Pwned API v3: Pwned Passwords](https://haveibeenpwned.com/API/v3#PwnedPasswords): the `range` endpoint, the five-character prefix and 35-character suffix, and the `Add-Padding` header whose dummy rows carry a count of 0.
- [Junade Ali, "Validating Leaked Passwords with k-Anonymity"](https://blog.cloudflare.com/validating-leaked-passwords-with-k-anonymity/) (Cloudflare, 2018): the design of the prefix-and-bucket protocol, written by one of its designers.
- [Troy Hunt, "Enhancing Pwned Passwords Privacy with Padding"](https://www.troyhunt.com/enhancing-pwned-passwords-privacy-with-padding/): why response size could reveal the prefix to an observer of encrypted traffic, and how padding hides it.
- [Troy Hunt, "2 Billion Email Addresses Were Exposed, and We Indexed Them All in Have I Been Pwned"](https://www.troyhunt.com/2-billion-email-addresses-were-exposed-and-we-indexed-them-all-in-have-i-been-pwned/) (November 2025): 625 million previously unseen passwords added, growing each hash range by about 50%.
