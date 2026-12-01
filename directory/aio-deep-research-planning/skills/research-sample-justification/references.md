# research-sample-justification references

Worked examples and method guides for the research-sample-justification skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="prospective-sample-size-and-power"></a>

## Prospective sample-size and power planning

Use this helper for known-SD planning with fictional or otherwise non-sensitive inputs. It complements `plan-precision.mjs` (one-mean precision, not prospective power) and the fixed synthetic bundle (reference replays, not a caller-configurable calculator). Preserve the original declaration and each sensitivity scenario separately, with its own revision label. The output repeats the declaration for traceability; a revision label is not proof of a prior freeze, approval, or feasibility.

### Run from the checkout root

In PowerShell, pipe a UTF-8 JSON declaration to Node. For example, compare mean quiz scores under two fictional course formats:

```powershell
@'
{
  "design": "independent",
  "revision": "fictional-course-v1",
  "outcome": "Quiz score (points)",
  "unit": "Learner",
  "effect": 0.63,
  "effectBasis": "Fictional planning difference in quiz points",
  "sd": 1,
  "varianceBasis": "Fictional common SD in quiz points, treated as known",
  "alpha": 0.05,
  "targetPower": 0.8,
  "attrition": { "numerator": 1, "denominator": 5 }
}
'@ | node skills/research-sample-justification/scripts/plan-prospective-sample-size.mjs
```

The plan requires 40 analyzable learners per arm (80 total) and 50 recruits per arm (100 total). It reports power at the rounded count and at one fewer per arm. To reproduce the shared checkout acceptance checks, run `node --test test/research-sample-justification/scripts/plan-prospective-sample-size.test.mjs` from the checkout root.

### Model, fields, and units

- **Independent:** Equal allocation, independent units, common known `sd`, two-sided difference-in-means z test. `effect` is the positive magnitude of the target mean difference, in outcome units. Analyzable and recruitment counts are both reported per arm and in total.
- **Paired:** Two-sided paired z test. Use one independent difference per pair and define `effect` on that difference scale. Replace `sd` with either `differenceVariance` (known variance of the differences, in squared outcome units) or `marginalSd` and `correlation` (equal known marginal SDs and within-pair correlation in `[-1, 1)`). In the second case the difference variance is `2 × marginalSd² × (1 − correlation)`. Counts and attrition apply to pairs, not to individual readings.
- **Clustered:** Add `clusterSize` (equal-size clusters, at least two per cluster) and `icc` in `[0, 1)` to the independent declaration and change `design` to `clustered`. The design-effect approximation is `1 + (clusterSize − 1) × icc`. Multiply the unclustered analyzable count per arm by this factor, round up to whole clusters per arm, inflate for individual attrition, and round recruitment up to whole clusters again. The reported power uses the rounded analyzable count divided by the design effect as the effective count per arm. At ICC zero only whole-cluster rounding can separate this plan from the unclustered reference. Small positive ICCs can be hidden by the same rounding. This model does not account for whole-cluster dropout, unequal cluster sizes, or small-cluster degrees of freedom.
- **Survival and non-inferiority:** `design: "survival"` with missing/invalid `eventProbability`, or `design: "non-inferiority"` with missing/invalid `margin`, returns `blocked` and no counts. With that prerequisite present, the status is `unsupported` and there are still no counts. These are guards, not calculators for those designs.

For the supported tests, use one nonblank label for each of `revision`, `outcome`, `unit`, `effectBasis`, and `varianceBasis`. Set `alpha` in `[0.000001, 0.5]` and `targetPower` above `alpha` and at most `0.999999`. The helper computes the two-sided normal critical value and finds the smallest integer analyzable count whose power meets the target. If `c` is the critical value and `d` is effect divided by the standard error at that count, the power is `Φ(d − c) + Φ(−d − c)`. Recruitment uses the exact integer ceiling of `analyzable / (1 − attrition)` per arm or across pairs, using the declared fraction (use `0/1` for none). Counts per arm or in pairs are bounded at one billion. Input errors and unsupported/blocked plans exit nonzero; a computed plan exits zero.

These calculations assume fixed prespecified inputs, known variance, and approximately normal test statistics. They do not estimate variance, replace unknown-SD tests, model the probability of retaining the stated count, correct for missing-data bias, or cover multiple or interim tests. Do not use an observed effect as if it were a prespecified planning assumption.

<a id="sample-size-replay-and-allocation-fixtures"></a>

## Synthetic sample-justification fixtures

From the repository root:

```sh
node --test test/research-sample-justification/scripts/check-sample-size-replay-and-allocation-fixtures.test.mjs
```

The existing `plan-precision.mjs` handles a fixed-width target for one mean, including attrition. It does not supply the two-arm power, simulation, allocation, or inference receipts below. The [fixture module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-sample-justification/scripts/check-sample-size-replay-and-allocation-fixtures.mjs) returns ordered, plain objects from `replayFirst()` and `replaySecond()`. All inputs and reviewer/site names are fictional. These are planning and replay examples, not evidence from any study.

### First fragment (`F-0640739c5e58487a`)

| Criterion digest prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| `1eeacfbe` | With seed 202607, 504 of 10,000 null draws reject at the sole scheduled look (40): estimate 0.0504, Monte Carlo SE 0.0021876892. The run requesting looks 40 and 60 returns a schedule mismatch and no estimate. | A separate BigInt reference replay gives the same 504 rejections; the discrete null reference probability is 0.05000000004656613. The scheduled and rejected cases are the same pair used for the original criterion. |
| `50d5da43` | Known SD 1, two-sided alpha 0.05, target power 0.8, mean difference 0.5: about 62.791 units per arm before rounding, 63 per arm (126 total) after rounding; the numeric reference gives the same rounded count. | Shared power checks below. |
| `5dfaacd9` | For the same equal-allocation, two-sided known-SD z test, effect 0.5 needs 63 analyzable per arm; 10% and 20% attrition require 70 and 79 recruits per arm, respectively. Effect 0.7 needs 33 analyzable per arm; the same rates require 37 and 42 recruits per arm. Totals are twice the per-arm values. | Shared power checks below. |
| `6924cf84` | At 20% attrition, plan 100 recruits for 80 analyzable. The approximate minimum detectable effect is 0.626453 at analyzed N=80 and 0.700396 at analyzed N=64. Enrollment N=100 is not a denominator in either calculation. | Shared power checks below. |

The simulation draws one discrete uniform null p-value per replicate using a fixed 32-bit generator and rejects when p < 0.05. Its binomial Monte Carlo SE is `sqrt(p_hat * (1 − p_hat) / replicates)`; it quantifies simulation uncertainty, not uncertainty about a real treatment effect. This checks a one-look schedule, not multi-look error control or the performance of a real adaptive design.

The known-SD planning approximation uses `2 × [SD × (z_(1−alpha/2) + z_power) / effect]^2` and rounds analyzable counts up separately by arm. Recruitment rounds each analyzable arm up again after dividing by its retention fraction. The minimum detectable effect inverts the same approximation using the number analyzed in each arm. Neither is a small-sample t-test calculation or an exact inversion of two-sided power.

#### Shared power checks

- 80 analyzable (40 per arm) at 20% attrition needs 100 recruits (50 per arm).
- For equal clusters of size 10, `1 + (10 − 1) × ICC` changes from 1 to 1.45 as ICC changes from 0 to 0.05. Rounding up to whole clusters per arm increases the analyzable requirement from 8 clusters (80 units) to 12 (120 units). This inflation illustrates only the equal-size cluster approximation.
- The event-driven scenario lacks an event probability; the noninferiority scenario lacks a margin. Each is blocked without an N. A supplied assumption would not make either an implemented design calculator.

### Second fragment (`F-081b4380526c93d1`)

| Criterion digest prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| `c1af847f` | The frozen 80-analyzable target yields 90 recruits at 10% attrition and 100 at 20%. Missing, self-issued, stale, or mismatched fixture review leaves the effect unconfirmed and the plan proposed. Only a matching confirmation from the separate fictional reviewer yields the toy approval label. | Shared power checks above. |
| `d6a04be6` | For a finite population of 200, the SRS planning correction `ceil(200 × 100 / (200 + 100 − 1))` reduces 100 to 67. Proportional allocation would put 7 in the 20-person stratum; a floor of 15 changes the split to 15/52. A floor of 21, or floors summing above 67, blocks allocation. | Shared power checks above. |
| `669da956` | Fictional Campus U uses stratified random selection from the full-time roster, omitting part-time learners. The day stratum has 4/40 nonresponses; evening has 18/30, exceeding the declared 40% threshold. The receipt limits description to responding full-time learners. | Frame omission and evening nonresponse are separate scope limits; the receipt forbids generalization to all learners. |
| `9931ea88` | The memo predeclares a count of visible markers on ten matched ledger entries. Based on predicted separation between the claim and its rival, eligible sites rank Birch (7), Alder (5), Cedar (3). Birch is a diagnostic selection, not a representative site. No audit result was observed. | The diagnostic ID, ranking and selection are retained. Three or fewer visible markers among the ten entries at Birch would count against the claim. |

The finite-population correction sets a toy total under simple random sampling; the constrained split does not independently demonstrate precision for a stratified estimator. Neither an allocation, an inference receipt nor a matching toy reviewer record establishes causality, human evidence, real authorization or clinical validity.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Synthetic sample-justification fixtures](#sample-size-replay-and-allocation-fixtures)
- [Prospective sample-size and power planning](#prospective-sample-size-and-power)
