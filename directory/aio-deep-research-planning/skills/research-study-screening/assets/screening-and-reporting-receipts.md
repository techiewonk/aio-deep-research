# Screening and reporting receipts

Use `scripts/check-screening-and-reporting-receipts.mjs` as an ESM helper for offline checks on declared paper-screening records. It doesn't make eligibility decisions, authenticate reviewers or receipts, extract text, send alerts, or estimate pooled effects.

From the source checkout root, run the fictional paper-folding examples and their negative checks:

```sh
node --test test/research-study-screening/screening-and-reporting-receipts.test.mjs
```

## Eligibility, assignment and intake

- `eligibilityReceipt(replayInput, frozenPrecedenceSha256)` extends the [criterion-linked replay](criterion-linked-screening-replay.md). Add `precedence` to the replay input: every protocol criterion ID once, highest priority first. Use the independently held SHA-256 of UTF-8 `JSON.stringify([protocol.revision, precedence])`. Every failed assessment and its locator stays in `observedReasons`; exclusions gain a `primaryReason`. No reason is promoted while eligibility is pending.
- `mergeScreeningShards(manifest, shards, frozenManifestSha256)` takes a version-1 manifest with `protocolRevision`, `stage`, and expected `{ id, sourceRevision }` rows. Pin the digest of UTF-8 `JSON.stringify(manifest)` before merging. Give each shard a distinct `id`, the same protocol and stage, and `records` in the existing dual-worklist row format. `worklist` contains the unambiguous, current subset for diagnostic replay via `review-pairs.mjs`; **do not count that subset**. Only when there are no coverage issues is `ledgerEligibleWorklist` present. It still must go through `review-pairs.mjs` and then `screening-ledger.mjs`. A differing valid pair stays pending unless a distinct reviewer supplies an adjudication bound to the exact `pairSha256`.
- `compareCoverage(olderOrNewerBytes, otherBytes, sourceClass)` takes two UTF-8 JSON buffers with `schemaVersion: 1`, `protocolRevision`, ISO date `asOf`, `records` of `{ id, sourceClass, status }`, and `denominators` keyed by source class. Declare an integer denominator for each of `include`, `exclude`, and `pending` in the selected class. The helper reconciles selected and unselected totals, hashes each original buffer, flags counts above the declared denominator, and marks the earlier input stale relative to the later one. These findings are receipt data, not alerts.

## Reporting across discovery streams

Run `check-search-handoff.mjs` on the saved handoff bytes first. Pass those same bytes and its reconciled receipt to `reconcileReporting(handoffBytes, checkedHandoff, crosswalk)`. The crosswalk has `schemaVersion: 1` and `handoffSha256`. Supply these entries:

| Field | What to record |
| --- | --- |
| `flowStudyIds` | Each included underlying study once, even if two retained reports describe it. |
| `synthesis` | One `{ studyId, estimandId }` per included study. |
| `appraisals` | One `{ studyId, locator }` pointing to the required recorded appraisal per study. |
| `sensitivities` | Named `{ id, retainedStudyIds, omissions }` rows, assigning every study once per sensitivity. Each omission has `{ studyId, reason }`. |
| `noPool` | For mismatched estimand IDs, provide a `{ reason, sensitivityId }` that names a recorded sensitivity. |
| `registrationDisclosure` | The recorded disclosure, or `null` to keep it open. |

A source record rediscovered by another method contributes to that stream's record count but does not add a report. A second report on the same study contributes to the report count but does not add a study. Unknown or repeated study IDs, missing appraisal links, and stale handoff digests block reconciliation. A matching declared estimand is only a consistency check: scientific eligibility for pooling still needs review. This is not a full PRISMA checklist, a final selection-flow verifier, or a submission closeout.

### Two-route reporting (provisional)

Import `reportingBranches` from `scripts/check-screening-worklists-and-provisional-reporting.mjs`. From the source checkout root, run the shared fictional acceptance fixture: `node --test test/research-study-screening/screening-worklists-and-reporting-replays.test.mjs`. The fixture uses paper-folding examples and invented registry observations. Neither the module nor the examples establish the identity or authority of a reviewer, the validity of a protocol, or the truth of a supplied source.

First replay the existing `check-search-handoff.mjs` on the saved exact UTF-8 JSON bytes. Take its JSON receipt even when it exits nonzero solely because full text is unavailable. Pass the same bytes, receipt, and checklist pointers `{ handoffSha256, sources, selection, includedStudies }` to `reportingBranches`. It renders counts per route and retains the pointers for review. An overlapping report is counted in each route's identified records but screened only on the first route that supplied it, according to declared export order. Reports not retrieved never enter the assessed or post-retrieval exclusion counts. Missing coverage, links, or decisions block this rendering. It is always provisional; this is not a complete PRISMA checklist or final selection flow.

For the separate synthesis scenario with resolved reports, reuse `reconcileReporting` in `scripts/check-screening-and-reporting-receipts.mjs`: bind the crosswalk to the checked handoff, match unique study IDs across flow, synthesis and appraisals, and link mismatched estimands to a recorded no-pool rationale and sensitivity. No pooled effect is estimated. See the [reporting receipt input contract](#reporting-across-discovery-streams) above.
