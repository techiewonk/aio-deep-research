# Replay a held watchlist and review metrics offline

These replays complement the correction handoff. Use fictional, held inputs and keep each source record alongside the result so its `ref` can be traced. From the checkout root, run the watchlist and metric tests with `node --test test/research-post-publication-monitoring/scripts/check-held-watchlist-and-metric-periods.test.mjs`, or run both suites:

```sh
node --test test/research-post-publication-monitoring/scripts/check-held-watchlist-and-metric-periods.test.mjs test/research-post-publication-monitoring/held-attention-ledgers-and-correction-routing.test.mjs
```

[`check-held-watchlist-and-metric-periods.mjs`](../scripts/check-held-watchlist-and-metric-periods.mjs) covers intake and frozen metric comparisons. [`scripts/check-held-attention-ledgers-and-correction-routing.mjs`](../scripts/check-held-attention-ledgers-and-correction-routing.mjs) covers the separate observation records below. These in-memory functions are not CLIs. They do not open files, collect evidence, resolve live identifiers, authenticate references, schedule checks, contact anyone, send notices, grant approval, or activate a reviewer.

## Reconstruct the watchlist

1. Keep the source list and ordered windows together. Pass them to `replayWatchlist({ sources, windows, maxAgeDays })`. A window has a UTC calendar date `reviewOn`, at most one snapshot per configured source, and optional `screened` identifiers for dispositions recorded by the end of that window. Resume by replaying the held windows with new ones appended; keep the old rows unchanged.
2. A complete or capped snapshot supplies `source`, `status`, `observedOn`, `query` (the exact query-revision key), `cursor`, `ref` (a pointer to the held export), and `items` as `{ id, route }`. Keep each seed DOI, query or feed route distinct. Include a version in an explicit `preprint:` ID when supplied; flag it for reconciliation rather than merging it with a DOI. The exercise recognizes bare DOIs and `https://doi.org/` DOIs in a restricted synthetic character set.
3. Read `reports` before interpreting the queue. Missing, failed, partial, future or stale observations are unavailable and do not advance a cursor or replace a baseline. Freshness is measured in whole days, inclusive of `maxAgeDays`. A fresh empty result is not an unavailable result: missing coverage is not evidence of absence. The first usable observation or a query revision starts a baseline; a revision retains the previous usable coverage record. Other changes compare the set of returned IDs and the coverage mode, not the full literature. In particular, disappearance from a capped set is not a removal, and reappearance does not make an item new.
4. Use `queue` for unscreened items and `items` for first-seen dates and all distinct source/route/export tuples. `newScreening` shows first intake in each window, even if the item was screened by the end of that window. Leave missing observations and version reconciliation unresolved until there is evidence to review.

## Review three frozen metric periods

Pass chronologically ordered, non-overlapping `{ start, end, rows }` periods to `reviewMetricSeries({ periods, thresholdBps, reviewer, overlapRef })`. Use inclusive UTC dates and two rows for the same two sources in each period. Each row names its `source`, held export `ref`, `metric`, denominator `population`, `attributionDays`, and integer `numerator` and `denominator` for a rate. `overlapRef` points to the held observation of unresolved overlap; the checker does not estimate it.

Read `coverageIssues` first. Different attribution windows and unresolved overlap keep the source totals separate. Compare each later observation only to its own source's first period and only if period length, attribution window, metric, and denominator (population and count) match. A changed population definition blocks comparison even if the denominator count is unchanged or the raw counts differ sharply. Only a comparable absolute rate difference strictly greater than the basis-point threshold produces a proposed-only entry for the named reviewer. The output does not pool trends or infer causation. A proposed review is a local record, not delivery or authority to act.

## Review one queue snapshot

Use `reviewQueueCapacity(rows, reviewer)` for one snapshot, not a three-period series. Each row carries the `queue`, `ref`, nonnegative integer `load`, positive integer `capacity` (or `null`), and `thresholdBps`. Supply loads and capacities measured in the same units over the same interval across queues. The helper ranks known load-to-capacity ratios, proposes review strictly above each recorded threshold, and withholds rank and review when capacity is missing. In the fixture, indexing at 9 of 10 crosses its 80% threshold; screening with unknown capacity cannot be ranked despite a higher raw load.

## Keep impact and attention observations separate

- `annualImpact(rows)` preserves `year`, `source`, `capturedOn`, `category`, `value`, and `quartile`. Supply the missing year explicitly with a `source` pointing to the coverage note and the four measurement fields set to `null`. Keep the later category and quartile as reported; do not interpolate or use the change to infer review quality.
- `attentionLedger(rows)` accepts `work` (a restricted DOI or DOI URL), `kind` (`mention`, `citation`, `usage`, or `correction`), `source`, `ref`, `capturedOn`, and `coverage` (an inclusive `{start, end}` date range or `null`). Provide `eventId` and `eventOn` for event rows; repeated events from the same source collapse by event ID while distinct capture receipts survive. Corrections stay on a separate notice-review route.
- For count snapshots, omit the event fields and supply `availability` with `value`: `measured` allows zero; `unavailable` and `suppressed` require `null`. The same source, canonical DOI, kind, capture date, and scope identify a repeat snapshot, not another count to add. Conflicting repeats are rejected. A null coverage window is flagged as unknown scope: do not compare it with the 30-day feed as if they shared a denominator. Do not combine categories into a composite impact score.

## Triage a discovery grid and prepare a private digest

- `discoveryLedger({ work, questions, surfaces, dates, captures })` lays out two fixed questions, two fixture surfaces, and two dates. Each capture supplies the grid keys (`question`, `surface`, `capturedOn`), `ref`, `mentioned`, `citations` (DOIs), and `proxies` (labels). Classify mentions, exact citations of the target, and proxies independently. A missed capture leaves all three fields unknown; an observed capture with no qualifying signals is different. Neither establishes a causal effect or discovery beyond the supplied captures.
- `draftPrivateDigest({ start, end, audience, records })` keeps only supplied `source-confirmed` updates whose event and capture fall within the inclusive window. Records name the `work`, `eventOn`, `capturedOn`, `status`, `sourceRef`, and `note`; give each update a distinct source locator. Duplicate leads do not become confirmations, repeated confirmed rows cite their locator once, and stale updates are omitted. The status is `private-draft`; the function neither verifies a confirmation nor distributes the draft.

## Preserve conflicting assertions

`classificationReceipt({ record, release, assertions })` retains each supplied `source`, `ref`, `reviewLevel`, and `classification` under the supplied release identifier. The fixture uses a wholly fictional variant label with no sequence. The output reports disagreement without selecting any clinical classification or giving a recommendation.

## Reopen only correction-dependent claims

`reviewWatchlistDelta({ studies, claims, correction })` is separate from watchlist intake. It takes declared `{study, aliases}` groups and claim rows with `{claim, paths}`; each path carries `work` and `ref`. A dated correction `{work, ref, observedOn}` reopens only claims with a path to that study. Keep unaffected paths even on a reopened claim. Several aliases of the same study contribute one tracked study, not several independent corroborations. Distinct study IDs also do not prove independence.
