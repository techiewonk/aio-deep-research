---
name: research-proof-review
description: Check publication proofs against approved files. Return a traceable artifact, not a completion claim without evidence.
---

# Check publication proofs against approved files

## Required inputs

Accepted version, proofs, final metadata and venue instructions. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Compare bylines, identifiers, tables, units, symbols, figures and disclosures against the accepted version.
2. Log material production changes. Treat changes to reported numbers, units or denominators as blocking until verified against the accepted version.
3. Recheck corrected proof bytes against the unchanged accepted baseline. Preserve the initial findings; record closure separately for the exact proof revision that was rechecked.

### Local table check

- Hash the exact accepted table and candidate proof bytes with SHA-256. Record each in-scope value from the accepted table with a stable metric ID, its displayed number as a string (including trailing zeroes), its unit, and its denominator (`null` if none). Independently transcribe the proof cells with the same metric IDs and proof locators; don't copy expected values into the observations. Check the scope and transcription against both artifacts.
- Send a generated `reported-values-worklist` (schema version 1) to `node skills/research-claim-audit/scripts/check-reported-values.mjs` on stdin. Use `resultsSha256` for the accepted table and `manuscriptSha256` for the proof. Set `requiredIn: ["table"]` on each expected metric, and give each observed cell a unique `id`, `location: "table"`, and a `locator`. Preserve the worklist and checker receipt. A discrepancy remains blocking; a failed invocation with no receipt is not a completed check.
- Record each blocking finding with its metric and field, accepted and proof locators, expected and observed values, both digests, and the checker receipt digest. After correction, regenerate observations from the new proof, reuse the exact accepted bytes and expected rows, and run the checker again. Only record the table finding as verified when the fresh receipt matches the current proof and accepted digests and reports `declared-values-match`. Any later byte change requires a new check.

Run `node --test test/research-claim-audit/publication-proof-reported-value-recheck.test.mjs` from the repository root for a synthetic example. The example checks the [initial proof](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-proof-review/assets/proof-table-v1.tsv) and [corrected proof](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-proof-review/assets/proof-table-v2.tsv) against the same [accepted table](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-proof-review/assets/accepted-table.tsv). It catches a switch from `ms` to `s` even though the printed number is unchanged. The checker compares recorded cells only: it does not parse PDFs, validate layout, recalculate results, establish completeness, or verify authorship, metadata, figures, or disclosures. Those are separate checks. A table match does not approve the proof or authorize publication or publisher contact.

## Handoff

Return the proof correction record and identify the exact proof revision checked. Include what was checked, what remains open or unperformed, and the evidence for any verified corrections. Keep any approval separate from the local check.

## Acceptance check

Typesetting changes cannot silently alter a value, interpretation or attribution. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

For teaching decks, see the [teaching-proof review guide](references.md#native-observed-proof-overflow) for the rendered review procedure, the declared-record replay, and the native fixture. The [synthetic fixture index](references.md#verified-fragment-fixtures) lists the local replay scope and limits.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
