# Held dated channel signals

Use the [local replay helper](../scripts/check-concept-grid-discovery-and-channel-signal-replay.mjs) to summarize recorded channel snapshots without inferring a trend. This replay uses synthetic records; it does not observe live channels.

## Observed channel shares

Pass the planned channels and at most one dated snapshot per channel to `signalLedger`. For each observed channel, retain the date, match count, and denominator. Compute the share as `matches / denominator` within that channel only. The denominator must be a positive integer, and the match count must be an integer between zero and the denominator. A planned channel with no snapshot is unobserved: it has no date, denominator, or share. It is not a measured zero.

| Channel | Held snapshot date | Matches / denominator | Share |
| --- | --- | --- | --- |
| Noticeboard | 2026-02-02 | 4 / 20 | 20% |
| Bulletin | 2026-02-03 | 5 / 100 | 5% |
| Gazette | Unobserved | Unknown | Unknown |

These are separate cross-channel observations, not a change between dates. They do not establish a comparable time series.

## Keep the post and event separate

Pass an optional isolated post and dated event separately from the snapshots. In the fixture, the isolated bulletin post is held outside both denominators and marked `includedInRates: false`. The nearby reading-room opening is retained as context, not added to the counts. Its timing does not establish causation.

From the checkout root, run `node --test test/research-scholarly-search/concept-grid-discovery-and-channel-signal-replay.test.mjs` to replay the synthetic snapshots, missing channel, outlier, and event cases.
