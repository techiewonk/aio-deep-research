# Econometric and computational manuscript review

Use this local profile when the manuscript's headline goes beyond its design or evaluation. Start with an exact draft revision and the supplied analysis outputs, design notes, and venue constraints. Keep observations, missing comparisons, and decisions separate. An open finding needs a locus, a consequence, and an observable next check.

## Econometric review

1. Trace the estimating equation to the reported table. Reconcile indices, legends, and units; separately record omitted identifying assumptions and the consequence for the estimand. Put identification or inference blockers ahead of notation fixes.
2. Compare the unit of assignment with the level used for uncertainty. Record numerical reproduction separately from any causal assessment. Retain the estimate and replay locators alongside the pre-trend diagnostic; neither numerical agreement nor one lead alone establishes identification.
3. Record mock desk fit separately from the referee's measurement and identification checks. Show what would change a conditional internal recommendation. A fit decision is not a scientific clearance or a venue decision.
4. Trace the mechanism and sensitivity arguments to separate exact outputs. An exploratory association does not establish mediation; a sign reversal bounds the directional claim to the specification that produced it.

In the fictional district library pilot, the four-cell contrast yields 4 as reported in Table 2, while the lead in Fig. 1 is adverse and school assignment is paired with student-level uncertainty. The causal interpretation remains unsupported. The mock desk finds topical fit; measurement and first-stage concerns independently require revision.

## Computational review

Bind each headline claim to the exact table and the conditions actually reported there. Distinguish end-to-end matched-workload evidence, a scale sweep (vary resources), a load sweep (vary offered load at fixed resources), and an ablation (vary one design factor). Do not turn a latency difference on changed request mixes into a speedup. Budget space for each required comparison under the supplied cap; keep unrun comparisons visible rather than inventing results or dropping gaps to make the plan fit.

The companion queue manuscript reports one low-load condition and one worker configuration per arm. Baseline and candidate request mixes differ. The proposed six-page plan uses four pages outside evaluation and half a page for each of the four unrun comparisons. In the supplement, the three-seed mean lacks dispersion, the ledger omits seed 17, the claimed ablation has no results, compute is unknown, and the README pointer does not identify the exact run artifacts. Record each gap against its own locator. Request a direct run-manifest/output link pinned to a revision and digest; do not infer an artifact identity from a generic pointer.

## Local replay

From the source checkout root:

```sh
node skills/research-manuscript-peer-review/scripts/check-econometric-and-computational-review.mjs
node --test test/research-manuscript-peer-review/scripts/check-econometric-and-computational-review.test.mjs
```

The replay pins `fictional-district-library-pilot-r1` and uses original synthetic records only. Tests preserve separate original and consolidated observations. The checker does not run experiments, authenticate an artifact link, verify any human decision, or assess submission readiness.
