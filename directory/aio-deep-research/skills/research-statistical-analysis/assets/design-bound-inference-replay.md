# Design-bound inference replay

This replay uses invented device scores and event flags. The unit, contrast, two-sided alpha of 0.05, and method are fixed by each scenario, not selected by a normality test, variance test, or the observed p-value. The three scenarios are separate exercises, not a family of tests about one study.

- **Independent scores — Welch t.** Each device contributes one score to one of two disjoint arms. Estimate mean B minus mean A in points. The seeded scores are right-skewed (moment skewness about 0.65 and 1.26), with unequal sample sizes and variances (about 9.84 and 38.35 points squared). Use Welch rather than pooling: it retains the mean contrast without assuming equal variances. With 30 and 40 devices and bounded scores, use a sampling-mean approximation, not an exact small-sample claim. If severe tails, dependence, or influential points make that approximation untenable in a real study, withhold this analysis and revisit the design. A prespecified within-arm bootstrap of device means could retain the contrast if the units are independent and there are enough of them to represent the tails; an unqualified rank test would change the target. This replay does not execute such a bootstrap.
- **Repeated scores — paired t.** The same device supplies baseline and candidate scores. One device pair, not one reading, contributes one candidate-minus-baseline difference. Pair IDs establish the join and candidate rows are intentionally out of order. The target is the population mean within-device change, not a between-device or causal effect. Assume independent devices and approximately normal differences for this eight-pair illustration; the fixture does not establish that assumption. An unmatched or duplicate ID blocks inference, with no independent-analysis fallback. If the difference model fails, withhold the paired t result; a paired assignment test would need a defensible within-pair randomization and a separately stated sharp null, neither supplied here.
- **Sparse binary events — Fisher exact.** Each independent device has one event flag. Estimate B minus A event risk in percentage points. In this prespecified sparse scenario, a normal two-proportion test would rely on unstable approximations with only three events and a zero cell. Use a two-sided Fisher test conditional on margins (sum probabilities no greater than the observed table's probability) for equality of event risks. Report a separate conservative 95% risk-difference interval: use two 97.5% exact binomial intervals and subtract opposite endpoints. It is not a Fisher-inverted risk-difference interval.

## Frozen inputs

The first two score vectors use seed `27`: advance `state = (17 * state + 43) mod 97`, then score `state mod 7` plus 8 when `state mod 9` is zero. Use the first 30 scores for A and the next 40 transformed to `2 + 2 * score` for B. The generator freezes the exercise, not a claim of real random sampling. The planning row gives A and B counts, A and B assumed SDs (points), alpha, target power, and target effect (points), in that order.

```design-bound-inference-v1
seed|27
independent-A|3,6,5,6,0,6,3,13,4,0,2,3,8,5,3,1,4,2,10,6,6,6,5,5,8,1,4,10,2,0
independent-B|2,8,8,12,12,4,2,4,10,20,8,6,10,2,8,8,12,10,2,8,10,26,6,8,14,10,12,6,4,2,6,26,14,6,12,2,2,10,8,24
baseline|P01:11,P02:16,P03:21,P04:25,P05:32,P06:38,P07:43,P08:49
candidate|P04:27,P01:10,P08:55,P03:22,P07:46,P02:16,P06:41,P05:34
sparse-A|00000000
sparse-B|010010010
planning|30|40|4|8|0.05|0.80|4
```

## Results

| Design | Route | Effect unit | n A | n B | n pairs | Effect | 95% lower | 95% upper | Target |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| independent | welch-t | points | 30 | 40 | — | 4.533 | 2.265 | 6.802 | 4.000 |
| paired | paired-t | points | — | — | 8 | 2.000 | 0.213 | 3.787 | 2.000 |
| sparse | fisher-exact | percentage points | 8 | 9 | — | 33.333 | -36.388 | 73.895 | 20.000 |

The Welch statistic is 3.996 (df 60.697) and the paired statistic is 2.646 (df 7); both exceed their two-sided 5% critical magnitude. The sparse table has 0/8 versus 3/9 events; Fisher's two-sided p-value is 0.206. The intervals do not establish that any effect exceeds its stated target. Non-rejection in the sparse case does not establish equivalence.

## Sample justification

For 30 and 40 devices, take planning SDs of 4 and 8 points, assumed before the replay and not estimated from the scores. The planning standard error is `sqrt(4²/30 + 8²/40) = 1.461` points. Under the known-variance normal approximation, use `(z(0.975) + z(0.80)) × SE = 4.092` points as a detectable effect. This gives at least 80% power in that model (the opposite tail adds a small amount); the 4-point target gives about 78.2%, so the fixed allocation falls short. This is not exact finite-sample Welch power, post hoc observed power, or a recruitment recommendation.

For the eight-device paired layout, an assumed difference SD of 2 points gives a planned t-interval half-width of 1.672 points, within a 1.7-point precision target; the observed half-width need not meet that target. This is precision planning, not power for the 2-point effect. The sparse denominators are fixed to demonstrate a zero cell and are not justified for detecting a 20-percentage-point effect.

## Run

From the skill directory in a POSIX shell:

```sh
node scripts/check-design-bound-inference-replay.mjs < assets/design-bound-inference-replay.md
```

The checker emits a JSON result with fixture and input hashes. It replays only these cases and uses fixed t multipliers for their degrees of freedom. It does not verify the surrounding prose, actual prespecification, sampling, assumptions, coverage, or applicability to other datasets.
