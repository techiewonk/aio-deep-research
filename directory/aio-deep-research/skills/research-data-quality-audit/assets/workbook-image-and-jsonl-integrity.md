# Local data-integrity fixture checks

Run from the repository checkout root with Node.js 22 or later:

```sh
node --test test/research-data-quality-audit/scripts/check-toy-asset-format-handoff.test.mjs
```

The test file is a checkout fixture, not an installed package entry point. The helper in `scripts/check-toy-asset-format-handoff.mjs` exports in-memory checks for the fictional fixtures below. It does not open paths, launch programs or call external services. A passing test can mean a seeded defect was detected; it does not mean the fixture data passed inspection.

## Workbook copy and audit

`copyToyWorkbook(xml)` parses and serializes a canonical, text-only subset of Excel 2003 SpreadsheetML (XML, not `.xlsx`). The fixtures use `Stock` and `Totals` sheets, positional cells and a named `whole` number format of `0`. The copy retains formula text, cached numeric data, and the supported style assignment and definition. The helper rejects envelopes outside the subset and limits input to 8,192 characters, four sheets, eight rows per sheet, and eight cells per row.

`auditToyWorkbook(xml)` independently computes only an absolute cross-sheet R1C1 reference to a numeric literal plus a single digit. For example, `=Stock!R1C1+3` with source value 5 has expected value 8; a cache of 6 is stale at `Totals!R1C1`. A missing sheet or cell, or literal `=#REF!`, is a broken reference. A present but blank dependency is missing input. An absent cache is not zero; `-3 + 3` can verify a cached zero. Unsupported formulas have no computed value. This is neither a general spreadsheet engine nor evidence of recalculation or rendering in Excel or another native application; the helper does not repair caches.

## Tiny image preflight

`preflightToyImages(rows)` takes up to 64 entries with a fictional `id`, `train` or `test` split, a nonnegative integer `classId`, and image bytes in a `Buffer`. It checks a canonical P5 PGM header (dimensions 1–8, maximum 255) and the exact payload size. Other image formats and noncanonical PGM variants are outside scope. It hashes successfully decoded bytes and reports identical digests spanning train and test, independently of image corruption and manifest class-ID coverage. Class coverage compares declared labels and is unknown if a split is absent. A verified receipt with no blockers is different from an unknown receipt with none. There is no training or provider validation.

## Fictional archival conversion

`convertToyArchive(text)` reads up to 64 canonical JSON lines (16,384 characters total), each written with `JSON.stringify` and using short ASCII tokens for `id`, `title`, and flat `metadata` keys and values. It records malformed line numbers and all occurrences of repeated IDs among well-formed records, excluding those rows from export. It writes and reopens a JSON array of `{id, title}` rows in memory, reconciles the ordered IDs, and lists every dropped metadata field by surviving ID. A reconciled subset does not erase a failed input receipt, and metadata on rejected rows is not a conversion loss. These are invented catalog entries, not domain data or a native format conversion.
