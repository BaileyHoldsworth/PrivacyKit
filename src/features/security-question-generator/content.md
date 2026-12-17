---
name: Fake Security Question Answer Generator
title: "Fake Security Question Answers: Random Generator | PrivacyKit"
description: "Generate fake security question answers: random, pronounceable word combinations for each question, ready to save in your password manager. Made in your browser."
category: passwords
keywords:
  - fake security question answers
  - random security question answers
  - security question answer generator
  - fake answers to security questions
  - security question generator
  - mother's maiden name alternative
  - secure security question answers
  - password manager security questions
  - random answers for security questions
icon: lock-question
related:
  - passphrase-generator
  - password-generator
  - random-string-generator
  - password-strength-checker
  - password-leak-checker
  - username-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: SecurityApplication
faqs:
  - q: "Is it okay to give fake answers to security questions?"
    a: >-
      Fake answers to security questions are fine to use, and security
      professionals recommend them. A site that asks for your first pet's name
      only checks that you give the same answer later; nothing requires it to
      be true. Treat the answer as a second password: random, different for
      every site, and stored in your password manager. Identity checks built
      from your actual records, such as a bank asking about a past address,
      are a different matter and need truthful answers.
  - q: "Why are real answers to security questions a weakness?"
    a: >-
      Real answers to security questions are often public or easy to guess.
      Mothers' maiden names sit in birth records and family trees, home towns
      and schools appear on social profiles, and pets star in photos. A 2015
      Google study found that one guess, "pizza", matched 19.7% of English
      speakers' answers to "What is your favourite food?". In 2008 a US vice
      presidential candidate's email account was taken over by answering her
      recovery questions from public facts.
  - q: "How do I remember fake security question answers?"
    a: >-
      Fake security answers don't need remembering, because they belong in
      your password manager. Copy the note this page builds and paste it into
      the notes field of that site's login entry, or into a secure note named
      after the site. When the bank or support line asks, open the entry and
      read the answer out.
  - q: "Can I read a random answer out over the phone?"
    a: >-
      A word-based answer reads aloud easily, which is why this tool uses
      real words rather than strings like `x7#Kq`. "Gerbil ravioli tactful"
      can be spoken in two seconds and spelled if needed, while still being
      one of 469 billion equally likely three-word answers. Choose Space or
      Hyphen between words for phone use; Nothing suits sites that reject
      spaces.
  - q: "How strong is a three-word answer?"
    a: >-
      A three-word answer carries 38.8 bits of entropy, a 1 in 4.7 × 10¹¹
      chance per guess, because each word is one of 7,772 picked uniformly
      at random. Support lines and online forms allow only a few attempts, so
      that is far beyond guessing range. Choose 4 words (51.7 bits) for email
      and banking, where a site's stored answers could leak and be attacked
      offline.
  - q: "What if a site won't accept spaces or long answers?"
    a: >-
      For sites that reject spaces, set Between words to Nothing, which
      gives answers such as `gerbilraviolitactful` with letters only. If a
      site caps answers at 20 characters, choose 2 words (25.8 bits),
      still far beyond guessing over a phone line. Some sites lowercase
      answers or ignore spaces, so a plain lowercase answer is the safest
      choice.
  - q: "Should I use the same fake answer on every site?"
    a: >-
      Each site should get its own fake answers, for the same reason
      passwords shouldn't be reused. Many sites store security answers with
      weaker protection than passwords, sometimes in plain text, so one
      breach would hand an attacker your answer for every other account that
      shares it. Generating a fresh set takes one click.
---

This fake security question answer generator gives every question a random, sayable answer, so the real facts of your life stop being a back door into your accounts.

## How to use

1. Enter the **Site or account** (optional) so the note says where the answers belong.
2. Choose **Words per answer** (3 suits most accounts, 4 suits email and banking) and what goes **Between words**: a space, a hyphen, or nothing for sites that reject spaces.
3. Edit each question to match the site's wording, remove the ones you don't need, and add others from **Add a common question** or by typing the site's own.
4. Press **New answer** on any row you want to change, or **New answers for all**.
5. Copy the **Note for your password manager** and paste it into the notes of that site's login entry, then type each answer into the site exactly as shown.

## How it works

Each answer is a set of words drawn at random from the EFF long wordlist, the same 7,776-word list the [passphrase generator](/tools/passphrase-generator/) uses. Four entries contain hyphens (t-shirt, yo-yo, felt-tip and drop-down) and are left out so every answer is plain letters, leaving 7,772 words. Every word is picked independently with `crypto.getRandomValues()` and rejection sampling, so each of the 7,772 is equally likely at every position.

Strength is the number of words × log₂(7,772), or 12.92 bits per word. Worked example: suppose the draw lands on list positions 2,837, 5,091 and 6,650, which are gerbil, ravioli and tactful. The answer "gerbil ravioli tactful" is one of 7,772³ = 469,459,763,648 equally likely three-word answers, so a single guess succeeds with probability 1 in 4.7 × 10¹¹, or 38.8 bits. Nothing about you, your family or your history influenced the choice, so no amount of research can narrow it down.

The answers are made from words rather than random characters because security answers are often given aloud to a support agent. For the same reason, sites shouldn't depend on them at all: [NIST SP 800-63B](https://pages.nist.gov/800-63-3/sp800-63b.html) tells services not to prompt users for this kind of personal information.

| Question | Where an attacker finds the true answer |
|---|---|
| Mother's maiden name | Birth and marriage records, genealogy sites, relatives' profiles |
| City of birth | Social media "about" sections, birthday posts, news stories |
| First pet's name | Photo captions and posts; the same pet often names passwords too |
| First school or street | Alumni groups, old reunion pages, property records |
| First car | A few dozen popular models cover most answers |
| Favourite food | A handful of guesses ("pizza") covers a large share of people |

## Use cases & limitations

Use it when setting up a new account that insists on security questions, when a bank or utility asks you to "update your security details", and as a clean-up job for old accounts whose answers are your real mother's maiden name. Families can use it for a parent's accounts and keep the note in a shared vault.

The answers protect only as well as you store them. Lose the note and you lose a recovery route, so save it before you submit the form. A downloaded .txt is not encrypted, so move it into your password manager and delete it. The tool cannot stop a site from storing answers carelessly or a support agent from accepting a wrong answer.

## Privacy note

The questions, answers and site name stay in this tab. The only network request is for the public wordlist file, which is the same for every visitor and reveals nothing about what you generate. Nothing is stored, and a reload produces entirely new answers.
