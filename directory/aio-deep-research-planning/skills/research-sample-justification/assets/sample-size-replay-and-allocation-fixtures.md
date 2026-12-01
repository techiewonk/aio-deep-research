# Synthetic sample-justification fixtures

From the repository root:

```sh
node --test test/research-sample-justification/scripts/check-sample-size-replay-and-allocation-fixtures.test.mjs
```

The existing `plan-precision.mjs` handles a fixed-width target for one mean, including attrition. It does not supply the two-arm power, simulation, allocation, or inference receipts below. The [fixture module](../scripts/check-sample-size-replay-and-allocation-fixtures.mjs) returns ordered, plain objects from `replayFirst()` and `replaySecond()`. All inputs and reviewer/site names are fictional. These are planning and replay examples, not evidence from any study.

## First fragment (`F-0640739c5e58487a`)

| Criterion digest prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| `1eeacfbe` | With seed 202607, 504 of 10,000 null draws reject at the sole scheduled look (40): estimate 0.0504, Monte Carlo SE 0.0021876892. The run requesting looks 40 and 60 returns a schedule mismatch and no estimate. | A separate BigInt reference replay gives the same 504 rejections; the discrete null reference probability is 0.05000000004656613. The scheduled and rejected cases are the same pair used for the original criterion. |
| `50d5da43` | Known SD 1, two-sided alpha 0.05, target power 0.8, mean difference 0.5: about 62.791 units per arm before rounding, 63 per arm (126 total) after rounding; the numeric reference gives the same rounded count. | Shared power checks below. |
| `5dfaacd9` | For the same equal-allocation, two-sided known-SD z test, effect 0.5 needs 63 analyzable per arm; 10% and 20% attrition require 70 and 79 recruits per arm, respectively. Effect 0.7 needs 33 analyzable per arm; the same rates require 37 and 42 recruits per arm. Totals are twice the per-arm values. | Shared power checks below. |
| `6924cf84` | At 20% attrition, plan 100 recruits for 80 analyzable. The approximate minimum detectable effect is 0.626453 at analyzed N=80 and 0.700396 at analyzed N=64. Enrollment N=100 is not a denominator in either calculation. | Shared power checks below. |

The simulation draws one discrete uniform null p-value per replicate using a fixed 32-bit generator and rejects when p < 0.05. Its binomial Monte Carlo SE is `sqrt(p_hat * (1 − p_hat) / replicates)`; it quantifies simulation uncertainty, not uncertainty about a real treatment effect. This checks a one-look schedule, not multi-look error control or the performance of a real adaptive design.

The known-SD planning approximation uses `2 × [SD × (z_(1−alpha/2) + z_power) / effect]^2` and rounds analyzable counts up separately by arm. Recruitment rounds each analyzable arm up again after dividing by its retention fraction. The minimum detectable effect inverts the same approximation using the number analyzed in each arm. Neither is a small-sample t-test calculation or an exact inversion of two-sided power.

### Shared power checks

- 80 analyzable (40 per arm) at 20% attrition needs 100 recruits (50 per arm).
- For equal clusters of size 10, `1 + (10 − 1) × ICC` changes from 1 to 1.45 as ICC changes from 0 to 0.05. Rounding up to whole clusters per arm increases the analyzable requirement from 8 clusters (80 units) to 12 (120 units). This inflation illustrates only the equal-size cluster approximation.
- The event-driven scenario lacks an event probability; the noninferiority scenario lacks a margin. Each is blocked without an N. A supplied assumption would not make either an implemented design calculator.

## Second fragment (`F-081b4380526c93d1`)

| Criterion digest prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| `c1af847f` | The frozen 80-analyzable target yields 90 recruits at 10% attrition and 100 at 20%. Missing, self-issued, stale, or mismatched fixture review leaves the effect unconfirmed and the plan proposed. Only a matching confirmation from the separate fictional reviewer yields the toy approval label. | Shared power checks above. |
| `d6a04be6` | For a finite population of 200, the SRS planning correction `ceil(200 × 100 / (200 + 100 − 1))` reduces 100 to 67. Proportional allocation would put 7 in the 20-person stratum; a floor of 15 changes the split to 15/52. A floor of 21, or floors summing above 67, blocks allocation. | Shared power checks above. |
| `669da956` | Fictional Campus U uses stratified random selection from the full-time roster, omitting part-time learners. The day stratum has 4/40 nonresponses; evening has 18/30, exceeding the declared 40% threshold. The receipt limits description to responding full-time learners. | Frame omission and evening nonresponse are separate scope limits; the receipt forbids generalization to all learners. |
| `9931ea88` | The memo predeclares a count of visible markers on ten matched ledger entries. Based on predicted separation between the claim and its rival, eligible sites rank Birch (7), Alder (5), Cedar (3). Birch is a diagnostic selection, not a representative site. No audit result was observed. | The diagnostic ID, ranking and selection are retained. Three or fewer visible markers among the ten entries at Birch would count against the claim. |

The finite-population correction sets a toy total under simple random sampling; the constrained split does not independently demonstrate precision for a stratified estimator. Neither an allocation, an inference receipt nor a matching toy reviewer record establishes causality, human evidence, real authorization or clinical validity.
