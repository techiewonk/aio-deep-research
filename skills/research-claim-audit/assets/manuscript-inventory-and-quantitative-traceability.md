# Offline manuscript audit fixtures

The existing `claim-coverage.mjs` checks the supplied worklist and review freshness. `check-reported-values.mjs` compares declared displays exactly. The paired pilot verifies one constrained claim. The checks below add a bounded draft inventory and a reverse traceability register; they do not replace those checks.

From the checkout root, run `node --test test/research-claim-audit/scripts/check-manuscript-inventory-and-quantitative-traceability.test.mjs`. The examples use fictional tile counts and in-memory records. No source function is executed, no PDF is rendered or opened, and no review is carried out.

## Draft inventory and receipt

`auditDraft(markdown, raw, verdicts)` inventories the fixture convention of one occurrence per nonblank, nonheading line. Use `Tray: Tiles = 8.` or `Caption: Tray: Tiles = 8.` for a numeric occurrence, `[Literature] ` for a literature occurrence, and `[Proposal] ` for a proposal. Other candidate lines are classified ambiguous, not discarded. Headings are structural in this format. It is not a general Markdown parser or a check for every claim in arbitrary prose.

The JSON `claims` array and `inventoryMarkdown` use the same occurrence IDs, based on the line number and a hash prefix of trimmed text. IDs persist when the same text remains on the same line. `draftSha256` binds exact input text, including whitespace; changes can stale a verdict even when the ID is unchanged. `resultsSha256` binds the ordered raw array. `rawDigest` hashes the UTF-8 `JSON.stringify` representation of each supplied record; record order and key order are preserved, not canonicalized.

A raw row has a unique `id` and a `kind`: `measured-result` (with `scope`, `metric`, and decimal-string `value`), `source-passage`, or `plan`. Start with no verdicts to obtain the occurrence IDs and draft digest. A verdict supplies `claimId`, `draftSha256`, `judgment` (`supports`, `uncertain`, or `contradicts`) and `rawBindings` (each with `id` and `sha256` from `rawDigest`). A changed or missing bound row stales every verdict that used it. The numeric fixture checks exact scope, metric, and value against measured rows; evidence kind is checked for other typed occurrences, not entailment. `coverage-recorded` means consistent supplied judgments cover the bounded inventory. Independence always remains `unverified`.

## Quantitative traceability register

`traceValues` takes the frozen candidate's pre-extracted display records and a supplied `revision`, `source` text, and `results` array. A result has `id`, `revision`, one-based `line`, exact `sourceText`, `inputs` (nonempty array), and decimal-string `value`; `primary: true` includes it in the reverse inventory. A display has `id`, `locator`, `resultId`, and `value`. Omit `decimals` to require an exact string match, or specify 0–6 places for half-away-from-zero rounding. Decimals allow at most twelve whole and six fractional digits.

Optional inputs:

- `equations`: records with `id`, one-based `line` and `expression`; compare the literal right side of the pinned single-line `const name = expression;` only. This is not symbolic equivalence or proof the function was run.
- `pdfAnchors`: list of extracted anchor IDs; a display's `pdfAnchor` must occur in that list. This models the evidence needed to report a broken backlink; it does not observe PDF link behavior. The PDF criterion remains open.
- `release`: `id`, `revision`, and `sourceSha256`; compared independently from the rerun record.
- `rerun`: `id`, `revision`, `sourceSha256`, `resultsSha256`, `resultId`, `value`, and nonnegative decimal-string `tolerance`. The checker reports stale bindings separately from differences outside tolerance; it cannot establish the rerun's independence or execution.
- `group` and `marker` on a result require exact matching display fields. A display's `exhibitId` must occur in the supplied `exhibitCitations` array. These checks concern the supplied records, not statistical validity or citation extraction.

The report binds the display, equation, anchor, and citation arrays as `candidateSha256` and reports the source and results digests separately. It records findings without editing the candidate, release, or rerun. Missing information outside the supplied inventories is not evidence of readiness or submission approval.
