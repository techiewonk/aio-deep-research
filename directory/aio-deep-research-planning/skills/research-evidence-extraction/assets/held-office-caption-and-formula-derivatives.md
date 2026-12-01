# Local normalization handoff

Use `scripts/check-held-office-caption-and-formula-derivatives.mjs` with already held, permitted artifacts. Its functions accept buffers, not paths. Each artifact has `id`, `revision`, `bytes`, and an independently recorded lowercase `sha256`. A matching digest checks the bytes, not the accuracy of a converter, the caller's annotations, or permission to use the material.

## Documents and spreadsheets

Call `documentReceipts` with a batch of input records. For `office` and `spreadsheet`, provide the `source`, an independent `expected` locator inventory, and a pinned `derivative` containing UTF-8 JSON `{ "sourceSha256": "…", "rows": [...] }`. An inventory entry has only `locator`; a derivative row adds a string `value` except for a merge marker. Use numbered section paths (`section:2.1/heading`), table coordinates (`section:2.1/table:1/row:2/cell:1`), `footnote:1`, and sheet addresses (`sheet:Counts!A1`). Word merge markers use `…/row:1/merge:1-2`; sheet merge markers use `sheet:Counts!A1:B1`. Supply `unverifiedOrders` as table paths when the order has not been checked.

The receipt lists retained locators and records omissions, structure loss, or unverified cell order separately. `locators-matched` does not certify the values or the conversion. For a caller-declared `scan-no-text`, omit the inventory and derivative. The receipt stays `unavailable`; use a separate workflow for OCR review. This helper does not parse native DOCX, XLSX or PDF bytes or detect a PDF text layer. The tests use opaque fictional source bytes and do not establish native conversion coverage.

## Supplied captions and formula regions

`normalizeCaptions` accepts a narrow WebVTT subset: a `WEBVTT` header, optional `Language: …` header, and single-line cues with `HH:MM:SS.mmm` timecodes and optional `<v Speaker>…</v>` markup. Supply `null` if no file was held. The result retains supplied speakers and language, distinguishes touching intervals from overlaps, and does not infer absent metadata.

`compareFormulaRegions` binds a held image, a pinned JSON proposal, and reference glyphs supplied for exact regions. Give the proposal `sourceSha256` and a `regions` object keyed by region ID, with `box` and `text` on each entry. Each reference region specifies its `id`, a `[x, y, width, height]` `box`, and either `reference` or `uncertainty`. The comparison flags omitted Unicode minus and digit-subscript glyphs. A match is against the supplied reference, not the image pixels. Leave ambiguous or blurred regions `pending-review`; the helper neither renders nor reviews scans and cannot mark ambiguity resolved.

From the repository root, run `node --test test/research-evidence-extraction/scripts/check-held-office-caption-and-formula-derivatives.test.mjs` to replay the separate original and consolidated checks.
