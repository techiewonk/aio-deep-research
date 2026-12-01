# research-study-screening references

Worked examples and method guides for the research-study-screening skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="criterion-linked-screening-replay"></a>

## Criterion-linked screening replay

This offline exercise uses three fictional reports about a paper-folding guide. The two abstracts are for retrieval triage only. Eligibility is a separate review of pinned full text; a report with only metadata remains pending, even if its title seems decisive.

From the study-screening skill directory, run `node scripts/check-criterion-linked-screening-replay.mjs` to replay the example below. No search is run. The checker verifies record consistency and locates exact excerpts; it does not determine whether an excerpt justifies the reviewer’s judgment.

1. Freeze the protocol and assign each eligibility rule a stable criterion ID. In abstract triage, award one point for each distinct signal backed by a quote: adult participants (`C-POP`) and a timed task (`C-MEASURE`). In this exercise, one or more points means `advance`; otherwise `hold` for human review. A triage score is not an eligibility judgment.
2. In full-text review, record the reviewer’s criterion-level judgment (`met` or `not-met`) and its source revision, one-based page number, and verbatim excerpt. Reassess changed documents against their new revision; do not reuse a locator from a different revision. Here, any unassessed criterion keeps the review pending; a complete review includes only when every criterion is met.
3. Keep a metadata-only report pending and record the missing full text as the reason. Do not supply criteria judgments based on its title. This replay is not a final selection count.

Each revision is the SHA-256 of the UTF-8 bytes of `JSON.stringify()` on the relevant JSON value: the protocol criteria array, the abstract string, or the ordered full-text pages array. Printed page labels in a real source may differ from the one-based positions used here. `FOLD-A` scores 1 and is included on full-text review; `FOLD-B` scores 2 but is excluded on full-text review; `FOLD-C` is unscored and pending.

```json
{
  "schemaVersion": 1,
  "protocol": {
    "revision": "6c78efc3493a9966cbd083c65cc0e5df37077645fe4d47191971fb7d58a63d6a",
    "criteria": [
      { "id": "C-POP", "rule": "Participants are adults." },
      { "id": "C-MEASURE", "rule": "Task completion time is measured." }
    ]
  },
  "reports": [
    {
      "id": "FOLD-A",
      "abstract": {
        "revision": "762a764faa083c6d32fcc48efeeb63c686d6c3cae9e2f21e945d7da073310a4d",
        "text": "Adults tried a folding guide. The abstract discusses ease of use.",
        "signals": [{ "criterionId": "C-POP", "quote": "Adults tried a folding guide." }]
      },
      "fullText": {
        "revision": "3fff620deba35f1cac870520335a3e5a55530694f0044a17f849137f8a2385c2",
        "pages": ["Methods: Volunteers were all at least 18 years old.", "Measures: A stopwatch recorded each task completion time."]
      },
      "review": {
        "protocolRevision": "6c78efc3493a9966cbd083c65cc0e5df37077645fe4d47191971fb7d58a63d6a",
        "assessments": [
          { "criterionId": "C-POP", "judgment": "met", "revision": "3fff620deba35f1cac870520335a3e5a55530694f0044a17f849137f8a2385c2", "page": 1, "quote": "Volunteers were all at least 18 years old." },
          { "criterionId": "C-MEASURE", "judgment": "met", "revision": "3fff620deba35f1cac870520335a3e5a55530694f0044a17f849137f8a2385c2", "page": 2, "quote": "A stopwatch recorded each task completion time." }
        ]
      }
    },
    {
      "id": "FOLD-B",
      "abstract": {
        "revision": "53f6cb7d3349c4737d2c8484ed8b512abe41c9a2fdd048ff2ff923d204341b46",
        "text": "Adults tried a folding guide. The abstract reports a timed task.",
        "signals": [{ "criterionId": "C-POP", "quote": "Adults tried a folding guide." }, { "criterionId": "C-MEASURE", "quote": "a timed task" }]
      },
      "fullText": {
        "revision": "68fe6d6e382ab9ff340c8cc86da5c77589505c7bce7cb2c41ee00ebb3ef7fe04",
        "pages": ["Methods: All participants were aged 12 to 15.", "Measures: A stopwatch recorded each task completion time."]
      },
      "review": {
        "protocolRevision": "6c78efc3493a9966cbd083c65cc0e5df37077645fe4d47191971fb7d58a63d6a",
        "assessments": [
          { "criterionId": "C-POP", "judgment": "not-met", "revision": "68fe6d6e382ab9ff340c8cc86da5c77589505c7bce7cb2c41ee00ebb3ef7fe04", "page": 1, "quote": "All participants were aged 12 to 15." },
          { "criterionId": "C-MEASURE", "judgment": "met", "revision": "68fe6d6e382ab9ff340c8cc86da5c77589505c7bce7cb2c41ee00ebb3ef7fe04", "page": 2, "quote": "A stopwatch recorded each task completion time." }
        ]
      }
    },
    {
      "id": "FOLD-C",
      "title": "A paper-folding guide for children",
      "abstract": null,
      "fullText": null,
      "review": null
    }
  ]
}
```

<a id="screening-and-reporting-receipts"></a>

## Screening and reporting receipts

Use `scripts/check-screening-and-reporting-receipts.mjs` as an ESM helper for offline checks on declared paper-screening records. It doesn't make eligibility decisions, authenticate reviewers or receipts, extract text, send alerts, or estimate pooled effects.

From the source checkout root, run the fictional paper-folding examples and their negative checks:

```sh
node --test test/research-study-screening/screening-and-reporting-receipts.test.mjs
```

### Eligibility, assignment and intake

- `eligibilityReceipt(replayInput, frozenPrecedenceSha256)` extends the [criterion-linked replay](#criterion-linked-screening-replay). Add `precedence` to the replay input: every protocol criterion ID once, highest priority first. Use the independently held SHA-256 of UTF-8 `JSON.stringify([protocol.revision, precedence])`. Every failed assessment and its locator stays in `observedReasons`; exclusions gain a `primaryReason`. No reason is promoted while eligibility is pending.
- `mergeScreeningShards(manifest, shards, frozenManifestSha256)` takes a version-1 manifest with `protocolRevision`, `stage`, and expected `{ id, sourceRevision }` rows. Pin the digest of UTF-8 `JSON.stringify(manifest)` before merging. Give each shard a distinct `id`, the same protocol and stage, and `records` in the existing dual-worklist row format. `worklist` contains the unambiguous, current subset for diagnostic replay via `review-pairs.mjs`; **do not count that subset**. Only when there are no coverage issues is `ledgerEligibleWorklist` present. It still must go through `review-pairs.mjs` and then `screening-ledger.mjs`. A differing valid pair stays pending unless a distinct reviewer supplies an adjudication bound to the exact `pairSha256`.
- `compareCoverage(olderOrNewerBytes, otherBytes, sourceClass)` takes two UTF-8 JSON buffers with `schemaVersion: 1`, `protocolRevision`, ISO date `asOf`, `records` of `{ id, sourceClass, status }`, and `denominators` keyed by source class. Declare an integer denominator for each of `include`, `exclude`, and `pending` in the selected class. The helper reconciles selected and unselected totals, hashes each original buffer, flags counts above the declared denominator, and marks the earlier input stale relative to the later one. These findings are receipt data, not alerts.

### Reporting across discovery streams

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

#### Two-route reporting (provisional)

Import `reportingBranches` from `scripts/check-screening-worklists-and-provisional-reporting.mjs`. From the source checkout root, run the shared fictional acceptance fixture: `node --test test/research-study-screening/screening-worklists-and-reporting-replays.test.mjs`. The fixture uses paper-folding examples and invented registry observations. Neither the module nor the examples establish the identity or authority of a reviewer, the validity of a protocol, or the truth of a supplied source.

First replay the existing `check-search-handoff.mjs` on the saved exact UTF-8 JSON bytes. Take its JSON receipt even when it exits nonzero solely because full text is unavailable. Pass the same bytes, receipt, and checklist pointers `{ handoffSha256, sources, selection, includedStudies }` to `reportingBranches`. It renders counts per route and retains the pointers for review. An overlapping report is counted in each route's identified records but screened only on the first route that supplied it, according to declared export order. Reports not retrieved never enter the assessed or post-retrieval exclusion counts. Missing coverage, links, or decisions block this rendering. It is always provisional; this is not a complete PRISMA checklist or final selection flow.

For the separate synthesis scenario with resolved reports, reuse `reconcileReporting` in `scripts/check-screening-and-reporting-receipts.mjs`: bind the crosswalk to the checked handoff, match unique study IDs across flow, synthesis and appraisals, and link mismatched estimands to a recorded no-pool rationale and sensitivity. No pooled effect is estimated. See the [reporting receipt input contract](#reporting-across-discovery-streams) above.

<a id="screening-worklists-and-registry"></a>

## Screening worklists and registry

From the source checkout root, run the shared fictional acceptance fixture: `node --test test/research-study-screening/screening-worklists-and-reporting-replays.test.mjs`.

Import the module `scripts/check-screening-worklists-and-provisional-reporting.mjs` for these local receipts. The fixture uses paper-folding examples and invented registry observations. Neither the module nor the examples establish the identity or authority of a reviewer, the validity of a protocol, or the truth of a supplied source.

### Screening worklists

- `priorityQueue(ledger, scoreRows, promotion)` sorts pending records by a supplied finite score, descending, then by record ID. Supply a score and scoring revision for every pending ID and no others. A declared promotion `{ id, reason, declaredBy }` moves a lower-ranked pending item to rank one. The receipt captures the old and new rank and the input ledger digest; it does not alter the ledger, its decisions, or the underlying reviewer judgments. Use the existing dual-review and screening-ledger checks for judging and reconciliation.
- `validatePriorityPilot(queue, screenedCount, heldOut)` takes the ordered pending queue, the number of records seen from its head, and separate `{ id, relevant }` labels covering the toy queue. Compute the order before introducing those labels. Workload is the reviewed prefix over all queued records; held-out recall is relevant records seen in that prefix over all labeled relevant records. A zero denominator yields a null fraction. A relevant tail rejects early stopping; even a complete pilot does not authorize stopping in a live review or exclude unseen records.
- `rankScreenedPool(rows, coreSize)` groups exact known keys and retains the lowest record ID with the full list of grouped IDs. Disagreement on eligibility or priority within an exact group requires review rather than silent coalescing. The complete pool includes pending and excluded records; the core selects only declared inclusions by descending priority then ascending ID.
- `reviewGeneratedLeads(leads, sources, promotions)` groups identical `exactKey` values and preserves all lead IDs. A declared promotion `{ exactKey, sourceId }` needs a matching `reviewed` source with a revision and exact locator. No promotion leaves the group unverified; promotion is not authorization to cite an unreviewed source.
- `compareRubrics(reference, first, second, frozen)` verifies independently recorded SHA-256 digests of the three JSON snapshots. Each rubric declares its revision, the wording of the rule, and one prediction per reference ID. Both versions are evaluated against the same resolved labels, and unresolved reference IDs are listed but excluded from the error totals. A pending prediction on a resolved reference counts as a disagreement. The fixture tests supplied predictions, not actual reviewer performance.
- `metadataPrefilter(records, policy)` logs the journal alias mapping, the language review flag, and the inclusive year range under a versioned policy. Only a known out-of-range year can trigger this receipt's exclusion disposition; null language and year are unknown, not grounds for exclusion on their own. Keep the original metadata and disposition separate from reviewer decisions.

### Registry observations

`registryWorklist(runs, exactId)` accepts recorded `filtered` and `exact` runs with `capturedOn`, `firstPage`, and local pages `{ token, next, rows }`. Record the literal `rawFilter` for filtered runs and `queryId` for exact runs. `next: null` closes a recorded chain; a missing next token is reported, not inferred empty. No endpoint is contacted and chain completion says nothing about provider-side coverage.

The worklist groups on exact trial ID, not title. Preserve each revision, observation and capture date, and run/page/row locator. Same-date disagreements on a known field are recorded alongside both observations. A later recruitment value never supplies a missing posted-results flag. Protocol eligibility and outcomes are declarations, not patient information or evidence that results exist. Exact lookup locators must come from the explicit ID run rather than a coincidental filtered match.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Screening and reporting receipts](#screening-and-reporting-receipts)
  - [Two-route reporting (provisional)](#two-route-reporting-provisional)
- [Screening worklists and registry](#screening-worklists-and-registry)
