---
name: research-data-preparation
description: Prepare an analysis-ready dataset with exact lineage. Return a traceable artifact, not a completion claim without evidence.
---

# Prepare an analysis-ready dataset with exact lineage

## Required inputs

Raw input revision, data dictionary, transformation code and approved exclusions. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Keep raw data unchanged.
2. apply versioned transformations.
3. record units, missingness and exclusions.
4. check row counts and joins.
5. bind prepared outputs to raw input digests.

Use the [pinned vocabulary replay](references.md#pinned-vocabulary-candidates) to distinguish no match, one match, and ambiguous candidates while retaining the original value and source revision. Do not replace an obsolete term silently.

## Handoff

Prepared dataset, dictionary and transformation record. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

Rerun preserves row identity and transformations; every exclusion is accounted for. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Offline R24 → R25 example

From the repository root, run `node --test test/research-data-preparation/scripts/validate-exclusion-decision.test.mjs`. The test uses invented observations and a station lookup, not study data. `id` identifies one pair, `station` is the lookup key, and `baseline` and `candidate` are integers in fixture units. An explicit `null` candidate marks a missing measurement. The version 1 exclusion decision records `pair-03` as `missing-candidate`; the validator rejects undocumented omissions, exclusions of complete pairs, and duplicate JSON keys.

The test derives key counts from both join inputs and the observed output count from the actual left join. A duplicate lookup grows the join from four rows to six. Even though the six rows agree with the checker’s prediction, the many-to-one check fails and no R25 handoff is produced. With the corrected lookup, three pairs reach the existing runner and descriptive summary. The test links the original fixture and decision bytes, serialized join tables and worklist, prepared bytes, and execution and analysis revisions by SHA-256.

This example checks one fixed transformation and a descriptive denominator. The join checker checks supplied counts, not row contents, and digests identify bytes, not the origin or approval of the decisions. This example does not validate real data, demonstrate absence of leakage, or support inference.

## Additional local fixture replays

See the [synthetic data preparation fixture index](references.md#synthetic-fixture-index) for workflow-specific checks and known gaps.

## Additional held-record replays

- [held event window](references.md#held-event-window)

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
