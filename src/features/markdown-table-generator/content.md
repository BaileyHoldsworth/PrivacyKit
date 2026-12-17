---
name: Markdown Table Generator
title: "Markdown Table Generator (CSV and Excel to Markdown) | PrivacyKit"
description: Build a Markdown table in an editable grid, paste cells from Excel or Google Sheets or import CSV, set column alignment, and copy GitHub-ready Markdown.
category: text
keywords:
  - markdown table generator
  - markdown table
  - csv to markdown table
  - excel to markdown table
  - google sheets to markdown
  - markdown table formatter
  - github markdown table
  - markdown table editor
  - align markdown table
  - convert table to markdown
icon: table-plus
related:
  - markdown-preview
  - json-to-csv
  - word-counter
  - case-converter
  - text-diff
privacy: local
popular: false
updated: 2026-12-17
jsonLdCategory: UtilitiesApplication
faqs:
  - q: "How do I make a table in Markdown?"
    a: >-
      A Markdown table is a header row, a delimiter row of hyphens, then one
      line per row, with cells separated by pipes: `| Name | Qty |`, then
      `| --- | --- |`, then `| Bolts | 40 |`. This syntax comes from GitHub
      Flavored Markdown and is supported by GitHub, GitLab, Bitbucket,
      Obsidian and most static site generators, though not
      by the original 2004 Markdown. Typing the cells into the grid above
      writes all of that for you.
  - q: "How do I align a column in a Markdown table?"
    a: >-
      Column alignment in a Markdown table is set with colons in the
      delimiter row: `:---` aligns left, `---:` aligns right, and `:---:`
      centres the column. A plain `---` leaves it to the renderer, which
      usually means left. Pick Left, Centre or Right in the menu above each
      column and the colons are added for you; the cells in the grid line up
      the same way so you can see the effect.
  - q: "How do I convert Excel or Google Sheets cells to a Markdown table?"
    a: >-
      To convert spreadsheet cells to a Markdown table, select the range in
      Excel, Google Sheets or Numbers, copy it, click a cell in the grid and
      paste. Spreadsheets put copied cells on the clipboard as tab-separated
      lines, and the tool spreads them across the grid from the cell you
      pasted into, adding rows and columns as needed. The first row of the
      table is the header, so start from the top-left cell to keep your
      column titles.
  - q: "How do I put a pipe character in a Markdown table cell?"
    a: >-
      A pipe inside a Markdown table cell must be escaped as `\|`, otherwise
      it splits the cell in two. This applies even inside inline code,
      because GitHub's parser splits the row on pipes before it looks for
      code spans. The generator escapes every pipe you type, and the importer
      turns `\|` back into a plain pipe when you load an existing table.
  - q: "Can a Markdown table cell contain a line break?"
    a: >-
      A Markdown table cell cannot contain a real line break, because each
      row must sit on one line. Use the HTML tag `<br>` instead, which GitHub
      and most renderers display as a break. When you paste spreadsheet cells
      that contain line breaks, the tool converts them to `<br>` for you.
      Lists, headings and code blocks cannot go inside a cell at all.
  - q: "Do the pipes in a Markdown table have to line up?"
    a: >-
      The pipes in a Markdown table do not have to line up: renderers ignore
      the spacing, and the minimum valid row is `| a | b |`. Padding the cells
      so pipes form straight columns only helps people reading the raw file,
      such as a README in a code review. Untick **Align the pipes** for
      compact output, which keeps later diffs smaller because changing one
      cell no longer re-pads every row.
---

## How to use

1. Type into the grid. The first row is the header; each row below it becomes a table row. **Add row** and **Add column** grow the table, and the **×** buttons remove a row or column.
2. Move around with the keyboard: arrow keys step between cells, Enter moves down and adds a row at the bottom, and Ctrl/Cmd+Enter inserts a row below the current one.
3. Choose **Left**, **Centre** or **Right** above any column to set its alignment.
4. Already have the data? Paste cells from a spreadsheet straight into a grid cell, or paste CSV, tab-separated text or an existing Markdown table into **Import** and press **Import into table**.
5. **Copy** the Markdown or **Download** it as `table.md`. Untick **Align the pipes** if you prefer compact rows.

## How it works

The generator writes the table syntax defined by the [GitHub Flavored Markdown spec](https://github.github.com/gfm/#tables-extension-): a header row, a delimiter row, and one line per data row, each wrapped in pipes. Every cell is trimmed, pipes are escaped as `\|`, and line breaks become `<br>`. With **Align the pipes** on, each column is padded to the width of its longest cell (at least three characters, the conventional minimum for a delimiter), with the padding placed according to the column's alignment.

The starting table shows it. Column widths come out as 7 (`Starter`), 5 (`Seats`) and 13 (`Monthly price`), and the three columns are set to Left, Centre and Right:

```markdown
| Plan    | Seats | Monthly price |
| :------ | :---: | ------------: |
| Starter |   1   |            $9 |
| Team    |  10   |           $49 |
| Studio  |  25   |          $110 |
```

`$9` is padded on the left because its column is right-aligned, while `1` gets two spaces on each side to sit in the centre. Width is measured in monospace columns rather than characters, so a Japanese or Chinese character or an emoji counts as two and the pipes still line up in an editor.

Importing runs the other way. A Markdown table is found by its delimiter row, cells are split on unescaped pipes, and the colons set each column's alignment. As GFM specifies, the header fixes the number of columns: short rows are padded and extra cells are dropped. CSV and tab-separated text are parsed with Papa Parse, which handles quoted cells, commas inside quotes and the quoting spreadsheets add to cells with line breaks.

## Use cases & limitations

The usual jobs are a comparison table for a README, release notes with a feature matrix, a pricing or spec table in documentation, or turning a block of spreadsheet cells into something that renders in a pull request comment. To check how the table looks once rendered, paste the result into the [Markdown preview](/tools/markdown-preview/); to go from JSON data to rows first, the [JSON to CSV converter](/tools/json-to-csv/) produces CSV you can import here.

Limits: tables in the editor top out at 30 columns and 500 rows, which is far beyond what reads well in Markdown anyway. Cells hold inline content only, because GFM tables cannot contain lists, headings or code blocks. Merged cells and multi-row headers do not exist in Markdown, and the pipe-table syntax itself is an extension: the original Markdown and some strict CommonMark renderers show it as plain text.

## Privacy note

Table contents stay in this tab. Typing, pasting and importing are handled by the page's own script, and the copied Markdown and the `.md` download are built from memory, so nothing you put in the grid is sent anywhere.
