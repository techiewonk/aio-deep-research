---
name: research-claim-audit
description: Check a manuscript claim against exact source locators, result values, uncertainty, and permitted scope; use before clearing a claim or revising its supporting evidence.
---

# Audit a research claim

Record the exact claim text and document revision, then locate the cited passage or result row. Check direction, magnitude, units, comparison, sample and limits. Classify statements as supported, overstated, contradicted or not verifiable. Keep each finding open until the revised claim has been checked against exact source evidence.

For the paired synthetic pilot only, `node scripts/paired-claim.mjs RESULTS-LEDGER` emits a canonical descriptive claim record. Recheck an existing record with `node scripts/paired-claim.mjs RESULTS-LEDGER CLAIM-RECORD`. This check verifies a constrained record, not semantic entailment of arbitrary prose or approval of scientific conclusions.

## Check coverage across a draft

Run `node scripts/claim-coverage.mjs assets/claim-worklist.json`. This worklist intentionally begins without reviews: the checker returns `not-ready`, prints exact claim and evidence digests, and exits nonzero. Add only judgments actually made by reviewers against the recorded draft and evidence. Check again after revising either one.

The input has `schemaVersion: 1`, `kind: "claim-worklist"`, and `manuscriptRevision`. Each claim has `id`, `kind` (`measured`, `literature`, or `proposal`) and `text`. Each evidence item records `id`, `kind` (`measured-result`, `source-passage`, or `plan`), `sourceRevision`, `locator`, and `access` (`available`, `metadata-only`, or `unavailable`). For available evidence, provide the SHA-256 of the held content as `contentSha256`.

A review names `claimId`, `evidenceId`, `reviewerId`, the `claimSha256` and `evidenceSha256` printed by this checker, and a `judgment` of `supports`, `partial`, `contradicts`, or `uncertain`. A proposal cannot support a measured claim, and metadata alone cannot stand in for an available passage. Changed records invalidate old judgments. Current disagreements and unresolved judgments remain visible. `coverage-recorded` means the supplied current review records cover the supplied claims; it is not proof of entailment, receipt authenticity, or submission approval.

## Reconcile displayed numbers across artifacts

From the exact results ledger, derive the intended displayed value, unit, and denominator for each metric. Keep the rounding rule in the result record. Use distinct metric IDs for different populations, time points, or display precisions. Extract each occurrence from the exact prose, table, or figure and retain its locator for review.

Pipe an authorized local UTF-8 JSON worklist into `node scripts/check-reported-values.mjs` from this bundle. Supply `kind: "reported-values-worklist"`, `schemaVersion: 1`, `manuscriptSha256` (the frozen candidate manifest, including exhibits), `resultsSha256`, and `expected` rows with `metricId`, `displayValue`, `unit`, `denominator`, and `requiredIn`. Use decimal strings with no grouping separators for `displayValue`; for `denominator` use a positive integer or `null` when not applicable. List the required locations from `prose`, `table`, and `figure`. Each `observed` row has `id`, `metricId`, `location`, `locator`, `displayValue`, `unit`, and `denominator`.

The checker compares strings and counts exactly, and flags an undeclared metric or required occurrence not recorded. Its findings refer to IDs in the worklist. `declared-values-match` does not mean the extraction was exhaustive or that the underlying estimates and rounding were correct. Re-extract changed artifacts and preserve earlier receipts until discrepancies are resolved.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
