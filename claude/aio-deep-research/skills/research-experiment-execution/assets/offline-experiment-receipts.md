# Offline experiment receipt checks

Use these checks when reviewing held records before comparing runs or handing off a draft claim. The inputs are fictional worksheet, desk-queue and other toy records. These checks do not grant permission, inspect a provider, run native simulation, or establish scientific support. A reference in a fixture identifies supplied data; the checker does not authenticate it.

From the repository checkout with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/offline-experiment-receipts.test.mjs
```

The local helper is `skills/research-experiment-execution/scripts/check-offline-experiment-receipts.mjs`. Its inputs are ordinary JavaScript records; only lifecycle return contents use a `Map`.

## Freeze the comparison and preserve its attempts

- **Bounded comparison:** Give `reviewBounded(plan, baseline, attempts)` a two-attempt one-factor plan and baseline using the [existing ledger shape](capped-one-factor-result-ledger.md). Pin a matching `target`, `metric`, `evaluator` and `direction` (`min` or `max`); the baseline also needs a finite `value` and a `fixtureCheckRef`. A missing check reference or a reversed direction blocks review before the ledger handles the attempts. The evaluator-mismatched attempt and the failure both spend a slot. Neither displaces the baseline.
- **Parameter grid:** Give `summarizeGrid(plan, captures)` the [existing campaign records](campaign-replay-and-attempt-retrospective.md). Preserve the original candidate ID, failure reason, and duplicate-to-original link. Aggregate only unique completed observations that passed the comparison-key check. Zero is a score; an empty eligible set has a null mean.
- **Allocation and follow-up:** `allocationFollowUp(plan, allocation, followUp)` expects a pinned seed, exact A/B counts, metric and two different windows. Count the held allocation rows by assigned arm, not by outcome. If the counts differ, block causal interpretation. Compare the holdout's supplied numeric `observed` and `reference` for the same metric in the follow-up window only. Its roster must not overlap the allocation roster. Report drift as a descriptive difference; it does not rescue the blocked comparison or establish persistent effects.

## Reconcile a computational schedule or handoff

- **Shards:** Give `reconcileShards` frozen inert `modelText` and `configText`, a shard manifest of item IDs, and ordered attempt rows. Each attempt must match both UTF-8 SHA-256 digests. A retry names the immediately preceding failed attempt for the same shard. A failure has no terminal items; a completed shard accounts for all its assigned items, including explicit rejections with reasons. Missing items keep the receipt incomplete, and duplicate terminal IDs are invalid.
- **Queue:** `singleDeskQueue` is a one-server arithmetic fixture. Supply integer arrival and service times, a unit, a seed for schedule provenance, and the declared order for ties. The replay does not randomize arrivals. For two arrivals at minute zero with one minute of service each, the first waits zero minutes and the second waits one.
- **Checkpoint plan:** `checkpointReview` checks integer step boundaries and event times on the same axis. An event strictly between consecutive boundaries is crossed; a boundary event is not. With one save every `saveEvery` completed steps, estimate overhead as the number of saves times the declared per-save cost. Report event and budget blockers separately. Passing this preflight does not verify comparability.
- **Repeat precision:** In `replicatePrecision`, keep each declared scenario slot, its seed, and its valid, failed, or missing status. For binary outcomes use only the count `n` of valid repeats as the denominator for the rate and the plug-in Monte Carlo standard error `sqrt(rate * (1 - rate) / n)`. Leave precision absent when `n < 2`; do not substitute the planned slot count. Missing repeats remain missing on replay.
- **Instrument receipt:** Use the [existing RC receipt checker](synthetic-experiment-records.md). The receipt does not establish that a netlist was loaded.

## Keep lineage and open decisions visible

- **Completeness:** `completenessReview` matches the named output and its run ID to the template's run record. The template lists field IDs and which permit `not-applicable`; a reason is mandatory for that status. Keep missing deviation disposition separate from both a wrong output link and an accepted N/A.
- **Lifecycle:** `reviewLifecycle` reuses the [offline return reconciliation](declared-job-return-and-failure-mitigation.md). Keep the allocation ID, owner reference and declared budget linked to the snapshots. A final billing declaration (including zero) is not independently verified cost, and an ambiguous teardown does not prove cleanup. Keep both open pending independent evidence. No polling, verification of a real allocation, or resource change occurs here.
- **Iteration and rivals:** `reviewIteration` retains baseline log and result links, the proposed revision, its design amendment reference, the ablation revision, and the ordering of result and threshold-edit timestamps. Keep outdated ablations and post-result thresholds visible at the linked claim; require an amended design rather than treating the claim as confirmatory. `reviewTrials(parent, earlier, additions)` retains parent-linked failures, nulls and rejections on resume. Development-only or combined gains cannot supply confirmatory single-factor evidence. A clean candidate is only ready for independent review.
- **Cross-run registry:** `reviewPinnedHistories(capture, query)` extends the [existing local registry](local-multi-run-registry.md) with `historyPins` (history `id`, `protocol`, and checkpoint digests `byStep`) and `checkpoints` (run `id` and expected digests `byStep`). Query by protocol and split; retain the original history and run digests. Evaluation links still resolve by model digest and an orphan stays unresolved. Equal steps do not repair a split or checkpoint mismatch.

**Containment remains open.** This replay neither executes third-party code nor checks enforced egress or storage controls. Supplied fictional records cannot establish isolation or authorize execution.
