# Prospective sample-size and power planning

Use this helper for known-SD planning with fictional or otherwise non-sensitive inputs. It complements `plan-precision.mjs` (one-mean precision, not prospective power) and the fixed synthetic bundle (reference replays, not a caller-configurable calculator). Preserve the original declaration and each sensitivity scenario separately, with its own revision label. The output repeats the declaration for traceability; a revision label is not proof of a prior freeze, approval, or feasibility.

## Run from the checkout root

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

## Model, fields, and units

- **Independent:** Equal allocation, independent units, common known `sd`, two-sided difference-in-means z test. `effect` is the positive magnitude of the target mean difference, in outcome units. Analyzable and recruitment counts are both reported per arm and in total.
- **Paired:** Two-sided paired z test. Use one independent difference per pair and define `effect` on that difference scale. Replace `sd` with either `differenceVariance` (known variance of the differences, in squared outcome units) or `marginalSd` and `correlation` (equal known marginal SDs and within-pair correlation in `[-1, 1)`). In the second case the difference variance is `2 × marginalSd² × (1 − correlation)`. Counts and attrition apply to pairs, not to individual readings.
- **Clustered:** Add `clusterSize` (equal-size clusters, at least two per cluster) and `icc` in `[0, 1)` to the independent declaration and change `design` to `clustered`. The design-effect approximation is `1 + (clusterSize − 1) × icc`. Multiply the unclustered analyzable count per arm by this factor, round up to whole clusters per arm, inflate for individual attrition, and round recruitment up to whole clusters again. The reported power uses the rounded analyzable count divided by the design effect as the effective count per arm. At ICC zero only whole-cluster rounding can separate this plan from the unclustered reference. Small positive ICCs can be hidden by the same rounding. This model does not account for whole-cluster dropout, unequal cluster sizes, or small-cluster degrees of freedom.
- **Survival and non-inferiority:** `design: "survival"` with missing/invalid `eventProbability`, or `design: "non-inferiority"` with missing/invalid `margin`, returns `blocked` and no counts. With that prerequisite present, the status is `unsupported` and there are still no counts. These are guards, not calculators for those designs.

For the supported tests, use one nonblank label for each of `revision`, `outcome`, `unit`, `effectBasis`, and `varianceBasis`. Set `alpha` in `[0.000001, 0.5]` and `targetPower` above `alpha` and at most `0.999999`. The helper computes the two-sided normal critical value and finds the smallest integer analyzable count whose power meets the target. If `c` is the critical value and `d` is effect divided by the standard error at that count, the power is `Φ(d − c) + Φ(−d − c)`. Recruitment uses the exact integer ceiling of `analyzable / (1 − attrition)` per arm or across pairs, using the declared fraction (use `0/1` for none). Counts per arm or in pairs are bounded at one billion. Input errors and unsupported/blocked plans exit nonzero; a computed plan exits zero.

These calculations assume fixed prespecified inputs, known variance, and approximately normal test statistics. They do not estimate variance, replace unknown-SD tests, model the probability of retaining the stated count, correct for missing-data bias, or cover multiple or interim tests. Do not use an observed effect as if it were a prespecified planning assumption.
