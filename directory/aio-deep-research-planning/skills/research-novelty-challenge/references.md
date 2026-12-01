# research-novelty-challenge references

Worked examples and method guides for the research-novelty-challenge skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="claim-level-novelty-ledger"></a>

## Claim-level novelty challenge ledger

Use this companion when a single counterexample handoff is too narrow: compare several local sources, retain separate search coverage for each claim, and record how the gap decision changes after an update. The checker does not retrieve literature, establish novelty, or infer overlap from prose. It applies rules to comparisons and provenance judgments already recorded by reviewers.

### Record a snapshot

Import `buildNoveltyLedger` from [the local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-novelty-challenge/scripts/check-claim-level-novelty-ledger.mjs). Pass `{ asOf, claims }` as a JavaScript object. Dates are ISO calendar dates (`YYYY-MM-DD`); each list admits at most 32 entries.

- **Claim:** `id`, exact `text`, `revisionSha256`, `primaryReviewer`, `gapCriterion`, and `snapshots`. State the criterion before assessing evidence. Use a new ledger entry for a materially revised claim.
- **Snapshot:** `search`, `comparisons`, and `secondReview` (explicitly `null` if absent). Keep earlier snapshots and append updates in completion-date order. Give each search its own ID, and do not reuse an ID for amended evidence or coverage.
- **Search:** `id`, inclusive publication dates `from` and `through`, `completedOn`, `queries`, and `exceptions` (strings). For each query record `query`, `status` (`completed` or `failed`), and a `reason` for failures. A failure or exception makes coverage `limited`; `no-recorded-exceptions` does not imply exhaustion.
- **Comparison:** `source` (`id`, `publishedOn`, `locator`, exact `passage`, `revisionSha256`), `axes` (`task`, `mechanism`, and `evaluation`, each `match`, `different`, or `unknown`), a `basis`, `datasetIds`, `meetsGapCriterion` (boolean), and `corroborates` (earlier source ID or `null`). Include the earlier record in the same snapshot when asserting corroboration. Use canonical IDs for underlying datasets; use an empty list when their identity is unknown.
- **Second review:** `reviewer`, `reviewedOn`, `claimId`, `claimRevisionSha256`, and `searchId`. The checker expects a reviewer distinct from the primary reviewer and marks the record stale when it predates search completion or names an older search or claim revision. Reviewer IDs record an attestation; the checker does not establish reviewer independence.

Both SHA-256 fields bind the exact UTF-8 text supplied (claim or source excerpt), not an entire external document.

### Read the result

- **Proximity:** Task-only means the task matches but the mechanism and evaluation differ. Direct duplication requires recorded matches on all three axes, with the pinned passage retained. An unknown axis is not an exact match. A missing or stale second review leaves `noveltyVerdict` null even when a comparison is already recorded. A current review finding no direct match reports only that none was located, not that the contribution is novel.
- **Gap:** In this empirical pattern, a single qualifying result is not enough. Reject the exact proposed gap only when a later qualifying source explicitly corroborates an earlier qualifying source using known, non-overlapping datasets. Shared dataset IDs produce dependency records, not independent confirmation. A rejection register names the exact claim revision, search, date, closing source, and corroborated source. Assess non-dataset designs or uncertain provenance separately instead of treating separate publication IDs as independence.
- **Coverage:** Keep query failures and exceptions beside, not inside, the novelty and gap decisions. A failed query cannot erase a located counterexample or establish that a gap persists.

For example, in the bundled synthetic exercise a toy-parcel ordering report matches the task but changes both the mechanism and metric. The matching queue study undermines the novelty claim, but neither that study alone nor a reanalysis of its dataset meets the closure rule. A later independent toy-block study closes only the shelf-layout gap; the earlier open snapshot and the exact closing passage remain in the ledger.

<a id="endpoint-overlap-prior-art-and-disclosure-review"></a>

## Local novelty evidence replay

Replay the fictional paper-tile cases from the repository root:

```sh
node --test test/research-novelty-challenge/scripts/check-endpoint-overlap-prior-art-and-disclosure-review.test.mjs
```

The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-novelty-challenge/scripts/check-endpoint-overlap-prior-art-and-disclosure-review.mjs) exports four pure functions. The test file supplies worked inputs and separate original and consolidated assertions. Each dated source has a document ID, publication date, locator, passage, and SHA-256 of the exact UTF-8 passage. That digest binds the excerpt, not the full source or its eligibility. The comparison judgments are inputs; the checker does not make them from prose.

- **`auditEndpoints(endpoints)`** takes endpoint IDs, target measure keys, and local retrieval records. Record screening eligibility for retrieved excerpts and a reason for blocked records. In the replay, an eligible exact measure defeats the width absence claim, the missing fade source leaves that endpoint provisional, and bin count versus area routes to reconciliation. None is approved for design. This is an existence test, not an assessment of replication or search completeness.
- **`reviewOverlap({ asOf, sources, scenarios })`** takes dated excerpts and scenario records with source IDs, assumptions, a declared status (`plausible` or `possible`), and an observable event with a recheck date. The two fictional roadmap entries and one demo note support separate fold and color scenarios; the possible color move remains uncertain. The trigger is a dated demo note showing a color-labeled index. The checker neither forecasts an event nor monitors for it.
- **`chartPriorArt({ specification, references, alternatives })`** takes a pinned specification excerpt and alternatives with feature-specific specification locators, detail statuses, and evidence stances. An amended excerpt is checked separately at its own digest; adding specification detail does not map a prior-art feature. For each alternative, intersect document IDs across all supported features to identify single-source coverage. If every feature has support but the intersection is empty, report distributed coverage. Otherwise, preserve unmapped rows and report incomplete coverage. Contradictory wording is retained but is not positive support. Related publications remain separate documents even when they carry the same toy family ID. This chart makes no legal judgment; jurisdiction is unverified, applicability is unassessed, and specialist review remains pending.
- **`inventoryDisclosure({ disclosure, core, variants, drawing, sources, fixtureClearedIds })`** takes one pinned local disclosure, core and dependent feature IDs, and one drawing with source links per element. Check variant dependencies and drawing sources separately. The insert remains open because the pocket is undefined, and the pocket sketch label remains open because its source is absent. By default the local handoff candidate list is empty. The fixture-only clearance list can admit IDs for resolved items with cleared dependencies or drawing evidence; it never emits passages in the candidate list or establishes permission. The full inventory stays local, and external disclosure is not authorized by this checker.

<a id="local-novelty-evidence-records"></a>

## Local novelty evidence records

Run the shared fictional paper-tab fixture from the source checkout root:

```sh
node --test test/research-novelty-challenge/local-novelty-evidence-records.test.mjs
```

The companion module `scripts/check-local-novelty-evidence-records.mjs` takes supplied records only. It does not retrieve documents, infer judgments from prose, or establish completeness. A passage pin is SHA-256 of the exact UTF-8 passage, not a digest of the whole document. Keep source access and evidence locators explicit. The checkout fixture supplies examples of each input shape.

### Contributions and revisions

- `reviewContributions({ asOf, claims, citations, comparisons })` extends the claim ledger with canonical work IDs, declared earlier/concurrent timing, separate overlap and delta, and a distinct identification concern. Only full-text comparisons with a pinned passage are classified by the existing ledger; abstract-only and unavailable comparisons retain unknown overlap. A located earlier duplicate can support a proposed narrowing of the affected revision, not an applied change. The TSV escapes backslashes, tabs and newlines. Three citations to two works leave a one-work shortfall; an absent second judgment is unperformed, not agreement. A current synthetic receipt is not proof that an actual reviewer was independent.
- `compareCandidateReceipts(candidates)` checks the candidate ID, ordered scope tuple (`question`, `population`, `mechanism`, `evaluation`), closest-work ID, passage pin and locator. A material pivot requires a fresh comparison. If the closest work is inaccessible, the comparison stays unverified. A receipt from the original author is not independent; different labels do not prove independence. None of the receipt states confers a novelty verdict.

### Local disclosure and patent evidence

- `mapDisclosure(input)` extends the local inventory with explicit embodiment-to-feature and figure-label links. List needed features in `core`, optional features with their `requires` in `variants`, then give each embodiment `featureIds` and `labelIds`. Drawing elements record `featureId`, optional `dependencyIds`, a locator and a source ID. Missing dependencies and unsourced labels are distinct findings. `fixtureClearedIds` tests an ID-only filter for resolved items and cleared dependencies, not permission; without it there are no candidates. The complete record stays local and external disclosure remains unauthorized.
- `registerWithUnresolvedPriority(input, unresolved)` runs the existing patent register on resolved publications and preserves ambiguous typed IDs with the reason and pinned export passage outside the resolved counts. Title is not a grouping key. The existing numbered-claim map is exercised unchanged: record matches against an exact typed publication and claim number, and leave unmatched rows unresolved. Classification gaps and directed patent-to-paper references remain visible. No legal applicability or clearance is assessed.

### Gap and positioning review

- `assessGapOptions(options)` records a scope, target measure, search trace or index limitation, the evidence that could narrow the gap, and observations grouped by role. An eligible, located exact counterexample closes an absence claim, not a replication requirement; incompatible measures route to reconciliation. Keep an incomplete coverage cell separate from positive evidence of a measurement need. Abstract-only observations have lower confidence and cannot close a gap. `rankGapEntries(options)` counts distinct supplied validation datasets alongside publication volume and ranks remaining entries by that dataset count. Distinct IDs do not by themselves establish independent validation.
- `reviewPositioning(input)` compares supplied rendered citation keys with the bibliography and keeps a missing comparator separate from a bad key. Record both exact locators, each comparator's contribution and the include/exclude rationale. A narrowing proposal must name the new scope and how it would reconcile the introduction; the review requires at least two located, included counterexamples for that proposal. It does not edit the draft or establish a new gap.

<a id="local-patent-evidence-register"></a>

## Replay a local patent evidence register

Use the [local checker module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-novelty-challenge/scripts/check-local-patent-evidence-register.mjs) to organize a supplied export before comparing it against a novelty claim. The module does not retrieve, search, or verify external sources. From a source checkout root, run the fictional shelf-label replays with:

```sh
node --test test/research-novelty-challenge/local-patent-evidence-register.test.mjs
```

### Record the export and its limits

Pass `buildPatentRegister({ asOf, records, coverage, citations })` a report date and the export rows. Dates use `YYYY-MM-DD`. Each evidence object has `sourceId`, `locator`, `excerpt`, and `revisionSha256` (SHA-256 of the exact UTF-8 excerpt, not the whole register). For a recorded classification, assignee, or dispute, wrap this as `{ value, evidence }`.

- Use the supplied `familyId`. Each publication has `type` (`design` or `utility`), `jurisdiction`, `publicationId`, and `title`. Its ID is `type:jurisdiction:publicationId`. For example, `utility:AX:S17` and `utility:BY:S17` can be members of `priority-17`; a same-title `design:AX:S17` can stay in `priority-99`. The title is never a grouping key.
- Supply `status: { capturedOn, value, evidence }`, `classifications`, `assignees`, and `claims: [{ number, evidence }]` separately for each publication. An optional `ownershipDispute` records the dispute, not the owner. Use empty lists when there are no supplied observations of a kind.
- `coverage` has independent `register`, `classification`, and `nonPatentIndex` observations. Each has `state` (`incomplete` or `no-gap-recorded`), `reason`, and `evidence`; `register` also has `from` and `through`. `no-gap-recorded` does not imply complete coverage.
- A citation has `{ from, paperId, evidence }`. `from` is the citing publication's typed ID. The paper is a directed reference target, not a family member. Use `paperId: null` to preserve an unresolved reference and its original pinpoint.

### Keep boundaries and unmatched features visible

`replayClassification({ rootId, classes, neighborIds })` walks the supplied subtree in depth-first order, with siblings in export order. Each class row has `id`, `parentId` (`null` for a top-level class), `evidence`, and `records: [{ id, eligible, evidence }]`. List known boundary neighbors separately. The replay exposes supplied eligible records in excluded neighbors; it neither chooses neighbors nor judges eligibility.

`buildPatentClaimMap(input, features)` takes the register input and feature rows of the form `{ id, matches: [{ memberId, claimNumber }] }`. It attaches the exact claim evidence to each recorded match. An empty `matches` list leaves the feature unresolved; the checker does not decide whether claim text covers a feature.

Keep image search unperformed, ownership unresolved, and applicability unreviewed. Dated status, recorded assignee, and claim evidence do not establish legal scope or freedom to operate. The fictional replays do not substitute for external evidence or human review.

<a id="revision-bound-novelty-evidence"></a>

## Revision-bound novelty evidence

Replay the fictional shelf-layout cases from the checkout root:

```sh
node --test test/research-novelty-challenge/revision-bound-novelty-evidence.test.mjs
```

The [local module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-novelty-challenge/scripts/check-revision-bound-novelty-evidence.mjs) checks supplied records only. It neither searches a corpus nor authenticates reviewers. A checked shortlist entry is not a verified novelty finding.

### Closest work for each leader

Pass `replayClosestWork({ asOf, leaders })` one record per leading option. Record its `id`, exact `claim`, `population`, `originalAuthor`, `primaryReviewer`, and `gapCriterion`. For an `access: 'available'` option, provide the exact search (including a local `corpus` name) and at least one comparison in the [claim ledger format](#claim-level-novelty-ledger). Keep the literal queries, publication window, completion date, failures, and exceptions. For an `access: 'blocked'` option use a `blockedReason`, `search: null`, `comparisons: []`, and `receipt: null`; it will stay unverified and out of `checkedIds`.

Leave `receipt: null` if no declaration is available. Otherwise use `reviewer`, `claimId`, `claimRevisionSha256`, `searchId`, `reviewedOn`, and `checkSha256` from the scope reviewed. Copy pins from that scope, not a later replay. The revision pin covers the exact JSON serialization of `[claim, population]`; the check pin covers the exact JSON serialization of the validated search and comparison findings. Use the same field order when replaying; these pins are not external document digests. A declaration naming the original author or primary reviewer is not independent even if it claims otherwise. A stale pin or search scope does not carry forward. A current declaration is still unauthenticated. All replays leave novelty provisional.

### Technical comparison and internal handoff

Pass `preparePriorArtReview` a `chartInput` in the [prior-art chart format](#endpoint-overlap-prior-art-and-disclosure-review). Map each feature to a supplied dated reference and exact passage locator; use an empty evidence list for an unmapped feature. `earlierThan` is an exclusive date cutoff for this replay, not a determination of a legal priority date. Use a newly pinned specification excerpt when features change. Do not carry coverage over from the earlier specification.

The chart distinguishes features supported across several publications from features covered together in a single publication. Leave any unmapped feature open. A `disagreement` identifies `alternativeId`, `featureId`, and a `question`; the handoff retains it as pending with a `jurisdictionQuestion` for specialist review. For the sensitive abstract, supply an exact `passage`, its `locator`, and the passage `revisionSha256`. The handoff returns the locator and pin but not the abstract text; `internal-review-pending` records the destination, not a delivered or authorized transfer. No legal conclusion follows from the chart.

For related publications, reuse `buildPatentRegister` in the [local evidence register](#local-patent-evidence-register). Count the supplied family once for this source grouping while retaining each member's jurisdiction, captured date, status, and pinpoint. Do not combine separate members into a single-reference match or use conflicting status observations as a legal conclusion. No human or specialist review is performed by the fixture.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Claim-level novelty challenge ledger](#claim-level-novelty-ledger)
- [Local novelty evidence replay](#endpoint-overlap-prior-art-and-disclosure-review)
- [Replay a local patent evidence register](#local-patent-evidence-register)
- [Local novelty evidence records](#local-novelty-evidence-records)
- [Revision-bound novelty evidence](#revision-bound-novelty-evidence)
