---
name: Keyword Density Checker
title: 'Keyword Density Checker: Word and Phrase Frequency | PrivacyKit'
description: 'Keyword density checker for text or HTML: word count, the top one-, two- and three-word phrases with density, and a target phrase check. Runs in your browser.'
category: developer
keywords:
  - keyword density checker
  - keyword density tool
  - keyword frequency counter
  - word frequency counter
  - phrase frequency
  - seo keyword checker
  - keyword stuffing checker
  - n-gram counter
icon: chart-bar
related:
  - word-counter
  - serp-snippet-preview
  - meta-tag-generator
  - text-diff
  - case-converter
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: DeveloperApplication
faqs:
  - q: "What is a good keyword density?"
    a: >-
      No keyword density is good in itself, because Google does not reward
      any particular percentage. Write for the reader and let the topic's
      words appear where they belong. Use the figure as an editing signal
      instead: when one phrase sits far above everything else in the table, the
      text usually reads as repetitive, and a phrase forced in again and again
      is what Google's spam policies call keyword stuffing.
  - q: "Is keyword density a Google ranking factor?"
    a: >-
      Keyword density is not a Google ranking factor. Google's systems
      understand synonyms, related terms and the topic of a page, so repeating
      an exact phrase adds nothing once the subject is clear, and Google's spam
      policies list keyword stuffing as a violation. What counts is whether the
      page answers the search well, which shows up in clear titles and
      headings, specific detail and original information.
  - q: "How is keyword density calculated?"
    a: >-
      Keyword density is the number of times a word or phrase appears divided
      by the total number of words, multiplied by 100. In the sample text,
      "beeswax wrap" appears 3 times in 154 words, so 3 ÷ 154 × 100 = 1.95%.
      Some tools multiply by the number of words in the phrase as well, which
      gives 3.90% for the same text, so compare figures only from the same
      tool.
  - q: "What are stop words in a keyword density checker?"
    a: >-
      Stop words are very common function words such as the, a, of and it,
      which carry little meaning about the topic. With the filter on, this
      checker leaves 236 common English words out of the one-word table
      and drops phrases that start or end with one, so "a beeswax" disappears
      but "salt and pepper" stays. The total word count still includes every
      word.
  - q: "Can I check keyword density from a URL?"
    a: >-
      The keyword density checker cannot load a URL, because browsers stop
      one site reading another site's pages and the tool keeps your work on
      your device. Open the page, view its source (Ctrl+U on Windows and
      Linux, Option+Cmd+U in Safari or Chrome on a Mac), copy it all and paste
      it in. The checker spots the HTML, strips the tags and also checks the
      target phrase against the title, meta description and h1.
  - q: "What should I check instead of keyword density?"
    a: >-
      Instead of keyword density, check that the page's title, h1 and opening
      paragraph say plainly what it covers, that it answers the questions
      searchers ask, and that it covers the related subtopics a good answer
      needs. In Google Search Console, the queries a page already appears for
      show which words searchers actually use; those are better guides than
      any percentage.
  - q: "Does the keyword density checker upload my text?"
    a: >-
      The keyword density checker never uploads anything. Counting runs as
      script in this tab, and pasted HTML is parsed into an inert document
      with the browser's DOMParser, which never runs scripts or loads images.
      Drafts and unpublished pages stay on your device.
---

This keyword density checker counts every word in an article or a page's HTML and ranks the words and two- and three-word phrases that appear most, with each one's share of the total. Give it a target phrase and it also reports how often that phrase appears, where it first appears and, for HTML, whether it is in the title, meta description and h1.

## How to use

1. Drop the copy you want to analyse into **Text or HTML**, or press **Sample** to load the example about beeswax wraps. A page's full source works too; the checker detects HTML and strips the tags.
2. Type a **Target keyword or phrase** to see its count, its density and where it first appears.
3. Leave **Leave out common words** ticked to hide words like "the" and "of", or untick it to see every word.
4. Switch between **1 word**, **2 words** and **3 words**, and change **Rows** to show more.
5. Use **Copy table** to paste the current table into a spreadsheet, or **Download CSV** for all three tables.

## How it works

The checker splits text into words with a Unicode-aware pattern, counts every word and every run of two and three words, and divides each count by the total word count. Letters and digits from any script make up words. An apostrophe or hyphen inside a word keeps it whole, so "don't" and "well-kept" are one word each, and everything is lowercased before counting.

Phrases never cross punctuation. The text is first cut at full stops, commas, colons, brackets, quotation marks, dashes and line breaks, so "cheese. Hot water" cannot produce the phrase "cheese hot". With common words filtered, a phrase is dropped when its first or last word is a stop word, and two- and three-word phrases are listed only when they appear at least twice.

The sample has 154 words. With common words filtered, the top of the one-word table looks like this:

| Word | Count | Density |
|---|---|---|
| beeswax | 6 | 3.90% |
| wrap | 6 | 3.90% |
| coating | 2 | 1.30% |
| hot | 2 | 1.30% |
| water | 2 | 1.30% |

"Beeswax wrap" appears 3 times, so its density is 3 ÷ 154 × 100 = 1.95%, and it first appears at word 28. The plural in the opening "Beeswax wraps are squares of cotton" is a different word, so it is not counted towards the target.

Pasted HTML is parsed by the browser's DOMParser into a document that is never displayed or run. Scripts, styles and other hidden elements are removed, block elements such as paragraphs and list items are kept apart with line breaks, and only the remaining visible text is counted.

## Use cases & limitations

Editors use a frequency table to catch a word repeated so often it grates, writers to confirm a draft covers its subject rather than drifting, and SEO specialists to compare their page's vocabulary with a competitor's. For plain length and reading time, the [word counter](/tools/word-counter/) is the better fit, and once the wording is settled the [Google SERP preview](/tools/serp-snippet-preview/) shows how its title will look in results.

The checker matches exact word forms with no stemming, so "wrap", "wraps" and "wrapped" are counted separately. The stop-word list is English only. Image alt text, link titles and other attribute text are not counted. And density is a description of the text, not a score: a lower or higher figure will not move rankings on its own.
