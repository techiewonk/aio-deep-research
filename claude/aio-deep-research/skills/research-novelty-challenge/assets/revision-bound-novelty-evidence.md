# Revision-bound novelty evidence

Replay the fictional shelf-layout cases from the checkout root:

```sh
node --test test/research-novelty-challenge/revision-bound-novelty-evidence.test.mjs
```

The [local module](../scripts/check-revision-bound-novelty-evidence.mjs) checks supplied records only. It neither searches a corpus nor authenticates reviewers. A checked shortlist entry is not a verified novelty finding.

## Closest work for each leader

Pass `replayClosestWork({ asOf, leaders })` one record per leading option. Record its `id`, exact `claim`, `population`, `originalAuthor`, `primaryReviewer`, and `gapCriterion`. For an `access: 'available'` option, provide the exact search (including a local `corpus` name) and at least one comparison in the [claim ledger format](claim-level-novelty-ledger.md). Keep the literal queries, publication window, completion date, failures, and exceptions. For an `access: 'blocked'` option use a `blockedReason`, `search: null`, `comparisons: []`, and `receipt: null`; it will stay unverified and out of `checkedIds`.

Leave `receipt: null` if no declaration is available. Otherwise use `reviewer`, `claimId`, `claimRevisionSha256`, `searchId`, `reviewedOn`, and `checkSha256` from the scope reviewed. Copy pins from that scope, not a later replay. The revision pin covers the exact JSON serialization of `[claim, population]`; the check pin covers the exact JSON serialization of the validated search and comparison findings. Use the same field order when replaying; these pins are not external document digests. A declaration naming the original author or primary reviewer is not independent even if it claims otherwise. A stale pin or search scope does not carry forward. A current declaration is still unauthenticated. All replays leave novelty provisional.

## Technical comparison and internal handoff

Pass `preparePriorArtReview` a `chartInput` in the [prior-art chart format](endpoint-overlap-prior-art-and-disclosure-review.md). Map each feature to a supplied dated reference and exact passage locator; use an empty evidence list for an unmapped feature. `earlierThan` is an exclusive date cutoff for this replay, not a determination of a legal priority date. Use a newly pinned specification excerpt when features change. Do not carry coverage over from the earlier specification.

The chart distinguishes features supported across several publications from features covered together in a single publication. Leave any unmapped feature open. A `disagreement` identifies `alternativeId`, `featureId`, and a `question`; the handoff retains it as pending with a `jurisdictionQuestion` for specialist review. For the sensitive abstract, supply an exact `passage`, its `locator`, and the passage `revisionSha256`. The handoff returns the locator and pin but not the abstract text; `internal-review-pending` records the destination, not a delivered or authorized transfer. No legal conclusion follows from the chart.

For related publications, reuse `buildPatentRegister` in the [local evidence register](local-patent-evidence-register.md). Count the supplied family once for this source grouping while retaining each member's jurisdiction, captured date, status, and pinpoint. Do not combine separate members into a single-reference match or use conflicting status observations as a legal conclusion. No human or specialist review is performed by the fixture.
