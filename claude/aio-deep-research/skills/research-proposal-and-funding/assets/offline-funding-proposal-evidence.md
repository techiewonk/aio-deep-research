# Offline funding proposal checks

Use these checks alongside the call requirements and budget crosswalk. They operate on supplied snapshots only. The paper-indexing examples, excerpts, award identifiers, DOI strings and replay receipts are fictional. A result recorded in the exercise is not an observation of real participants, funding or sponsor requirements.

## Biosketch and review trail

1. From the supplied dated call, record its revision, required sections and clause locators. Map each CV contribution to its intended section and keep publication evidence separate from the CV claims. Flag unsupported entries rather than filling them in. The example maps `c-map` to §3(a) and `c-index` to §3(b); `P2` has no bibliography receipt. Form `r1` targets the wrong call revision. Replacing it does not verify which rules are current or establish submission readiness.
2. For each aim record the rubric revision, clause and review question, the located evidence and what it can support, a measurable criterion, and a fallback for high risk. The second aim has exploratory notes but initially no transfer metric. In the high-risk variant, restrict the draft to the first example set if transfer is not established; the fallback does not resolve the panel concern.
3. Keep the original finding alongside each revision. Recheck against the same aim and rubric clause. In the exercise, `Q1` closes on the new located replay against its criterion. `Q2` remains open when the evidence and outcome are unchanged, the criterion is missing, or the only new item is a plan. The sample `3/3` is unobserved.

## Sources, plans and table shells

Give each proposed test a distinct ID. Attach the exact source revision and locator, describe what the excerpt or pilot actually reports, and state what the proposed test would distinguish. Paper A (r1 p. 4 ¶2) and Paper B (r3 p. 7 Table 2 row 3) motivate varying label length at fixed folder order; their associations do not establish a mechanism. The pilot log (r2 lines 11–14) motivates a frozen-file replay, not a causal claim. For pre-existing batch differences, plan a dummy-date falsification; for folder-order confounding, vary label length without changing order. Both tests are unperformed. Mark every illustrative shell cell unobserved, including a dummy-date difference of zero.

## Award reconciliation and trend backtest

- Count distinct award IDs and confirmed DOI strings separately. Keep duplicate source rows as provenance and each supported award–DOI edge. Three supplied rows collapse to two awards; one normalized DOI links to both. Keep the ambiguous DOI in the unresolved list, outside confirmed totals. A confirmed link here means the supplied snapshot marks it confirmed and includes a locator; the checker does not authenticate it.
- Pin the award export revision, topic and five-year window. Require one located coverage receipt per year; a covered year with no awards counts as zero, but an uncovered year is unknown even if it has some rows. Withhold year five from fitting: use the mean annual change in the first four years for a one-step extrapolation (floor at zero), and compare absolute error with carrying forward the last training count. The mock counts `0, 2, 4, 6, 8` yield errors `0` and `2`. A gap in training or holdout suppresses the entire backtest rather than filling it with zeros. A single fictional holdout is not evidence of future forecast performance.

From the source checkout root with Node.js 22+, run the focused checks:

```sh
node --test test/research-proposal-and-funding/scripts/check-offline-funding-proposal-evidence.test.mjs
```

The companion module exports `biosketchPreflight`, `mapAims`, `reviewFinding`, `proposalTestPlan`, `reconcileAwards`, and `backtestAwardTrend`. These are bounded snapshot checks, not an application validator, source authentication service or submission workflow.
