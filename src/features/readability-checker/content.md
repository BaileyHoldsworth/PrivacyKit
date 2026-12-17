---
name: Readability Checker
title: "Readability Checker: Flesch Reading Ease & Grade | PrivacyKit"
description: Check readability with Flesch Reading Ease, Flesch-Kincaid, Gunning Fog, SMOG, Coleman-Liau and ARI, each with its working shown, and see your longest sentences.
category: text
keywords:
  - readability checker
  - flesch reading ease
  - flesch kincaid grade level
  - readability score
  - gunning fog index
  - smog readability
  - reading level checker
  - text readability test
  - coleman liau index
  - automated readability index
icon: book
related:
  - word-counter
  - case-converter
  - text-diff
  - lorem-ipsum-generator
  - markdown-table-generator
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "What is a good Flesch Reading Ease score?"
    a: >-
      A good Flesch Reading Ease score for general readers is 60 or higher,
      the band Flesch called plain English, which most adults read without
      effort. Scores run from about 0 to 100: 90 and above is very easy, 60
      to 70 suits newspapers and websites, and below 30 is the territory of
      legal contracts and academic papers. Government plain-language guides
      commonly aim for 60 to 70, while technical documentation for experts
      can reasonably sit lower.
  - q: "How is the Flesch Reading Ease score calculated?"
    a: >-
      The Flesch Reading Ease score is 206.835 − 1.015 × (words ÷ sentences)
      − 84.6 × (syllables ÷ words). Longer sentences and longer words both
      pull it down, but syllables weigh far more: adding 0.1 syllables per
      word costs 8.5 points, while adding one word per sentence costs only
      about 1. The tool shows the calculation with your own numbers under
      each formula, so you can see which part is driving the score.
  - q: "What is the difference between Flesch Reading Ease and Flesch-Kincaid?"
    a: >-
      Flesch Reading Ease and Flesch-Kincaid Grade use the same two inputs,
      words per sentence and syllables per word, but report them differently.
      Reading Ease is a 0 to 100 score where higher means easier.
      Flesch-Kincaid converts the same text into a US school grade, where
      higher means harder: a grade of 8.0 should be readable by a typical
      13- to 14-year-old. J. Peter Kincaid derived the grade version for the US Navy in 1975.
  - q: "Why do the six formulas give different grade levels?"
    a: >-
      The formulas measure difficulty through different proxies, so they
      rarely agree exactly. Flesch-Kincaid and SMOG count syllables, Gunning
      Fog counts words of three or more syllables, while Coleman-Liau and ARI
      count letters instead, which makes them immune to syllable miscounts.
      A spread of two or three grades between them is normal; the average
      grade shown above is a steadier single number than any one formula.
  - q: "How accurate is the syllable count?"
    a: >-
      The syllable count is an estimate: English spelling does not map neatly
      to sound, so the tool applies spelling rules (silent final e, -ed and
      -es endings, vowel groups) plus a list of about 100 exceptions rather
      than a pronunciation dictionary. On a list of 140 common words held out
      from tuning, it matched the dictionary for 125, about 89%, and the
      misses were off by one. Across a whole text the errors partly cancel,
      but a 5% overcount moves Flesch Reading Ease by roughly 6 points.
  - q: "How many words do I need for a reliable readability score?"
    a: >-
      Readability formulas need about 100 words to settle, and SMOG was
      designed around a sample of exactly 30 sentences. Below that, one long
      sentence or one unusual word swings every score, so the tool flags
      short texts. For a long document, score a few separate 100- to
      300-word passages as well as the whole, because an easy introduction
      can hide a dense middle section.
---

## How to use

1. Paste your text into **Your text**, or press **Sample** to load a short passage about rock pools. There is no button: the scores refresh whenever typing pauses.
2. Read the two headline figures: **Reading ease** (Flesch, higher is easier) and **Average grade level** (the mean of the five grade formulas).
3. Check the counts underneath: words, sentences, syllables, words per sentence, syllables per word and complex words.
4. Open up **All six formulas** to see each one with your numbers plugged in, so you know exactly where a score comes from.
5. Use **Long sentences in your text** and **Longest sentences** to find what to split. Each button in the list selects that sentence in the text box. **Copy report** puts every score on the clipboard as plain text.

## How it works

A readability checker turns counts of sentences, words, syllables and letters into scores using regression formulas fitted to reading tests in the 1940s to 1970s. The text is split into sentences at `.`, `!` and `?` (skipping abbreviations such as "Dr." and "e.g."), at blank lines and before list items. Words are runs of letters and digits, with hyphenated compounds counted once. Syllables come from spelling rules, and a "complex" word for Gunning Fog has three or more syllables once `-es`, `-ed` and `-ing` are ignored, excluding hyphenated and capitalised words.

The sample passage shows the working. It has 101 words in 6 sentences with 137 syllables, so 16.83 words per sentence and 1.36 syllables per word:

| Formula | Calculation | Result |
|---|---|---|
| Flesch Reading Ease | 206.835 − 1.015 × 16.83 − 84.6 × 1.36 | 75.0 (fairly easy) |
| Flesch-Kincaid Grade | 0.39 × 16.83 + 11.8 × 1.36 − 15.59 | 7.0 |
| Gunning Fog | 0.4 × (16.83 + 100 × 7 ÷ 101) | 9.5 |
| SMOG | 1.043 × √(7 × 30 ÷ 6) + 3.1291 | 9.3 |
| Coleman-Liau | 0.0588 × 448.51 − 0.296 × 5.94 − 15.8 | 8.8 |
| ARI | 4.71 × 4.49 + 0.5 × 16.83 − 21.43 | 8.1 |

The average grade is 8.5. Two of the six sentences carry most of the length: one of 47 words and one of 36. Splitting each of them in half, with no change to the wording, makes 8 sentences of 12.6 words on average, which lifts reading ease to 79.3 and drops Flesch-Kincaid from grade 7.0 to 5.3. That is why the long ones are highlighted.

## Use cases & limitations

Writers check web copy, emails, policies and reports against plain-language targets; teachers match texts to year levels; product teams keep help articles readable for stressed users. For length limits rather than difficulty, the [word counter](/tools/word-counter/) is the better tool, and [Text Diff](/tools/text-diff/) shows what changed between a draft and its plainer rewrite.

Know the limits. Every formula is a statistical proxy for difficulty: it cannot tell whether your sentences make sense, whether the vocabulary suits the audience, or whether the layout helps. Short words can still be obscure and long ones familiar ("ability" counts as complex). The formulas were fitted to English, so French, German or Spanish text gets meaningless numbers. Grade levels refer to the US school system, which lines up closely with school years in Australia. Syllables are estimated, not looked up (see the FAQ for the measured accuracy), so treat a score as approximate to within a few points.

## Privacy note

The analysis runs in this tab with no network requests, so drafts, contracts and unpublished articles can be checked without sharing them. Nothing is saved; reloading the page clears the text.
