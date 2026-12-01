# Resampling unit and planned precision

Run the bounded synthetic checks from the installed `research-statistical-analysis` skill directory:

```sh
node scripts/check-resampling-unit-and-precision-replay.mjs < assets/resampling-unit-and-precision-replay.md
node scripts/check-design-bound-inference-replay.mjs < assets/design-bound-inference-replay.md
```

On shells without `<`, pipe the Markdown as UTF-8 text. The second command reuses the [design-bound replay](design-bound-inference-replay.md) for observed sparse-binary and continuous estimates, plus the control that distinguishes independent Welch inference from paired inference by device ID. The first command reports the additional checks below. Neither command selects methods for arbitrary data.

## Prespecified fallback: skewed independent groups

The target in this demonstration is the population median in B minus the population median in A, in points. The shape check and sample-size cutoff are fixture rules, not general decision thresholds. Use the rank-based fallback when the smaller group has fewer than 10 observations and both right tails (`max − median`) are more than three times their left tails (`median − min`). Do not switch from a mean estimand to a median after seeing the data. No other branch is implemented for this target.

Generate the two synthetic samples with separate xorshift32 streams (shifts 13, 17, 5), mapping each updated unsigned state `s` to `100*(s/2^32)^4`, with an added 2 points for B. These are reproducibility fixtures, not actual independent samples. Under the motivating model (IID observations with a continuous distribution within each of two independent arms), select the tightest central order-statistic interval in each arm whose binomial coverage is at least 97.5%. Subtract opposite endpoints for a conservative interval for the median difference. This is an unconditional coverage bound for the fixed procedure, not coverage conditional on passing the shape check. It gives ranks 1 and 7 for A, ranks 2 and 11 for B, and a coverage lower bound of `4006/4096`. The difference is about `4.477100` points with endpoints `[-72.528770, 86.246569]`; the wide interval is part of the result.

## Resample people, not measurements

Each row below gives `[row ID, participant ID, latency change (ms), score change (points)]`. Within each person, average over both visits for each endpoint, then give people equal weight. Each of 2,048 bootstrap replicates draws four participant IDs with replacement from the sorted roster using the top two bits of each updated xorshift32 state. A repeated ID contributes both visits a second time. The same draws serve both endpoints. The first-draw checkpoint names IDs, never visit-row keys; the ledger also hashes all draws in order (UTF-8 compact JSON, no trailing newline).

Report the full prespecified two-endpoint family, including the endpoint with zero estimate. Use equal-tailed percentile intervals at the nominal Bonferroni per-endpoint level of 97.5% (family target 95%); quantiles use the inverse empirical CDF, not interpolation. This is an approximate interval family, not a guarantee of simultaneous coverage with four participants. The latency estimate is `7` ms with interval `[1.5, 13.5]` ms; the score estimate is `0` points with interval `[-1.5, 1.5]` points. No hypothesis tests or equivalence claims are made for this family.

## Compare planned precision

These scenarios use fixed planning inputs, not variances or event rates estimated from the observed replay. For the sparse binary risk difference (B minus A), set illustrative anticipated rates to `0` and `1/9` and evaluate the resulting integer counts at each design size. Project half the width of the conservative risk-difference interval (subtract two 97.5% Clopper–Pearson intervals). At `(8, 9)` and `(16, 18)` units this is about `47.512` and `30.547` percentage points, respectively, against a target of 45 percentage points. This is scenario-specific width, neither expected width over future samples nor a guarantee.

For the independent continuous mean difference, use a 95% known-SD normal planning model with arm SDs 4 and 8. Project `z(.975)*sqrt(4^2/nA + 8^2/nB)`; at `(30, 40)` and `(60, 80)` units the half-widths are about `2.863` and `2.024` points, respectively, against a 2.5-point target. In the observed analysis SDs are estimated and the existing replay uses Welch instead. Compare changes within each estimand and unit, not the absolute widths across scales. Neither calculation is a power or sample-size recommendation.

## Frozen synthetic declaration

Only the canonical single-line JSON below is accepted. Its SHA-256 binds all seeds, sample sizes, checkpoint, repeated observations, and planning inputs. The checker emits no result for an altered declaration.

```json
{"schemaVersion":1,"skewed":{"seeds":[17029,20973],"sizes":[7,12]},"bootstrap":{"unit":"participant-id","seed":60629,"replicates":2048,"firstDraw":["P3","P1","P1","P1"],"rows":[["R1","P1",-9,-18],["R2","P2",-7,-22],["R3","P3",-1,-20],["R4","P4",5,-20],["R5","P1",11,22],["R6","P2",13,18],["R7","P3",19,20],["R8","P4",25,20]]},"planning":{"sparse":{"rates":[[0,1],[1,9]],"designs":[[8,9],[16,18]],"targetHalfWidth":45},"continuous":{"sigmas":[4,8],"designs":[[30,40],[60,80]],"targetHalfWidth":2.5}}}
```
