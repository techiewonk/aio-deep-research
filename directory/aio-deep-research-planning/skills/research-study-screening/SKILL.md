---
name: research-study-screening
description: Apply versioned eligibility decisions to study records, reconcile two reviewers or an adjudication, retain pending decisions, and produce checked selection counts.
---

# Screen a study worklist

Start from the reviewed eligibility protocol. Record duplicates and establish the unit being counted before assigning include, exclude, or pending. The reviewer records each reason and reopens conflicts rather than assigning an automatic verdict. Do not silently turn lack of access into an exclusion unless the reviewed protocol explicitly permits it.

Run `node scripts/screening-ledger.mjs DECISIONS > screening.json` for a normalized, single-stage worklist. The JSON input has `schemaVersion: 1`, `protocolRevision`, and distinct `records` with `id`, `decision`, and `reason`. Pending decisions remain explicit; a flow ledger appears only when all decisions are resolved. The helper checks counts and record consistency, not whether the decision or protocol is scientifically correct.

## Reconcile two reviewers

Keep title/abstract and full-text review separate. Record independent judgments before revealing disagreements. For each reviewed source, use the exact eligibility protocol and source revision. If a protocol, source, or review stage changes, obtain new judgments rather than reusing the previous decision.

Run `node scripts/review-pairs.mjs assets/dual-worklist.json > decisions.json`. The worklist uses `schemaVersion: 1`, `kind: "dual-screening-worklist"`, `protocolRevision`, `stage` (`title-abstract` or `full-text`) and distinct `records`. Each row has `id`, `sourceRevision`, and `first` and `second` judgments (use `null` for a missing judgment). A judgment records `reviewerId`, `protocolRevision`, `stage`, `sourceRevision`, `decision` (`include` or `exclude`), and `reason`.

On disagreement, the result remains pending and includes a `pairSha256` in `audit`. A third reviewer can record an `adjudication` with the same judgment fields and that exact pair digest. If the context, original decision or reason changes, the old adjudication is stale. The helper checks distinct declared IDs, not actual reviewer independence or authority. It does not decide eligibility.

Pass `decisions.json` to `screening-ledger.mjs` to reconcile counts. A missing, stale, or unresolved judgment remains pending and prevents the helper from producing a final flow ledger.

The [criterion-linked screening replay](references.md#criterion-linked-screening-replay) keeps abstract triage separate from full-text decisions supported by exact criterion locators. Metadata-only records stay pending.

## Link exports, reports, and underlying studies

Retain export-level coverage and every original record ID. Link each record to one deduplicated report with an identity basis, then link included reports to a stable study ID. Two papers can describe the same study without being duplicate reports; keep both provenance trails. Only advance title/abstract inclusions to full-text screening. Missing full text is not an eligibility exclusion.

Pipe a local UTF-8 JSON worklist into `node scripts/check-search-handoff.mjs` from this bundle. Use `kind: "search-screening-handoff"`, `schemaVersion: 1`, and `protocolSha256`. Supply:

- `exports`: `id`, `exportSha256`, `status` (`complete`, `partial`, `failed`, or `skipped`), and `recordIds`. Use no records for a failed or skipped export.
- `links`: `exportId`, `recordId`, `reportId`, and `basis` for each reviewed identity link.
- `reports`: `id`, `revisionSha256`, `titleAbstract`, `fullText`, and `studyId` (an ID for a full-text inclusion, otherwise `null`). Use `include`, `exclude`, or `pending` for active stages; full text also accepts `unavailable` and `not-applicable`. Use `not-applicable` only before a report advances to full text. Give a `reason` for exclusions or unavailable full text.

The standalone helper always leaves `includedStudies` null. Its `provisionalIncludedStudies` is not a finalized selection flow.

### Verify the full handoff before reporting counts

From the installed package root, run `node scripts/verify-screening-chain.mjs WORKLIST-DIRECTORY` against these six permitted UTF-8 JSON files:

| File | Required binding |
|---|---|
| `protocol.json` | Frozen protocol; use the SHA-256 of its exact bytes as `protocolRevision` in the search and dual-screening inputs and as `protocolSha256` in the handoff. |
| `search.json` | Recorded `search-export` worklist. Each handoff export ID is a query ID, its `exportSha256` is the digest of this file, and its record IDs must match the checked pages. |
| `identities.json` | Version 1 bibliographic worklist. Add `exportId` and `recordId` to each record to identify its source; link each source record to the retained bibliography ID as its report ID. |
| `title-abstract.json` | Version 1 dual-screening worklist for every retained report. Set each `sourceRevision` to the report's declared `titleSourceSha256`. |
| `full-text.json` | Version 1 dual-screening worklist for title/abstract inclusions only. Set each `sourceRevision` to the report's declared `revisionSha256`. |
| `handoff.json` | Search-to-screening worklist above, with `titleSourceSha256` added for each report. |

The verifier replays the local checkers, checks the exact input digests, and withholds `includedStudies` on incomplete exports, unresolved exact identity, stale reviews, or any mismatch. A checked empty export may yield zero only when the downstream sets are also empty. Identity ambiguity and study-level linkage still need human review. The verifier does not establish that the supplied metadata, reviewer declarations, or permissions are authentic.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
