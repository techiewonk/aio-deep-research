# Rank failures and record the selected control

Use these offline checks to prioritize observed effects in fictional records and review a proposed control. The checker does not run the control or its retest.

## Rank the effects

Give `rankFailures(observations, plansByEffect)` one observation per effect ID. Record the measured effect and choose its `impact` and `detection` labels from the frozen scale:

| Dimension | 1 | 2 | 3 |
| --- | --- | --- | --- |
| Impact | Display only (`display`) | Mislabeled rows (`mislabeled`) | Missing rows (`lost`) |
| Detection | Obvious (`obvious`) | Found by comparison (`comparison`) | Silent in the normal workflow (`silent`) |

Multiply the two scores and rank highest first, keeping input order on ties. Silent row loss scores 9; an obvious display error scores 1. Preserve reviewer scores as part of the original observation without using them to rank. Keep causal evidence separate from hypotheses and do not merge causes across effects. An optional `Map` keyed by effect ID supplies mitigation plans for individual effects; no plan leaves the effect open.

## Select a control and review its retest

Give `planMitigation` the `affectedRows`, an integer `budget`, and `controls` with unique IDs, positive integer costs, `covers` lists, and assigned `retest` records (`id`, `owner`, `check`). Consider only affordable controls that cover at least one affected row. Choose at most one, preferring more distinct affected rows covered, then lower cost, then input order. List over-budget controls and retain uncovered rows as residual risk. For example, an affordable comparison that covers two of three rows leaves one residual row, even if a more expensive control could cover all three.

Use the last supplied retest receipt matching both the selected `controlId` and assigned retest `id`. It must declare `passed` or `failed` and include nonblank `evidence`; otherwise the retest is unverified. Only a passing receipt with no residual rows closes the effect in the fixture. Zero residual rows is a coverage result, not evidence that a retest passed or that a scientific issue is closed.

## Verify in the checkout

From the checkout root with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/scripts/check-declared-job-return-and-failure-mitigation.test.mjs
```

The ranking and mitigation cases check priorities, selection, residual rows and retest disposition on fictional records only.
