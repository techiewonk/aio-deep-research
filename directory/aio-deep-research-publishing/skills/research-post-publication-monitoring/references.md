# research-post-publication-monitoring references

Worked examples and method guides for the research-post-publication-monitoring skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="artifact-maintenance-and-coverage-ledgers"></a>

## Replay a held stewardship portfolio

From the checkout root, replay the shared fictional fixture:

```sh
node --test test/research-post-publication-monitoring/scripts/check-artifact-maintenance-and-coverage-ledgers.test.mjs
```

The local module `scripts/check-artifact-maintenance-and-coverage-ledgers.mjs` exports five pure projections. Supply held records and keep them alongside each output so tags, revisions, dates and `ref` locators remain auditable. The projections do not authenticate evidence, discover missing sources, perform checks against a live service, or issue notices.

### Prioritize artifact upkeep

Pass `maintenanceQueue` the canonical `outputs`, their dated `findings`, and `asOf`. Each finding names the artifact and current revision, defect, impact, evidence locator, observation date, owner, check date, closure test and next revision. Choose the impact from the evidenced downstream consequence: `downstream-breaking`, `material`, then `cosmetic`. Within one impact band, the oldest observation comes first; identity breaks ties. Record shared copies using the same canonical artifact and revision. Repeated findings collapse, but different defects do not. An explicit shared `overlap` label on distinct supplements makes consolidation a recommendation; keep separate closure tests even if the artifacts are later combined. Other rows recommend refresh. All checks stay pending. In the fixture the broken appendix pointer takes priority over the obsolete citation and stale label even though both observations are older.

### Reconcile repository observations

Pass `repositoryLedger` two tagged snapshots with `items` and `coverage`, plus a separate `reports` list. An item carries a repository key, kind (`issue`, `pr`, `release`), display number, state and locator; comments carry a stable ID, locator and confirmation flag. Use distinct kinds even when the display numbers match. Identical observations collapse within a snapshot; conflicting repeats are rejected. The report shows state changes and newly confirmed comments with locators; merely replacing a snapshot locator does not establish a change. Items missing in the later snapshot are not inferred removed. Supply `unavailable` scope records with their locator. Enter an unverified report with its own scope, evidence locator, owner, dated next check and any scope gap (`null` if none recorded). The plain-text report keeps it separate from releases and confirmed changes.

### Map rule changes to exact revisions

Pass `requirementRecord` held `rules`, `revisions`, `checks`, and an `asOf` date. Each rule pins its notice, announcement and effective dates, artifact kind, submission class and planned mitigation. Match the kind and submission class exactly, then exclude revisions whose planned submission is before the effective date. Keep owners and actions on the affected revisions, including those affected by an announced but not yet binding rule. A verification needs a passing, pinned check for that rule, artifact and revision between the effective and as-of dates inclusive. Use the latest eligible date; conflicting outcomes on that date cannot verify closure. Reopen a recorded closure claim that lacks qualifying support. These labels refer only to the supplied exercise records, not institutional interpretation or actual compliance.

### Separate outage, recovery and lost coverage

Pass `availabilityRecord` a fixed minute grid (`startMinute`, `slotMinutes`, `slotCount`), a consecutive failure threshold (`outageSlots`), observed `probes`, `alerts`, and the escalation owner. Probe states are `failed`, `partial` or `healthy`. An isolated failure and partial service count as degradation. A qualifying run marks only its observed failed slots as outage; a missing sample interrupts the run and records a coverage gap. An alert receipt must name the outage onset and fall within the observed outage at or after the threshold slot. Missing evidence fails the modeled drill, not a live delivery test. A healthy probe with an exact revision and locator establishes synthetic restoration after the failed run, provided there is no intervening gap or new failed run. Report observed outage-slot minutes separately from elapsed onset-to-restoration minutes, which can include partial recovery. Only the selected fields are returned; use nonprivate fixture locators and omit diagnostic payloads.

### Draft a saved-topic change digest

Pass `literatureDigest` a saved `topic`, prior reported work-version pairs, current captures and an inclusive capture `cutoff`. Use the same canonical work ID across snapshots and a distinct version ID for each revision. Current rows name their observation date, channel and locator. The digest suppresses already reported pairs, keeps a new version with its distinct receipts, and excludes post-cutoff captures. Supply unavailable channels explicitly with a coverage locator and, if appropriate, a manual fallback proposal. Missing channel coverage is not a negative search result; a proposed fallback has not run. The output is neither a live surveillance result nor a distributed digest.

<a id="held-watchlist-and-metric-period-replay"></a>

## Replay a held watchlist and review metrics offline

These replays complement the correction handoff. Use fictional, held inputs and keep each source record alongside the result so its `ref` can be traced. From the checkout root, run the watchlist and metric tests with `node --test test/research-post-publication-monitoring/scripts/check-held-watchlist-and-metric-periods.test.mjs`, or run both suites:

```sh
node --test test/research-post-publication-monitoring/scripts/check-held-watchlist-and-metric-periods.test.mjs test/research-post-publication-monitoring/held-attention-ledgers-and-correction-routing.test.mjs
```

[`check-held-watchlist-and-metric-periods.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-post-publication-monitoring/scripts/check-held-watchlist-and-metric-periods.mjs) covers intake and frozen metric comparisons. [`scripts/check-held-attention-ledgers-and-correction-routing.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-post-publication-monitoring/scripts/check-held-attention-ledgers-and-correction-routing.mjs) covers the separate observation records below. These in-memory functions are not CLIs. They do not open files, collect evidence, resolve live identifiers, authenticate references, schedule checks, contact anyone, send notices, grant approval, or activate a reviewer.

### Reconstruct the watchlist

1. Keep the source list and ordered windows together. Pass them to `replayWatchlist({ sources, windows, maxAgeDays })`. A window has a UTC calendar date `reviewOn`, at most one snapshot per configured source, and optional `screened` identifiers for dispositions recorded by the end of that window. Resume by replaying the held windows with new ones appended; keep the old rows unchanged.
2. A complete or capped snapshot supplies `source`, `status`, `observedOn`, `query` (the exact query-revision key), `cursor`, `ref` (a pointer to the held export), and `items` as `{ id, route }`. Keep each seed DOI, query or feed route distinct. Include a version in an explicit `preprint:` ID when supplied; flag it for reconciliation rather than merging it with a DOI. The exercise recognizes bare DOIs and `https://doi.org/` DOIs in a restricted synthetic character set.
3. Read `reports` before interpreting the queue. Missing, failed, partial, future or stale observations are unavailable and do not advance a cursor or replace a baseline. Freshness is measured in whole days, inclusive of `maxAgeDays`. A fresh empty result is not an unavailable result: missing coverage is not evidence of absence. The first usable observation or a query revision starts a baseline; a revision retains the previous usable coverage record. Other changes compare the set of returned IDs and the coverage mode, not the full literature. In particular, disappearance from a capped set is not a removal, and reappearance does not make an item new.
4. Use `queue` for unscreened items and `items` for first-seen dates and all distinct source/route/export tuples. `newScreening` shows first intake in each window, even if the item was screened by the end of that window. Leave missing observations and version reconciliation unresolved until there is evidence to review.

### Review three frozen metric periods

Pass chronologically ordered, non-overlapping `{ start, end, rows }` periods to `reviewMetricSeries({ periods, thresholdBps, reviewer, overlapRef })`. Use inclusive UTC dates and two rows for the same two sources in each period. Each row names its `source`, held export `ref`, `metric`, denominator `population`, `attributionDays`, and integer `numerator` and `denominator` for a rate. `overlapRef` points to the held observation of unresolved overlap; the checker does not estimate it.

Read `coverageIssues` first. Different attribution windows and unresolved overlap keep the source totals separate. Compare each later observation only to its own source's first period and only if period length, attribution window, metric, and denominator (population and count) match. A changed population definition blocks comparison even if the denominator count is unchanged or the raw counts differ sharply. Only a comparable absolute rate difference strictly greater than the basis-point threshold produces a proposed-only entry for the named reviewer. The output does not pool trends or infer causation. A proposed review is a local record, not delivery or authority to act.

### Review one queue snapshot

Use `reviewQueueCapacity(rows, reviewer)` for one snapshot, not a three-period series. Each row carries the `queue`, `ref`, nonnegative integer `load`, positive integer `capacity` (or `null`), and `thresholdBps`. Supply loads and capacities measured in the same units over the same interval across queues. The helper ranks known load-to-capacity ratios, proposes review strictly above each recorded threshold, and withholds rank and review when capacity is missing. In the fixture, indexing at 9 of 10 crosses its 80% threshold; screening with unknown capacity cannot be ranked despite a higher raw load.

### Keep impact and attention observations separate

- `annualImpact(rows)` preserves `year`, `source`, `capturedOn`, `category`, `value`, and `quartile`. Supply the missing year explicitly with a `source` pointing to the coverage note and the four measurement fields set to `null`. Keep the later category and quartile as reported; do not interpolate or use the change to infer review quality.
- `attentionLedger(rows)` accepts `work` (a restricted DOI or DOI URL), `kind` (`mention`, `citation`, `usage`, or `correction`), `source`, `ref`, `capturedOn`, and `coverage` (an inclusive `{start, end}` date range or `null`). Provide `eventId` and `eventOn` for event rows; repeated events from the same source collapse by event ID while distinct capture receipts survive. Corrections stay on a separate notice-review route.
- For count snapshots, omit the event fields and supply `availability` with `value`: `measured` allows zero; `unavailable` and `suppressed` require `null`. The same source, canonical DOI, kind, capture date, and scope identify a repeat snapshot, not another count to add. Conflicting repeats are rejected. A null coverage window is flagged as unknown scope: do not compare it with the 30-day feed as if they shared a denominator. Do not combine categories into a composite impact score.

### Triage a discovery grid and prepare a private digest

- `discoveryLedger({ work, questions, surfaces, dates, captures })` lays out two fixed questions, two fixture surfaces, and two dates. Each capture supplies the grid keys (`question`, `surface`, `capturedOn`), `ref`, `mentioned`, `citations` (DOIs), and `proxies` (labels). Classify mentions, exact citations of the target, and proxies independently. A missed capture leaves all three fields unknown; an observed capture with no qualifying signals is different. Neither establishes a causal effect or discovery beyond the supplied captures.
- `draftPrivateDigest({ start, end, audience, records })` keeps only supplied `source-confirmed` updates whose event and capture fall within the inclusive window. Records name the `work`, `eventOn`, `capturedOn`, `status`, `sourceRef`, and `note`; give each update a distinct source locator. Duplicate leads do not become confirmations, repeated confirmed rows cite their locator once, and stale updates are omitted. The status is `private-draft`; the function neither verifies a confirmation nor distributes the draft.

### Preserve conflicting assertions

`classificationReceipt({ record, release, assertions })` retains each supplied `source`, `ref`, `reviewLevel`, and `classification` under the supplied release identifier. The fixture uses a wholly fictional variant label with no sequence. The output reports disagreement without selecting any clinical classification or giving a recommendation.

### Reopen only correction-dependent claims

`reviewWatchlistDelta({ studies, claims, correction })` is separate from watchlist intake. It takes declared `{study, aliases}` groups and claim rows with `{claim, paths}`; each path carries `work` and `ref`. A dated correction `{work, ref, observedOn}` reopens only claims with a path to that study. Keep unaffected paths even on a reopened claim. Several aliases of the same study contribute one tracked study, not several independent corroborations. Distinct study IDs also do not prove independence.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Replay a held watchlist and review metrics offline](#held-watchlist-and-metric-period-replay) (includes held post-publication observations)
- [Replay a held stewardship portfolio](#artifact-maintenance-and-coverage-ledgers)
