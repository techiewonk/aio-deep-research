# Claim-level novelty challenge ledger

Use this companion when a single counterexample handoff is too narrow: compare several local sources, retain separate search coverage for each claim, and record how the gap decision changes after an update. The checker does not retrieve literature, establish novelty, or infer overlap from prose. It applies rules to comparisons and provenance judgments already recorded by reviewers.

## Record a snapshot

Import `buildNoveltyLedger` from [the local checker](../scripts/check-claim-level-novelty-ledger.mjs). Pass `{ asOf, claims }` as a JavaScript object. Dates are ISO calendar dates (`YYYY-MM-DD`); each list admits at most 32 entries.

- **Claim:** `id`, exact `text`, `revisionSha256`, `primaryReviewer`, `gapCriterion`, and `snapshots`. State the criterion before assessing evidence. Use a new ledger entry for a materially revised claim.
- **Snapshot:** `search`, `comparisons`, and `secondReview` (explicitly `null` if absent). Keep earlier snapshots and append updates in completion-date order. Give each search its own ID, and do not reuse an ID for amended evidence or coverage.
- **Search:** `id`, inclusive publication dates `from` and `through`, `completedOn`, `queries`, and `exceptions` (strings). For each query record `query`, `status` (`completed` or `failed`), and a `reason` for failures. A failure or exception makes coverage `limited`; `no-recorded-exceptions` does not imply exhaustion.
- **Comparison:** `source` (`id`, `publishedOn`, `locator`, exact `passage`, `revisionSha256`), `axes` (`task`, `mechanism`, and `evaluation`, each `match`, `different`, or `unknown`), a `basis`, `datasetIds`, `meetsGapCriterion` (boolean), and `corroborates` (earlier source ID or `null`). Include the earlier record in the same snapshot when asserting corroboration. Use canonical IDs for underlying datasets; use an empty list when their identity is unknown.
- **Second review:** `reviewer`, `reviewedOn`, `claimId`, `claimRevisionSha256`, and `searchId`. The checker expects a reviewer distinct from the primary reviewer and marks the record stale when it predates search completion or names an older search or claim revision. Reviewer IDs record an attestation; the checker does not establish reviewer independence.

Both SHA-256 fields bind the exact UTF-8 text supplied (claim or source excerpt), not an entire external document.

## Read the result

- **Proximity:** Task-only means the task matches but the mechanism and evaluation differ. Direct duplication requires recorded matches on all three axes, with the pinned passage retained. An unknown axis is not an exact match. A missing or stale second review leaves `noveltyVerdict` null even when a comparison is already recorded. A current review finding no direct match reports only that none was located, not that the contribution is novel.
- **Gap:** In this empirical pattern, a single qualifying result is not enough. Reject the exact proposed gap only when a later qualifying source explicitly corroborates an earlier qualifying source using known, non-overlapping datasets. Shared dataset IDs produce dependency records, not independent confirmation. A rejection register names the exact claim revision, search, date, closing source, and corroborated source. Assess non-dataset designs or uncertain provenance separately instead of treating separate publication IDs as independence.
- **Coverage:** Keep query failures and exceptions beside, not inside, the novelty and gap decisions. A failed query cannot erase a located counterexample or establish that a gap persists.

For example, in the bundled synthetic exercise a toy-parcel ordering report matches the task but changes both the mechanism and metric. The matching queue study undermines the novelty claim, but neither that study alone nor a reanalysis of its dataset meets the closure rule. A later independent toy-block study closes only the shelf-layout gap; the earlier open snapshot and the exact closing passage remain in the ledger.
