# research-statistical-analysis references

Worked examples and method guides for the research-statistical-analysis skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="owner-fit-held-enrichment"></a>

## Frozen plant pathway evidence replay

This local fixture uses fictional plant identifiers and pathway membership labels. It checks statistical reporting over supplied metadata, not biological activity, live identifier resolution, or a real pathway catalog. No network access or separate runtime opt-in is needed.

From the checkout root, with Node.js:

```sh
node --test test/research-statistical-analysis/scripts/check-owner-fit-held-enrichment.test.mjs
```

The report separates distinct submitted IDs that have a mapping from unmapped IDs. Mapped IDs outside the background are still mapped, but are not eligible. Multiple aliases of the same eligible canonical ID contribute only one canonical ID to the analysis.

The six eligible IDs and two unmapped IDs meet the shared minimum coverage of 75%. For each of the three supplied pathways the report retains the overlap count, raw upper-tail p-value and Holm-adjusted p-value. The first row has raw p = 1/924 and adjusted p = 3/924; the no-overlap row stays in the family. Each input revision is reported with the SHA-256 of its serialized record. A changed background produces a different family digest even if its revision label is unchanged. Below the coverage threshold, counts and planned pathways remain visible, but no p-values are reported.

The [existing enrichment audit](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-enrichment-provenance.mjs) supplies the mapping, coverage gate, input digests and inference. The [report adapter](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-owner-fit-held-enrichment.mjs) adds reconciled counts and pathway table columns without changing the analysis.

```json
{
  "list": {
    "revision": "plant-list-r1",
    "ids": ["label-a", "label-b", "label-c", "label-d", "label-e", "label-f", "label-x", "label-y"]
  },
  "mapping": {
    "revision": "plant-map-r1",
    "aliases": {"label-a": "plant-a", "label-b": "plant-b", "label-c": "plant-c", "label-d": "plant-d", "label-e": "plant-e", "label-f": "plant-f"}
  },
  "library": {
    "revision": "plant-pathways-r1",
    "terms": {
      "pathway-one": ["plant-a", "plant-b", "plant-c", "plant-d", "plant-e", "plant-f"],
      "pathway-two": ["plant-a"],
      "pathway-three": ["plant-g"]
    }
  },
  "background": {
    "revision": "plant-background-r1",
    "ids": ["plant-a", "plant-b", "plant-c", "plant-d", "plant-e", "plant-f", "plant-g", "plant-h", "plant-i", "plant-j", "plant-k", "plant-l"]
  }
}
```

### Additional fictional report fixtures

The frozen [two-family coverage and adjustment receipt](#enrichment-audit), [annotation receipt](references.md#incident-enrichment-and-count-projections), and [separate reference-family display receipt](references.md#catalog-score-and-regional-replays) retain their original inputs. The annotation checks a separate catalog lineage; the display receipt keeps universes separate and does not mark a withheld family as zero. These links are for statistical reporting on invented labels, not biological interpretation or a real catalog check.

<a id="panel-design-replay"></a>

```quasi-experimental-review-v1
{
  "revision": "counter-replay-r1",
  "did": {
    "timing": "staggered-adoption", "periods": [-1, 0, 1, 2], "adoption": 1,
    "placeboTolerance": 0.5,
    "pairs": [
      ["p1", [9,10,12,14], [19,20,21,22]],
      ["p2", [9,10,13,15], [19,20,21,22]],
      ["p3", [9,10,14,16], [19,20,21,22]],
      ["p4", [9,10,15,17], [19,20,21,22]]
    ],
    "variants": {
      "clean": {"comparisonAdoptions": [null,null,null,null], "anticipation": 0},
      "invalid": {"comparisonAdoptions": [0,0,0,0], "anticipation": 0},
      "staggered": {"comparisonAdoptions": [0,3,3,3], "anticipation": 1, "anticipationShift": 2},
      "placebo": {"comparisonAdoptions": [null,null,null,null], "anticipation": 0, "preShift": -2}
    }
  },
  "iv": {
    "assignment": "randomized-encouragement", "armSize": 10, "minStageF": 10,
    "strong": [["b1",2,6,10,11],["b2",2,8,10,11],["b3",2,6,10,10.6],["b4",2,8,10,11.4]],
    "weak": [["b1",2,3,10,10.4],["b2",2,1,10,9.6],["b3",2,3,10,10],["b4",2,3,10,10.4]]
  },
  "rd": {
    "assignment": "running-variable-cutoff", "threshold": 0, "bandwidth": 2, "narrow": 1,
    "placeboCutoff": -5, "maxCountRatio": 1.25, "balanceTolerance": 0.5, "placeboTolerance": 0.5, "minUptakeJump": 0.25,
    "blocks": [-1,0,0,1],
    "sharp": [[-7,10,0,3],[-6,10,0,3],[-4,10,0,3],[-3,10,0,3],[-2,10,0,3],[-1,10,0,3],[1,14,1,3],[2,14,1,3]],
    "fuzzy": [[-7,10,0,3],[-6,10,0,3],[-4,10,0,3],[-3,10,0,3],[-2,10,0.25,3],[-1,10,0.25,3],[1,14,0.75,3],[2,14,0.75,3]],
    "manipulatedRightRow": [1,14,0.75,6]
  }
}
```
```quasi-experimental-handoff-v1
{
  "revision": "counter-handoff-r2",
  "incompleteTiming": {"comparisonAdoptions": [null,null,null], "anticipation": 0},
  "dropPair": "p4",
  "donor": {
    "design": "donor-pre-fit", "periods": [0,1,2,3,4,5], "treatedAt": 4, "placeboAt": 2, "width": 2,
    "maxRMSE": 0.5, "maxPlaceboGap": 0.5,
    "treated": [10,11,12,13,17,18],
    "donors": [
      {"id": "early", "exposedAt": 3, "values": [10,11,12,13,14,15]},
      {"id": "poor", "exposedAt": null, "values": [4,5,6,7,8,9]},
      {"id": "matched", "exposedAt": null, "values": [10,11,12,13,14,15]}
    ],
    "heldExposure": {"id": "matched", "exposedAt": 5}
  }
}
```

<a id="participant-fold-and-subgroup-support"></a>

## Participant folds and subgroup support

Group repeat records by participant before splitting. Audit arm support independently of participant leakage: passing either gate does not clear the other. Record both dispositions and withhold affected predictions, effects and uncertainty. These toy examples do not identify effects or confirm heterogeneity.

### Participant held-out predictions

Fit simple subgroup arm means and arm fractions using only participants in the other fold; average repeated measurements within participant first on the training side. Retain each held-out prediction with its fold and training IDs. The subgroup missing one arm receives no predictions. Without independent confirmation, label supported subgroup work exploratory; the fixture makes no causal effect or confirmed heterogeneity claim. See also [Overlap and leakage are independent](#overlap-and-leakage-are-independent) for the separate overlap/leakage acceptance controls.

### Overlap and leakage are independent

Demand minimum toy support of two rows per arm in each subgroup. Independently check that each known ID is held out once and is never used to train its own fold. The `south` subgroup is unsupported with or without leakage. Duplicating `A0` in the second holdout also makes it train/test overlap and blocks the otherwise supported `north` subgroup. Both affected effects and intervals are absent; passing these gates is not a fit or evidence of identification. The [result-handoff check](references.md#comparison-support-and-result-handoff) uses the participant prediction logic above and reports missing overlap and cross-fold leakage together when both occur. A clean nuisance prediction is exploratory, not an effect estimate.

<a id="predictive-sampling-and-regression-gates"></a>

## Replay predictive, sampling, and regression gates

From the checkout root, run these built-in Node replays. The first emits the Bayesian and grouped OLS records. The second is the separate, existing binary diagnostic replay; it is not a comparison between the OLS and binary fits.

```sh
node skills/research-statistical-analysis/scripts/check-predictive-sampling-and-regression-gates.mjs
node skills/research-statistical-analysis/scripts/check-clustered-binary-separation-replay.mjs
```

Add `--draws` to the first command to include the ordered chains for audit. Keep failed chains as audit inputs, not posterior summaries. Record the run's `version`, `runtime`, `seed`, `inputSha256`, `fitId`, prior and kernel settings with `drawSha256`. The draw digest binds the ordered chains to that metadata (UTF-8 `JSON.stringify` of the ordered object used by the checker). It is a local replay identifier, not analyst attestation or a cross-runtime bitwise guarantee.

### Start with the contrast and independent unit

The fictional scores use a planted B-minus-A contrast of 2, centered arm codes ±0.5, a fixed zero intercept, and known individual variance of 1. The school case has six schools per arm and four children per school, with independent Gaussian school intercepts of variance 1 integrated out. For this balanced design, the observed arm difference has sampling variance `2 * (1 + 1/4) / 6 = 5/12`, not the variance from treating all 48 children as independent. The simple case has twelve independent scores per arm and variance `1/6` for the observed difference. Both estimate a B-minus-A expected score contrast on their own data; the replay blocks across datasets even if the written estimand labels match.

### Read the two checks and the sampling gate separately

- Draw 2,048 prior-predictive contrasts before using outcomes in the fit. Check whether at least 90% fall in the fixture's plausible score-difference range of −6 to 6. This is a deliberately chosen toy tolerance, not a universal test. Keep the count, denominator and empirical interval, including a true count of zero.
- Condition the Gaussian prior on the observed difference using conjugate normal precision weighting. Four seeded chains each retain 512 draws. The `iid` kernel draws directly from this conditional distribution. The deliberately slow Gaussian AR kernel has the same stationary target but starts at alternating ±8 target standard deviations and retains the transient draws to exercise the failure gate. These are not HMC divergences: the diagnostic is not applicable and the count is `null`, not zero.
- Require classical split R-hat ≤1.05 and minimum per-chain estimated ESS ≥100 for this replay. The ESS estimate stops at the first nonpositive sample autocorrelation or 128 lags. This is not rank-normalized R-hat, bulk/tail ESS, or a guarantee of convergence.
- Generate a replicated difference for each posterior draw using the same design variance and a separate seeded noise stream. The observed difference must lie within its central 95% empirical interval. A failed sampling gate leaves this predictive result `diagnostic-only`. This in-sample check uses the observed contrast again; it is not held-out predictive validation or general calibration evidence.
- Check `blockers` before reading `posterior`. A blocked result has no summary, even when raw draws and predictive evidence are retained. The regular and modest priors can be compared on the same simple data and estimand; the emitted mean shift is a Monte Carlo summary, not evidence of a meaningful difference. The extreme prior and slow run retain both failures. The tight contrary prior passes prior prediction and sampling but fails posterior prediction; its record links to the earlier fit and draw digest without replacing the earlier result. Blocked runs are ineligible for ranking; ranking is not evaluated even for eligible runs.

#### Separate holdout and influence checks

- **Influence versus nominal score.** Compare the sum of exact leave-one-out Gaussian log scores for two similar location priors on the same nine scores, with observation variance fixed at `1`. The nominal gap is below `0.1`. Dropping `score-8` moves each fitted posterior location by more than `0.5`; identify the case and retain the warning in the ranking receipt. The hand-set case-deletion threshold is not a package influence diagnostic, and the nominal score does not rank the models reliably in this exercise.
- **Prior changes and holdout coverage.** Fit the same conjugate model to twelve seeded training scores under broad and deliberately tight zero-centered priors; use the same 64 separate seeded scores for both predictive checks. Retain the earlier fit and both prior rationales. The tight variant falls below the fixture's minimum coverage of `0.80` for a nominal `0.95` predictive interval, so keep it diagnostic-only. This is one frozen holdout check, not evidence of general calibration.
- **Monte Carlo error.** For 256 seeded reference draws on the equally weighted support `{-1, 1}`, the reference mean's theoretical IID Monte Carlo SE is `1/16`. This formula is for the IID reference, not the constant negative-control chain. Flag that chain, keep the draws separately, and withhold a pooled estimate or convergence claim.

### Keep regression diagnostics separate

For the fictional grouped scores, each of the 16 clusters shares an error term, and `z` is associated with both `x` and the outcome by construction. Compare iid OLS and one-way CR1 on the same 64 rows and pooled fit ID; the coefficient stays 2.25 while the standard error changes from about 0.275 to 0.390. The specification adjusting for `z` has a separate fit ID and a coefficient of 2. The covariance change addresses dependence, not identification; report both coefficients descriptively.

In the binary replay, complete separation means there is no finite maximum-likelihood estimate for the separated fit, so its coefficients and dispersion assessment are withheld. Excess dispersion is instead seen in the finite, grouped intercept-only control (Pearson statistic 20 on 3 residual degrees of freedom). Inspect the recorded fit IDs and left-/right-only row IDs: the two trimmed fits cannot be directly compared even though both keep 11 rows.

These exercises use only local fictional data. A genuine divergent HMC fit, native R/PyMC or other runtime behavior, independent predictive calibration, real-data inference, and general model ranking are outside this replay and remain unverified.

<a id="reference-pinned-analysis"></a>

## Reference-pinned analysis QA

Build both audits from explicit, revisioned inputs. The fixtures use only invented plant labels and fictitious measurements. No sequence, real pathway, clinical conversion, or reference interval is represented.

### Enrichment audit

1. Freeze the mapping table, each ontology's complete term catalog, and its eligible background separately. Report revisions and SHA-256 digests of the parsed records serialized as compact JSON in the supplied field and array order. Scope comparisons by library, background, mapping and test/adjustment method. Reconcile repeated submitted IDs before mapping, report unmapped and mapped-but-ineligible IDs separately, then collapse aliases to canonical IDs for inference.
2. For each eligible background, require at least 75% of distinct submitted IDs to map inside it (before alias collapse). Below that threshold, retain mapping provenance and losses, mark coverage failed, and emit no p-values. Do not pool ontologies or use library size in place of eligible background size.
3. For a passing background, count the overlap for every planned term, using only eligible term members. Compute the upper-tail hypergeometric probability under uniform sampling of the collapsed list size from that background, then apply Holm adjustment over all terms in that library/background family, even zero-overlap terms. Note that eligible IDs need not belong to a tested term. A changed background digest starts a new family even if its revision label and library are unchanged; retain the old results separately.

In the fixture, the first two baselines cover 4 of 5 distinct submitted IDs and yield three canonical hits each. The first term's raw and adjusted p-values are `1/56` and `3/56` for Canopy, versus `1/5` and `3/5` for Tile. The shortened Canopy background gives `1/35` and `3/35`; the low-coverage background covers 2 of 5 and tests nothing.

### Measurement conversion and uncertainty QA

Check the analyte, source and target units and dimensions before applying the revisioned factor. An interval must independently match the analyte, converted unit, and measurement basis (here, per-token versus pooled). Preserve measurement, factor and interval revisions, as well as the covariance and coverage convention. Here the interval is only kept as a validated reference record, not interpreted as a classification band for the difference.

Convert the difference as `y = f × (a − b)` with a fixed factor `f`. Propagate the supplied standard uncertainties and covariance using `variance = f² × (u_a² + u_b² − 2cov(a,b))`. Reject impossible covariance, rather than setting it to zero or substituting sample dispersion. The fixture gives `y = 8`, `variance = 0.52` and expanded uncertainty `2 × sqrt(0.52)`. The factor of two is a declared multiplier, not a claim of a particular confidence level. This replay does not model uncertainty of the factor itself.

### Synthetic input

```json
{
  "list": {"revision":"plant-list-r1","ids":["sprig-a","sprig-b","sprig-a","sprig-c","sprig-x","sprig-alias"]},
  "mapping": {"revision":"sprig-map-r1","aliases":{"sprig-a":"a","sprig-b":"b","sprig-c":"c","sprig-alias":"a"}},
  "libraries": {
    "canopy":{"revision":"canopy-r1","terms":{"crown":["a","b","c"],"stem":["a","d","e"],"edge":["f","g","h"]}},
    "tile":{"revision":"tile-r1","terms":{"corner":["a","b"],"groove":["c","d","e","f"],"rim":["e","f"]}}
  },
  "backgrounds": {
    "canopy":{"revision":"canopy-background-r1","ids":["a","b","c","d","e","f","g","h"]},
    "tile":{"revision":"tile-background-r1","ids":["a","b","c","d","e","f"]},
    "changed":{"revision":"canopy-background-r1","ids":["a","b","c","d","e","f","g"]},
    "failed":{"revision":"canopy-screen-r1","ids":["a","d","e","f","g","h"]}
  },
  "measurement":{"revision":"paired-readings-r3","analyte":"fictional-mica","basis":"per-token","unit":"scale-A","dimension":"toy-intensity","a":10,"b":6,"uA":0.3,"uB":0.4,"covariance":0.06,"coverageFactor":2},
  "factor":{"revision":"mica-scale-r2","analyte":"fictional-mica","sourceUnit":"scale-A","targetUnit":"scale-B","dimension":"toy-intensity","value":2},
  "target":{"unit":"scale-B","dimension":"toy-intensity"},
  "interval":{"revision":"mica-reference-r4","analyte":"fictional-mica","basis":"per-token","unit":"scale-B","dimension":"toy-intensity","range":[0,20]}
}
```

From the checkout root, run `node --test test/research-statistical-analysis/scripts/check-reference-pinned-analysis.test.mjs`. The shared test reads this fixture and checks numerical results, lineage changes, and refusal cases without external calls. It is a checkout replay, not a claim of parity with statistical, biological or clinical software.

<a id="resampling-unit-and-precision-replay"></a>

## Resampling unit and planned precision

Run the bounded synthetic checks from the installed `research-statistical-analysis` skill directory:

```sh
node scripts/check-resampling-unit-and-precision-replay.mjs < assets/resampling-unit-and-precision-replay.md
node scripts/check-design-bound-inference-replay.mjs < assets/design-bound-inference-replay.md
```

On shells without `<`, pipe the Markdown as UTF-8 text. The second command reuses the [design-bound replay](references.md#design-bound-inference-replay) for observed sparse-binary and continuous estimates, plus the control that distinguishes independent Welch inference from paired inference by device ID. The first command reports the additional checks below. Neither command selects methods for arbitrary data.

### Prespecified fallback: skewed independent groups

The target in this demonstration is the population median in B minus the population median in A, in points. The shape check and sample-size cutoff are fixture rules, not general decision thresholds. Use the rank-based fallback when the smaller group has fewer than 10 observations and both right tails (`max − median`) are more than three times their left tails (`median − min`). Do not switch from a mean estimand to a median after seeing the data. No other branch is implemented for this target.

Generate the two synthetic samples with separate xorshift32 streams (shifts 13, 17, 5), mapping each updated unsigned state `s` to `100*(s/2^32)^4`, with an added 2 points for B. These are reproducibility fixtures, not actual independent samples. Under the motivating model (IID observations with a continuous distribution within each of two independent arms), select the tightest central order-statistic interval in each arm whose binomial coverage is at least 97.5%. Subtract opposite endpoints for a conservative interval for the median difference. This is an unconditional coverage bound for the fixed procedure, not coverage conditional on passing the shape check. It gives ranks 1 and 7 for A, ranks 2 and 11 for B, and a coverage lower bound of `4006/4096`. The difference is about `4.477100` points with endpoints `[-72.528770, 86.246569]`; the wide interval is part of the result.

### Resample people, not measurements

Each row below gives `[row ID, participant ID, latency change (ms), score change (points)]`. Within each person, average over both visits for each endpoint, then give people equal weight. Each of 2,048 bootstrap replicates draws four participant IDs with replacement from the sorted roster using the top two bits of each updated xorshift32 state. A repeated ID contributes both visits a second time. The same draws serve both endpoints. The first-draw checkpoint names IDs, never visit-row keys; the ledger also hashes all draws in order (UTF-8 compact JSON, no trailing newline).

Report the full prespecified two-endpoint family, including the endpoint with zero estimate. Use equal-tailed percentile intervals at the nominal Bonferroni per-endpoint level of 97.5% (family target 95%); quantiles use the inverse empirical CDF, not interpolation. This is an approximate interval family, not a guarantee of simultaneous coverage with four participants. The latency estimate is `7` ms with interval `[1.5, 13.5]` ms; the score estimate is `0` points with interval `[-1.5, 1.5]` points. No hypothesis tests or equivalence claims are made for this family.

### Compare planned precision

These scenarios use fixed planning inputs, not variances or event rates estimated from the observed replay. For the sparse binary risk difference (B minus A), set illustrative anticipated rates to `0` and `1/9` and evaluate the resulting integer counts at each design size. Project half the width of the conservative risk-difference interval (subtract two 97.5% Clopper–Pearson intervals). At `(8, 9)` and `(16, 18)` units this is about `47.512` and `30.547` percentage points, respectively, against a target of 45 percentage points. This is scenario-specific width, neither expected width over future samples nor a guarantee.

For the independent continuous mean difference, use a 95% known-SD normal planning model with arm SDs 4 and 8. Project `z(.975)*sqrt(4^2/nA + 8^2/nB)`; at `(30, 40)` and `(60, 80)` units the half-widths are about `2.863` and `2.024` points, respectively, against a 2.5-point target. In the observed analysis SDs are estimated and the existing replay uses Welch instead. Compare changes within each estimand and unit, not the absolute widths across scales. Neither calculation is a power or sample-size recommendation.

### Frozen synthetic declaration

Only the canonical single-line JSON below is accepted. Its SHA-256 binds all seeds, sample sizes, checkpoint, repeated observations, and planning inputs. The checker emits no result for an altered declaration.

```json
{"schemaVersion":1,"skewed":{"seeds":[17029,20973],"sizes":[7,12]},"bootstrap":{"unit":"participant-id","seed":60629,"replicates":2048,"firstDraw":["P3","P1","P1","P1"],"rows":[["R1","P1",-9,-18],["R2","P2",-7,-22],["R3","P3",-1,-20],["R4","P4",5,-20],["R5","P1",11,22],["R6","P2",13,18],["R7","P3",19,20],["R8","P4",25,20]]},"planning":{"sparse":{"rates":[[0,1],[1,9]],"designs":[[8,9],[16,18]],"targetHalfWidth":45},"continuous":{"sigmas":[4,8],"designs":[[30,40],[60,80]],"targetHalfWidth":2.5}}}
```

<a id="sparse-contrast-and-family-replay"></a>

## Sparse contrast and comparison family

Run this synthetic replay from the installed `research-statistical-analysis` skill directory:

```sh
node scripts/check-sparse-contrast-and-family-replay.mjs independent assets/sparse-contrast-and-family-replay.md
node scripts/check-sparse-contrast-and-family-replay.mjs paired assets/sparse-contrast-and-family-replay.md
```

The first command returns an independent-results ledger and its projected table. The second checks the key sets and returns the matched input and method for the paired randomization workflow, not a p-value. Both commands accept only the bounded fixture format below. Neither checks an actual study or its power.

### Plan frozen before replay

- **Sparse contrast:** one binary observation per independent synthetic unit; effect is the A-minus-B event-rate difference in percentage points (pp). Use the Pearson chi-square approximation only when all four null expected counts are at least 5. If the gate fails, use a two-sided Fisher exact test, summing probabilities no larger than the observed table's (ties included). Report a standalone, conservative 95% risk-difference interval using the difference of two 97.5% Clopper–Pearson intervals (Bonferroni across arms). This replay implements only the planned sparse branch and its boundary event counts; it refuses unsupported cases.
- **Separate family:** `equal`, `moderate`, and `strong` are the full set of predeclared comparisons, in report order. They have disjoint synthetic units and use Fisher exact by plan, with Holm adjustment across all three at familywise alpha 0.05. There is no adjustment across this family and the separate sparse demonstration. The family illustrates multiplicity, not simultaneous effect intervals.
- **Paired control:** candidate minus baseline, one difference per key, in fixture units. Join by key, not row position. The paired method is a two-sided absolute-sum randomization test under hypothetical independent fair assignment within pairs. A missing, duplicate, or unmatched key must stop this branch before any statistic is produced. The independent unit design does not consult pairing keys.

### Synthetic input

The integer seed controls the order of binary labels within each arm via a 32-bit linear congruential generator and Fisher–Yates shuffle. Margins are chosen by construction; the shuffle does not model sampling, assignment, or power. Each independent row is `[id, nA, eventsA, nB, eventsB]`. Each paired visit row is `[key, value]`; the two lists are intentionally in different orders.

```json
{"schemaVersion":1,"seed":17029,"sparse":["sparse",2,2,6,0],"family":[["equal",5,2,5,2],["moderate",5,0,5,4],["strong",6,6,6,0]],"paired":{"baseline":[["p1",4],["p2",7],["p3",9]],"candidate":[["p3",12],["p1",5],["p2",9]]}}
```

### Reference values and lineage

For the sparse contrast the expected counts in arm/event order (A events, A non-events, B events, B non-events) are `1/2, 3/2, 3/2, 9/2`. The Fisher tail contains one of 28 equally likely placements of the two events. With 2/2 against 0/6, the effect is exactly +100 pp. Each arm uses 0.0125 (`1/80`) in each tail of its 97.5% interval. The conservative difference interval in pp is exactly `[100*((1/80)^(1/2)+(1/80)^(1/6)-1), 100]`. This interval is not an inversion of the Fisher test.

| Contrast | A events / units | B events / units | A − B (pp) | Raw tail / placements | Holm adjusted |
| --- | ---: | ---: | ---: | ---: | ---: |
| sparse | 2/2 | 0/6 | +100 | 1/28 | Not in family |
| equal | 2/5 | 2/5 | 0 | 210/210 | 1/1 |
| moderate | 0/5 | 4/5 | −80 | 10/210 | 2/21 |
| strong | 6/6 | 0/6 | +100 | 2/924 | 1/154 |

In the equal row the observed placement is most probable, so every placement is in the two-sided tail. The moderate row has five placements at each equally extreme end. The strong row has one at each end. Holm ranks the raw p-values as strong, moderate, equal, multiplies by 3, 2, 1, and takes the monotone cumulative maximum capped at 1 before returning to report order. The null row stays in the table; its result is not evidence of equivalence.

The paired key join gives differences `1, 2, 3` in baseline order. The two extreme assignments out of eight give a reference p-value of `2/8`; changing candidate key `p2` to `p4` leaves the independent contrasts unchanged but makes the paired key check fail. The paired workflow does not use the independent rates, arm denominators, or Holm family.

The ledger pins the independent fixture fields (`schemaVersion`, `seed`, `sparse`, `family`) and the generated `[unitId, value]` rows in replay order. Each digest hashes UTF-8 `JSON.stringify` bytes without a line ending. The paired command pins its own visit input separately. For each table row, use `resultId` to locate the ledger record and `ledgerSha256` to verify the exact UTF-8 ledger bytes (`JSON.stringify(ledger)` followed by LF). The table preserves counts, effect units, interval, raw and adjusted probabilities, and method as a direct projection, without recomputing or rounding them. Probability pairs are `[numerator, denominator]`; the raw denominator counts conditional placements, not observed units.

<a id="spatial-topology-and-design-based-estimates"></a>

## Design checks for statistical fixtures

Use these examples to check that identifiers, design constraints, and numerical results survive into a table or plot. All records are fictional classroom, administrative, or mathematical examples. They check local arithmetic and rejection rules; they do not establish scientific support, software parity, or validity for a real study.

From the checkout root, print the fixture outputs or replay the assertions:

```sh
node skills/research-statistical-analysis/scripts/check-ordination-and-design-based-estimate-replays.mjs
node --test test/research-statistical-analysis/ordination-risk-sets-and-design-based-estimates.test.mjs
```

### Distances and repeated inventory snapshots

See [Paired inventory snapshots](references.md#paired-inventory-snapshots).

### Estimates, intervals, and result tables

See [Binary zero-cell forest](#binary-zero-cell-forest).

### Spatial comparison and participant folds

- **Service districts:** On a cycle of six unit-weight cells, enumerate every unlabeled partition into two connected districts of three cells. Reject a disconnected proposal before ranking. With boundary weights `1` through `6` around the cycle, admissible scores are `5, 7, 9` and reference `{0,1,5}` ranks second (lowest boundary sum first, with ties sharing rank). Swapping district names does not change the result. The rank is conditional on the graph, constraints and declared score, not a fairness judgment.
- **Tutoring:** See [Participant held-out predictions](#participant-held-out-predictions).
- **Panel:** See [Check the panel key and uncertainty](#check-the-panel-key-and-uncertainty).

### Weighted means and interactions

See [Taylor with-replacement variance](#taylor-with-replacement-variance).

### Topological stability

Record seed, jitter, perturbation, distance, filtration, field and threshold. The two eight-point clouds are a noisy unit ring and a scatter with a small planted nuisance loop. Compare their Euclidean Vietoris–Rips degree-one intervals before and after the seeded coordinate perturbation. The ring clears lifetime `0.5` in both runs; the small loop is detected but below threshold. The threshold and perturbation belong to this fixture, not a significance test.

Separately build the Mapper nerve graph using the x coordinate, `25%` interval overlap and single-link distance cutoff `0.85`. With two intervals the ring fixture has two nodes and one shared-membership edge; with three it has four nodes and no edges. Inspect node memberships before interpreting a change: Mapper cover sensitivity does not negate or confirm the separate persistence calculation.

### Existing event-ledger coverage and remaining gap

Run `node skills/research-statistical-analysis/scripts/check-survival-grouped-and-panel-replays.mjs` for the event-ledger receipts. See [Descriptive hazards not Cox diagnostics](#descriptive-hazards-not-cox-diagnostics).

<a id="study-effect-ledger-and-meta-analysis-exports"></a>

## Study-level meta-analysis replay

Use this local replay to check that a pooled caption, forest data, and diagnostic coordinates are all derived from the same study-level ledger. The fixture models fictional sorting-tray comparisons. From the checkout root, run:

```sh
node --test test/research-statistical-analysis/scripts/check-study-effect-ledger-and-meta-analysis-exports.test.mjs
```

### Build the ledger

`buildMetaLedger(studies, contract)` accepts one declared independent log-ratio estimate per study. Specify the common baseline, outcome, and ratio measure; do not combine unlike outcomes or ratio measures just because they share a log scale. Reversed comparisons negate the log effect and reciprocate and swap the ratio interval endpoints. The log-scale standard error is unchanged. Keep excluded IDs, supplied numeric values, and reasons in the ledger; unresolved scales and zero standard errors never contribute to the pool. Duplicate study IDs stop the replay rather than silently double-counting an estimate.

Use fixed-effect weights `w = 1 / SE²`. The pooled log effect is `sum(w × effect) / sum(w)` and its standard error is `1 / sqrt(sum(w))`. Form a normal 95% interval on the log scale using `±1.96 × SE`, then exponentiate the estimate and endpoints for ratio display. Record `Q = sum(w × (effect − pooled effect)²)`, `df = k − 1`, and `I²` as a fraction: zero when `Q ≤ df`, otherwise `1 − df / Q`. The fixture's hand reference is a pooled log effect of `0.375`, log bounds `[0.179, 0.571]`, and `Q = 24.5` on 3 degrees of freedom.

### Check the derived records

- **Caption:** `captionRecord` creates structured values for the pooled estimate, interval, and heterogeneity. Use `captionMismatches` before rounding for display. A caption with one study's bounds in place of the pooled bounds fails even if its pooled estimate is correct. This check does not parse free text.
- **Forest:** `metaExports` uses the existing forest CSV and log-ratio projection, with one row per accepted study and one overall row. The exclusions travel with the export but do not become plotted effects. `verifyMetaExports` checks the numeric rows, ordered plot geometry, diagnostics, and exclusions against the ledger.
- **Baujat:** Each study's horizontal coordinate is its contribution to `Q`. Its vertical coordinate is the squared change in pooled log effect on omitting that study, divided by the variance of the leave-one-out estimate. Keep the omission estimate and both coordinates in the numeric contribution record. A large contribution does not by itself justify dropping a study.
- **Radial:** Use `1 / SE` on the horizontal axis and `effect / SE` on the vertical axis, after harmonizing direction. Join coordinates to the ledger by study ID, not by coordinate or row label guessed from a display.

The pool digest identifies the frozen derived ledger, not the authenticity or provenance of underlying records. This replay implements no random-effects fitting, outcome selection, or study appraisal. The fixed-effect interval is a reference calculation, not a recommendation to use a common-effect model when studies disagree. The small-study bias check is explicitly not performed; this records a limitation, not evidence of no bias.

### Binary zero-cell forest

For the fictional activity studies, the four cells are successes and failures in the first arm followed by successes and failures in the second. Declare the zero rule before calculating: add `0.5` to all four cells of a study only if a cell is zero. A missing arm blocks calculation. Form each log odds ratio and use the sum of reciprocal cells as its variance. Use [the shared log-scale pooling and display rule](#build-the-ledger). Study odds ratios are `1/81` and `4`; the overall log estimate is `(81 log(1/81) + 320 log(4))/401` with variance `360/401`. Each one-study subtotal inherits its study's estimate; the overall row is not a subtotal.

Keep CSV row ID, label, kind, subgroup, correction, estimate and endpoints. Audit the forest projection against the CSV before rendering: a ratio of `1` is the null line, both endpoints and the point are mapped on the log axis, and a renaming, reorder, or kind change blocks output. The small monochrome SVG is a fixture for checking marks against rows, not a publication renderer. The fixed-effect computation is an arithmetic reference, not evidence that an underlying common-effect model is justified.

Use the direction rule in [Build the ledger](#build-the-ledger): `0.5 [0.25, 1]` in the reverse direction becomes `2 [1, 4]` only if baseline, outcome and ratio scale are compatible. Keep the complete original record, including its direction, estimate and interval, alongside the inverted record.

### Independent standardized effects

Use the independence, compatibility and inverse-variance rules in [Build the ledger](#build-the-ledger), recording each instrument along with the study ID, endpoint and direction, scale, effect, standard error, and inclusion status or reason. For independent groups with comparable endpoints on different instruments and aligned direction, a standardized mean difference in pooled within-study SD units can be appropriate; it does not make different constructs comparable. The fixture uses large-sample Cohen's d: pooled variance is the degrees-of-freedom weighted group variance, and the approximate sampling variance is `(n1+n0)/(n1*n0) + d²/(2*(n1+n0))`. Missing SDs are not zeros; keep such rows excluded. For small samples, justify a bias correction and interval method rather than treating this toy approximation as exact.

The forest data and table reuse each row's effect and `estimate ± 1.96*SE`; generate pooled and every leave-one-out interval from the same ledger and recompute Q each time. For four equal-SE effects `[0,0,0,5]`, the mean is 1.25, the interval is `[0.27,2.23]`, and Q is 18.75. Omitting 5 yields mean and Q of zero, and the interval crosses zero. Retain the unfavorable omissions as well; Q is not proof of homogeneity or a license to pool. This fixture exports forest data, not a rendering.

### Extraction acceptance and stale exports

`checkedPool(rows, contract)` adds a preflight to the [Build the ledger](#build-the-ledger). Declare the target follow-up day and retain unique extraction IDs, cohort IDs, and variance on the input rows. A shared cohort ID flags **each** affected row; wrong follow-up and missing or invalid variance are reported on their own rows. Any of these blocks the full result, even when other rows would suffice for a pool. With a clean preflight, the existing ledger retains incompatible scales or endpoints as exclusions, not as forest rows. At least two compatible independent studies are required.

The acceptance cases use two, three, and four eligible effects with equal weights. Hand references cover the fixed-effect estimate, Wald interval, Cochran's Q, and I². Keep the extraction inputs with the result: the existing plot revision identifies the numerical pooling ledger, not the original extraction file. Verify exported forest data against the ledger before reuse; an edited effect invalidates the old export. With these small fixtures, no small-study bias test is performed. Do not interpret that omission as evidence that bias is absent.

<a id="survey-design-and-response-audits"></a>

## Survey design and response audits

Keep the eligible sample, design variables and construct fixed before comparing survey results. A design-weighted point estimate, its sampling variance, a response denominator and a measurement screen answer different questions. These checks use fictional records only.

### Taylor with-replacement variance

Use the declared inverse-inclusion weights, two strata, and two distinct primary sampling units (PSUs) per stratum. Each PSU in this example contributes the four cells of a binary-by-binary comparison. The mean is a weighted ratio, and the saturated interaction is `mean11 − mean10 − mean01 + mean00` from the four weighted cell means. For each ratio use the linearized row contribution `w × (y−mean)/sum(w)` in its domain. Sum contributions by PSU, combine signed cell influences before variance calculation for the interaction, then sum `m/(m−1)` times the squared deviations of PSU scores from their stratum mean for each stratum of `m` PSUs. This is the with-replacement Taylor convention and applies no finite-population correction.

Exact reference values are `49/4` for the overall mean and `5` for the interaction, with standard errors `sqrt(50)/24` and `sqrt(50)/6`. Carry the exact row weights, design variables and model revision into the output. Missing design fields, frequency-weight substitution, an IID variance claim, or a different model revision block inference and export. Two PSUs per stratum are useful for arithmetic verification, not for evaluating real inference quality.

### Pooled-cycle eligibility and construct

The [pooled-cycle receipt](references.md#causal-receipts-and-measurement-handoffs) checks that each eligible cycle has the weight required for its sample and identifies the matching strata and primary sampling units. Report the design/weight failure separately from construct incompatibility: practice completion and registration intent are not the same construct. This is an eligibility check, not population inference or a Taylor-variance calculation.

### Response mode and attrition

Reconcile each mode's full frame into response, refusal, noncontact or ineligible. Use eligible cases as the response and refusal denominator, and initial respondents as the later attrition denominator. Retain a flagged straight-line response in both point estimates (`14/3` unweighted and `6` weighted). Key the reversed item as `6 − raw` against the mean of the two anchor items. Its toy correlation is `−1/7`, below the declared `0.3` threshold, so the item issue remains unresolved. The small correlation screen is not psychometric validation; weighting does not establish that nonresponse bias is gone.

<a id="survival-grouped-and-panel-replays"></a>

## Replay survival, grouped denominators, and a within-entity estimate

From the checkout root, run the compatibility wrapper (or invoke the behavior-named script modules directly). It prints JSON for the built-in fictional fixtures and does not read outside data.

```sh
node skills/research-statistical-analysis/scripts/check-survival-grouped-and-panel-replays.mjs
```

Behavior-named script modules:
- [check-survival-risk-sets.mjs](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-survival-risk-sets.mjs): `survivalReplay`, `twoStepPHReplay`, and survival/PH fixtures (`tied`, `multiTie`, `ph`, `delayed`, `competing`).
- [check-grouped-denominators.mjs](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-grouped-denominators.mjs): `groupedReplay` and the `grouped` fixture.
- [check-within-entity-panel.mjs](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-within-entity-panel.mjs): `panelReplay` and the `panel` fixture.

### Check the survival ledger

See [Risk sets ties and delayed entry](#risk-sets-ties-and-delayed-entry), [Competing incidence and intervals](#competing-incidence-and-intervals), [Descriptive hazards not Cox diagnostics](#descriptive-hazards-not-cox-diagnostics).

### Check descriptive denominators

`grouped` preserves an observed zero and treats only explicit `null` as missing. The replay accepts small integer measurements and reports each group's row count and each variable's complete sorted observations, observed N, and missing count. Groups A and B contain four and three records. Pearson correlations use only rows complete for that pair. A's `x:y`, `x:z`, and `y:z` use `2, 3, 2` records respectively; the latter two have constant `z` and return `null` with a warning. B's `x:y` is an observed zero correlation, not undefined. These are exploratory summaries.

### Check the panel key and uncertainty

`panel` rejects duplicate entity-time keys before estimating a single entity-demeaned slope. The clean panel has 12 rows and four entities; the slope is 3. Demeaned predictor sum of squares is 8; entity scores of `−4, −2, 0, 6` give a sandwich numerator of 56. The factor is `G/(G−1) × (N−1)/(N−G−1) = 44/21`, explicitly counting entity effects in residual degrees of freedom. The clustered SE is `sqrt(11/6)`; the IID foil, calculated from residual sum of squares 28 and seven residual degrees of freedom, is `sqrt(1/2)`. Four clusters make this an arithmetic replay, not a basis for reliable small-cluster inference. There is no treatment contrast or difference-in-differences claim.

**Within versus between.** Reuse the entity-demeaned estimator on records `x=10a+t`, `y=−20a+3t` for entity index `a=0..3`, time `t=0..2`. The within slope is `3`, the between-entity slope is `−2`, and the pooled slope is negative. For a within-entity question use the within slope; pooling mixes the two sources of variation, while the stable entity effect is correlated with the predictor and violates standard random-effects exogeneity. Repeated rows cannot be treated as independent. Keep the entity clustering declaration even though this tiny noiseless example provides no credible cluster inference. This is a separate descriptive example, not the [staggered panel fixture](#panel-design-replay).

### Limits

This replay supplies numerical curve coordinates, not a rendered plot. Unadjusted and covariate-adjusted Cox fits, their separate analysis samples, model-specific PH diagnostics, and reconciliation of a Cox table with rendered intervals are not verified. No native package parity, external reference run, human review, or cross-runtime check is claimed. Biological engineering, exploit and attack reproduction, and weapon operations are excluded.

<a id="survival-risk-sets"></a>

## Survival risk sets and event ledgers

These checks share a validated fictional event ledger. The [compatibility replay](#survival-grouped-and-panel-replays) gives the checkout command and modular entry points.

### Risk sets ties and delayed entry

- The origin is a declared common enrollment day zero. Use integer days and distinct subject IDs. Codes `0`, `1`, and `2` designate right censoring, the event of interest, and the competing event. Reject missing, string, or other codes instead of recoding them. A subject is at risk at `t` if `entry < t <= exit`. Count same-time censors in the pre-step denominator; remove them after the step. The replay blocks disconnected delayed-entry support rather than carrying a curve across a gap.
- Read curve coordinates and the companion risk table from the same report, with one canonical ledger SHA-256. For `tied`, times are `2, 3, 5`, pre-step risks are `4, 2, 1`, and KM steps are `3/4, 3/8, 3/8`. For the separate `multiTie` replay, times are `1, 3, 4`, risks are `6, 3, 1`, and steps are `2/3, 4/9, 4/9`. Reordering inputs does not change the digest; moving an event changes the digest and both outputs.

### Competing incidence and intervals

- The `competing` report accumulates `S(t−) × events_of_cause / pre_step_risk` for each cause and updates all-event survival with all events. At day 3 each cause has cumulative incidence `2/5`; the naive cause-1 KM complement would give `3/5`. The checker rejects requests to use a cause-specific KM complement as incidence. All-event KM is a separate output, not an estimate for either cause.
- KM intervals are approximate 95% pointwise log-log Greenwood intervals, not simultaneous bands or exact limits. The cumulative Greenwood terms for `multiTie` are `1/12, 1/4, 1/4`. The interval is `null` at `S=0` or `S=1` (not a zero-width assertion). Cumulative-incidence intervals are outside this replay.

### Descriptive hazards not Cox diagnostics

- The prespecified `ph` model fits two discrete event steps separately by group, using event count divided by pre-step risk. Hazards are A `3/6` vs B `1/6` on day 1, then A `1/3` vs B `3/5` on day 2. This reversal triggers a descriptive nonproportionality warning and withholds a constant hazard-ratio interpretation. No crossing is inconclusive, not confirmation of proportionality. This is not a general PH test, and no Cox model is fitted.
- In `delayed`, a B subject enters on day 1 and joins the risk set by day 2, not on day 1. The pooled pre-step counts are `12, 9, 5`; B counts are `6, 6, 3`. Keep the model revision with both the risk sets and the warning. It fingerprints the model specification version, diagnostic times, and pooled and stratum ledger digests. To verify a saved revision, pass its digest as the third argument to `twoStepPHReplay`; a changed entry or group invalidates it. This verifies local replay inputs, not executable provenance or an externally accepted model.

Separate unadjusted and adjusted Cox models, eligible samples, model-specific diagnostics, and table-to-rendered-interval reconciliation are not verified. Outputs here are numerical coordinates and warnings, not a rendered plot.

### Completion events and log-rank inputs

For independent completion durations, declare the common clock and event/censor codes as in [Risk sets ties and delayed entry](#risk-sets-ties-and-delayed-entry). `logRankInputs` adds the two-group, single-event observed and expected counts and tie-adjusted variance at each pooled event time. A group without an exit at a given time can still contribute to that risk set. The fixture checks that stratified curves, log-rank inputs, and the warning trace back to the same ledger. It does not fit a proportional-hazards model or report a constant hazard ratio. See [Competing incidence and intervals](#competing-incidence-and-intervals) for the distinct competing-event estimand.

<a id="temporal-peak-comparability"></a>

## Temporal peak comparability

Compare peak offsets only on declared windows and measurement meanings. A changed meaning code or unequal coverage blocks a common cutoff; report series-specific results instead. Deletion ranges are sensitivity summaries, not confidence intervals.

### Recurrence and delete-one-cycle

Compare like months within each series across three cycles. The recurring median-profile peaks in east and west are months `3` and `5`, whereas the separately measured east proxy peaks at month `4`. The isolated east surge in cycle 2 makes its all-cycle mean peak at month `5`; do not label it recurring. Report leave-one-cycle-out mean-peak ranges `[3, 5]` and `[4, 5]`. The observation windows differ, and `visits-v1` and `requests-v2` measure different things; the common cutoff is withheld.

### Regional delete-one-point

In the separate [regional offset fixture](references.md#catalog-score-and-regional-replays), flag an interior maximum at least 10 units above both immediate neighbors as isolated. Report the range of peak offsets after deleting one point at a time. This is not the complete-cycle deletion comparison above; each window and meaning must still pass the common-cutoff gate.

<a id="transition-telemetry-coverage"></a>

## Transition telemetry coverage

Missing telemetry is not proof of abandonment. Four unique visits produce three starts: one recorded completion, one unrecorded despite coverage, and one unknown due to dropped telemetry.

### Synthetic input

The unit is one synthetic journey over a single, ended observation window. A recorded predecessor makes that journey eligible for the next stage. Replays of the same journey/stage event count once. Coverage comes from a separate fixture declaration: logging works throughout the window except for journey `b` at `complete`. Do not infer coverage from the absence of an event. Rows are unordered; this fixture checks stage membership, not event timing or repeated attempts.

```transition-ledger-v1
{
  "events": [
    ["a", "visit"], ["a", "start"], ["a", "start"], ["a", "complete"],
    ["b", "visit"], ["b", "start"],
    ["c", "visit"], ["c", "start"],
    ["d", "visit"]
  ],
  "droppedTelemetry": ["b", "complete"]
}
```

| Transition | Eligible unique | Recorded next stage | Not recorded with coverage | Unknown due to telemetry |
| --- | --- | --- | --- | --- |
| Visit to start | 4 (`a`, `b`, `c`, `d`) | 3 (`a`, `b`, `c`) | 1 (`d`) | 0 |
| Start to complete | 3 (`a`, `b`, `c`) | 1 (`a`) | 1 (`c`) | 1 (`b`) |

The duplicate start for `a` increases neither the start count nor the completion denominator. Keep `b` in the latter denominator; `1/3` is the recorded completion share, not a completion probability or evidence that two journeys abandoned. The one covered visit without a start is an observed drop (`1/4`), not an explanation of why the journey did not advance.

### Acceptance checks

- **Original acceptance:** Replay the exact synthetic input and reconcile both stages. Separate the single dropped telemetry stage from the fully covered visit-to-start drop. Use only the covered drop to motivate the planned comparison below; the toy data estimate no effect.
- **Consolidated acceptance:** Verify duplicate removal and both eligible unique denominators, retaining the dropped transition as unknown rather than abandonment. The controlled hypothesis is not required for this narrower check.

```transition-hypothesis-v1
{
  "trigger": "visit->start",
  "hypothesis": "Clearer start instructions increase starts per eligible visit.",
  "assignment": "Randomize eligible journeys to unchanged or clearer instructions.",
  "holdFixed": ["rest of flow", "observation window", "logging"],
  "comparison": "Starts per assigned eligible journey by arm.",
  "gate": "Verify equivalent logging before interpreting the contrast.",
  "status": "planned-only",
  "effectEstimate": null
}
```

From the repository root, run `node --test test/research-statistical-analysis/assets/transition-telemetry-coverage.test.mjs`. The tests verify the fixture's exact bytes before replay. They do not validate a live telemetry pipeline.

### Timestamped onboarding extension

For timestamped onboarding rows with an explicit terminal `withdraw` event (`node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs`), deduplicate by event ID, reject conflicting replays, sort by event time rather than arrival order, and count each eligible journey once per stage up to the cutoff. Require predecessor chronology (`visit < start < complete|withdraw`) before accepting completion. Keep completed, explicit abandonment (`withdraw`), incomplete observation, and fully observed unfinished journeys distinct; absence alone never establishes abandonment. Report completions over all eligible starts, not as a probability.

#### Distinct users across journeys

Union users per stage after journey validation (`a,e→u1`; `b,c,d→u2,u3,u4`). At cutoff 5: visits `{u1,u2,u3,u4}`, starts `{u1,u2,u3}`, completions `{u1}` (5/4/1 journeys). Keep `b` withdrawn, `c` incomplete, and `e` covered unfinished. Completing `e` at cutoff gives two journeys but one completer. An orphan `f` start for `u4` cannot borrow `d`'s visit. Reverse replay preserves the sets; a conflicting ID fails.

<a id="two-outcome-family-replay"></a>

## Two-outcome family replay

The two layouts are alternative synthetic studies, not one study or one four-test family. In each layout the two named outcomes, `primary` and `secondary`, are both confirmatory. Before looking at the scores, fix one family containing both outcomes, two-sided zero-mean-contrast nulls, and Holm adjustment at family alpha 0.05. No missing, substituted, duplicated, or post hoc family members are allowed. Adjust within each layout, never across layouts. Despite the outcome names, neither test is a gatekeeper for the other.

- **Independent units (`independent`):** Each row is one device in one of two disjoint arms. Use Welch's t for mean B minus mean A, in points, for each outcome. Retain arm sizes, means, sample variances, ranges and moment skewness; the first outcome has appreciably unequal variances. Independence and the approximation for the sampling means are design/model assumptions, not consequences of these diagnostics.
- **Repeated units (`repeated`):** Each device contributes one baseline and one candidate row, joined by ID, with candidate rows intentionally out of order. Use paired t for mean candidate minus baseline within device, in points, for each outcome. Retain the roster, differences, and difference summaries. The first outcome reuses the eight paired readings from [design-bound inference replay](references.md#design-bound-inference-replay). Devices must be independent of one another; the small-sample t model assumes approximately normal differences. A missing, duplicate, or altered pairing key blocks the paired result, never triggering an independent fallback.

These are fixed routes, not tests selected after looking at the diagnostics or p-values. The summaries are descriptive checks, not tests of model validity. With real data, investigate dependence, missingness, extreme observations and model fit before relying on these routes; withhold inference if its assumptions are not defensible.

### Frozen input

The score columns are in family order. In each independent arm, row position indexes a different device; no positions are paired across arms. In the repeated layout, each row starts with a device key. The checker pins the declaration and each layout's records separately, so a corrupted repeated key cannot change the independent result.

```two-outcome-family-v1
{"schemaVersion":1,"family":{"outcomes":["primary","secondary"],"alternative":"two-sided","method":"Holm","alpha":0.05},"independent":{"A":[[3,9],[6,7],[5,8],[6,10],[0,6],[6,11],[3,4],[7,12],[4,5],[0,10],[2,7],[3,8]],"B":[[2,10],[8,6],[8,9],[12,12],[12,7],[4,11],[2,8],[4,9],[10,6],[12,12],[8,8],[6,9],[10,13],[2,10]]},"repeated":{"baseline":[["P01",11,36],["P02",16,32],["P03",21,28],["P04",25,27],["P05",32,22],["P06",38,20],["P07",43,16],["P08",49,11]],"candidate":[["P04",27,29],["P01",10,42],["P08",55,19],["P03",22,28],["P07",46,20],["P02",16,36],["P06",41,30],["P05",34,20]]}}
```

### Reference results

| Layout | Outcome | Effect (points) | Marginal 95% CI (points) | Raw p | Holm p | Reject at family alpha 0.05? |
| --- | --- | ---: | --- | ---: | ---: | --- |
| Independent | primary | 3.392857 | [0.853296, 5.932418] | 0.011162 | 0.022323 | Yes |
| Independent | secondary | 1.202381 | [-0.692748, 3.097510] | 0.202050 | 0.202050 | No |
| Repeated | primary | 2.000000 | [0.212512, 3.787488] | 0.033146 | 0.050927 | No |
| Repeated | secondary | 4.000000 | [0.655916, 7.344084] | 0.025464 | 0.050927 | No |

The interval for each effect is marginal, not simultaneous or Holm-inverted. In the repeated layout both marginal intervals exclude zero, but neither adjusted test rejects. Sort raw p-values ascending, double and cap the smaller at 1, then assign the larger raw p-value or the first adjusted value, whichever is greater, to the second rank. Map the results back to outcome IDs. The repeated layout reverses the p-value order relative to the declaration and exercises that cumulative maximum. Non-rejection does not establish no effect or equivalence.

Reference values were computed locally with SciPy 1.15.3: `ttest_ind(B, A, equal_var=False, axis=0)` or `ttest_rel(candidate_aligned, baseline, axis=0)`, followed by each result's `confidence_interval(confidence_level=0.95)` and the two-rank Holm calculation above. Differences were keyed before passing the aligned rows to SciPy. The Node checker uses its own bounded numerical integration for t probabilities and quantiles; SciPy is not a runtime dependency.

### Run

From the skill directory (POSIX shell):

```sh
node scripts/check-two-outcome-family-replay.mjs independent < assets/two-outcome-family-replay.md
node scripts/check-two-outcome-family-replay.mjs repeated < assets/two-outcome-family-replay.md
```

Each run emits one JSON record with the declaration, route-specific fixture hash, estimand, diagnostics, and both results. Rejected input produces no result. This is a bounded replay, not a general-purpose test-selection engine: it does not verify actual prespecification, sample justification, statistical assumptions, simultaneous coverage, or applicability to other records.

<a id="variable-role-and-se-lineage"></a>

## Variable roles and standard-error lineage

Keep the variable register, the model declaration, and the fitted result distinct. For each variable, record the source and field, measurement scale (including units or coding), analysis role, and reason for that role. For an unavailable construct, retain its intended role and state why it is unavailable. Do not impute it, silently replace it with a proxy, or list it as a fitted variable.

For each fit, record the plan revision and the locator of the saved output that shows the clustering unit and standard-error (SE) convention. Copy the observed settings from that output, not from the plan or the intended command. If the output cannot establish a setting, mark the lineage unresolved. A changed setting needs a reason that refers to that result; an explanation records a deviation, not its validity.

### Fictional example

An analysis of workshop readings models `finish_score` against `calibration_mode`, adjusting for `prior_cycles`. `operator_familiarity` is a possible confounder, but it was not measured and is not in the fit. The model is descriptive; the example does not establish that adjustment is sufficient. All records below are invented. The `source` and `evidence` strings stand in for exact artifact-and-field locators. The three fitted-result records stand in for saved settings; they do not come from a numerical refit.

```variable-role-and-se-lineage-v1
{
  "variables": [
    {"id":"finish_score","source":"finishing-log@1#score","scale":"continuous (points)","role":"outcome","status":"observed","reason":"Score recorded after the calibration run."},
    {"id":"calibration_mode","source":"setup-log@2#mode","scale":"binary nominal (manual, assisted)","role":"exposure","status":"observed","reason":"Operating mode whose association with finish score is estimated."},
    {"id":"prior_cycles","source":"maintenance-log@1#prior_cycles","scale":"discrete count (cycles)","role":"confounder","status":"observed","reason":"Pre-run wear may affect both mode choice and finish score."},
    {"id":"operator_familiarity","source":null,"scale":"unavailable (not measured)","role":"potential confounder","status":"unavailable","reason":"Familiarity may affect both mode choice and finish score, but no operator familiarity measure was recorded."}
  ],
  "plan": {"id":"plan@1","variables":["finish_score","calibration_mode","prior_cycles"],"convention":{"cluster":"workshop_id","se":"CR1"}},
  "fits": [
    {"id":"fit-as-declared@1","plan":"plan@1","evidence":"fit-as-declared@1#covariance","convention":{"cluster":"workshop_id","se":"CR1"}},
    {"id":"fit-cluster-drift@1","plan":"plan@1","evidence":"fit-cluster-drift@1#covariance","convention":{"cluster":"machine_id","se":"CR1"}},
    {"id":"fit-se-drift@1","plan":"plan@1","evidence":"fit-se-drift@1#covariance","convention":{"cluster":"workshop_id","se":"CR2"}}
  ]
}
```

The first fit matches the declaration. The second has an unexplained clustering-unit change; the third has an unexplained SE change. Retain both the declaration and the observed settings and flag the affected fits before reporting them. A matching convention is not proof of adequate clustering, valid inference, or correct software output. An unexplained change is a reporting flag, not a verdict about which convention is appropriate. In a real fit, also capture the software, its version, and any correction, reference distribution, or degrees-of-freedom rule that affects the reported uncertainty.

Run the bounded record check with Node.js from the skill directory:

```sh
node scripts/check-variable-role-and-se-lineage.mjs assets/variable-role-and-se-lineage.md
```

The check reads one small local fixture, rejects missing or misbound covariance evidence, and reports convention differences by fit. It compares recorded labels; it does not open source locators or calculate standard errors. For fit-specific diagnostics, residual covariance choices, eligible-ID parity across nested fits, and fingerprint-bound table/figure exports, see the [fit diagnostics and export audit](references.md#fit-diagnostics-and-export-audit).

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

### Checkout receipts

- [Replay survival, grouped denominators, and a within-entity estimate](#survival-grouped-and-panel-replays) (modular scripts: [survival risk sets](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-survival-risk-sets.mjs), [grouped denominators](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-grouped-denominators.mjs), [within-entity panel](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-within-entity-panel.mjs))
- [Replay predictive, sampling, and regression gates](#predictive-sampling-and-regression-gates)
- [Synthetic comparison and reconciliation replay](references.md#interface-comparison-and-anomaly-reconciliation)
- [Temporal validation and conditional effects](references.md#forecast-holdouts-and-conditional-effects)
- [Replay statistical evidence gates](references.md#event-alignment-and-statistical-evidence-gates)
- [Design checks for statistical fixtures](#spatial-topology-and-design-based-estimates)
- [Statistical handoff checks](references.md#effect-synthesis-and-model-handoff-checks)
- [Statistical diagnostic receipts](references.md#causal-receipts-and-measurement-handoffs)
- [Amount and scope normalization replay](references.md#amount-and-scope-normalization-replay)
- [Exact rank and Holm family replay](references.md#exact-rank-and-holm-family-replay)
- [Forecast holdout audit](references.md#forecast-holdout-audit)
- [Fit diagnostics and export audit](references.md#fit-diagnostics-and-export-audit)
- [Embedding partition audit](references.md#embedding-partition-audit)
- [Check fit, eligibility, and inference separately](references.md#fit-forecast-and-inference-gates)
- [Statistical result acceptance fixtures](references.md#measurement-and-estimate-export-gates)
- [Reference-pinned analysis QA](#reference-pinned-analysis)
- [Study-level meta-analysis replay](#study-effect-ledger-and-meta-analysis-exports)
- [Local statistical audit recipes](references.md#incident-panel-and-count-audit-replays)
- [Local statistical acceptance replay](references.md#design-routing-and-point-loss-tails)
- [Frozen plant pathway evidence replay](#owner-fit-held-enrichment)
- [Statistical metadata replay](references.md#incident-enrichment-and-count-projections)
- [Fictional numeric metadata replay](references.md#blocked-contrasts-and-keyed-coefficient-audits)
- [Fictional metadata integrity replay](references.md#catalog-score-and-regional-replays)

### Shared methods

- [Survival risk sets and event ledgers](#risk-sets-ties-and-delayed-entry)
- [Within-entity panel and clustered uncertainty](#check-the-panel-key-and-uncertainty)
- [Ordination and distance lineage](references.md#ordination-and-distance-lineage)
- [Participant folds and subgroup support](#participant-fold-and-subgroup-support)
- [Survey design and response audits](#survey-design-and-response-audits)
- [Blocked count contrast handoff](references.md#blocked-count-contrast-handoff)
- [Causal design acceptance](references.md#causal-design-acceptance)
- [Keyed association and score handoff](references.md#keyed-association-and-score-handoff)
- [Event window eligibility](references.md#event-window-eligibility)
- [Missing-data audits](references.md#missing-data-audits)
- [Incident signal and exposure](references.md#incident-signal-and-exposure)
- [Temporal peak comparability](#temporal-peak-comparability)
- [Study-effect ledger and export checks](#build-the-ledger)
- [Forecast holdout and coverage](references.md#method-and-observables)
- [Fit diagnostics and export binding](references.md#model-family-diagnostics-and-observables)
- [Predictive and sampling gates](#read-the-two-checks-and-the-sampling-gate-separately)
- [Fictional report lineage](#additional-fictional-report-fixtures)
- [Measurement conversion and uncertainty QA](#measurement-conversion-and-uncertainty-qa)
- [Interface decision (separate from fixed-quota allocation)](references.md#read-an-interface-decision)

<a id="windowed-attribution-coverage"></a>

## Windowed attribution coverage

A category's share can fall even when its count stays the same. In this synthetic attribution log, paid volume stays at two unique units while the number of observed units rises from four to six. That is a change in composition, not incremental lift.

Use the same unit ID and the same half-open observation window for the paid and unpaid feeds and the observed-unit ledger. Both windows span three days: `[0, 3)` and `[3, 6)`. Deduplicate within each feed and window; a unit appearing in both windows counts once in each, not once for the whole study. The observed-unit ledger supplies an independent denominator. Reconcile the union of the channel IDs to that ledger before publishing shares.

| Scenario | Window | Paid IDs | Unpaid IDs | Both | Observed unique | Paid share | Unpaid share |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline and concurrent-change variant | Before | 2 | 2 | 0 | 4 | 2/4 | 2/4 |
| Baseline and concurrent-change variant | After | 2 | 4 | 0 | 6 | 2/6 | 4/6 |
| Overlap variant | After | 2 | 5 | 1 | 6 | 2/6* | 5/6* |

The baseline paid share drops from `1/2` to `1/3` (a decrease of `1/6`, or about 16.7 percentage points) with no change in paid count. In the overlap variant, `p1` is in both after-window feeds: `2 + 5 - 1 = 6`. The starred shares describe membership in each feed, not an exclusive partition; adding them would double-count `p1`. The before window is unchanged. In the concurrent-change variant the IDs and shares stay as in the baseline, but an intake form change occurs inside the after window. Test these threats separately so neither can mask a missing check for the other.

Report the supported counts in both variants. Withhold incremental lift independently for overlap and for the concurrent change. Even the baseline has no untreated comparison or assignment information, so it supports no lift estimate either; a withheld estimate is not an estimate of zero.

### Synthetic inputs

Each row is `[day, feed, unit ID]`. Feed order in each window is paid, unpaid, observed; these are separate window declarations and must agree. Rows at day 3 belong only to the after window; the day 6 row is outside both. Each variant is applied to the baseline on its own.

```windowed-ledger-v1
{
  "windows": [
    {"paid": [0, 3], "unpaid": [0, 3], "observed": [0, 3]},
    {"paid": [3, 6], "unpaid": [3, 6], "observed": [3, 6]}
  ],
  "rows": [
    [0, "paid", "p1"], [1, "paid", "p1"], [2, "paid", "p2"],
    [1, "unpaid", "u1"], [2, "unpaid", "u1"], [2, "unpaid", "u2"],
    [0, "observed", "p1"], [2, "observed", "p2"], [1, "observed", "u1"], [2, "observed", "u2"],
    [3, "paid", "p1"], [4, "paid", "p1"], [5, "paid", "p2"],
    [3, "unpaid", "u1"], [4, "unpaid", "u1"], [4, "unpaid", "u2"], [5, "unpaid", "u3"], [5, "unpaid", "u4"],
    [3, "observed", "p1"], [5, "observed", "p2"], [3, "observed", "u1"], [4, "observed", "u2"],
    [5, "observed", "u3"], [5, "observed", "u4"], [6, "observed", "edge"]
  ]
}
```

```windowed-variants-v1
{
  "overlapRow": [3, "unpaid", "p1"],
  "concurrentChange": {"day": 4, "id": "intake-form-change"}
}
```

From the checkout root, run `node --test test/research-statistical-analysis/assets/windowed-attribution-coverage.test.mjs` to replay the pinned inputs and check the counts, shares and claim limits.
