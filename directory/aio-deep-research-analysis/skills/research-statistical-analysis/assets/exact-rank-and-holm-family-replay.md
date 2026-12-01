# Exact rank and Holm family replay

Use this replay to check small-sample exact rank tests and a predeclared Holm FWER comparison family on fictional educational records. Reuse [comparison-family planning](comparison-family.md) for declaring decisions and adjustment families before inspecting outcomes.

## Rank inference and observables

- **Independent two-group comparison:** Use midrank Mann–Whitney `U` oriented to the first group and report `2U/(n₁n₂) − 1`, where ties contribute one half of a win. For `[1, 2]` vs `[2, 3]`, `U = 0.5`, the rank-biserial effect is `-0.75`, and `4` of `6` label allocations are at least as extreme by distance from the null center.
- **Paired observations:** Use Wilcoxon signed ranks of nonzero within-pair differences, including midranks of tied magnitudes, and report `(W+ − W−)/(W+ + W−)`. For `[-1, 2, 2, 0]`, nonzero magnitudes yield ranks `(1, 2.5, 2.5)`, `W+ = 5`, the effect is `2/3`, and `4` of `8` sign assignments are at least as extreme.
- **Three independent groups and Holm family:** On `A = [1, 2, 3, 4]`, `B = [5, 6, 7, 8]`, `C = [9, 10, 11, 12]`, record the Kruskal–Wallis omnibus statistic (`H = 128/13` for rank means `2.5, 6.5, 10.5`) separately and run all three pairwise exact rank tests (`A:B`, `A:C`, `B:C`) as one Holm FWER family. Each pair has `effect = -1`, raw exact two-sided `p = 2/70` (the two fully separated allocations out of `C(8,4)`), and Holm monotone-max adjusted `p = 3/35`.

## Assumptions and negative controls

- The exact two-sided checks include all assignments at least as extreme by distance from the null center. They require exchangeable group labels or fair independent signs under the respective null, not merely ordinal inputs. Neither test unconditionally tests equality of medians.
- In this fixture, the Kruskal–Wallis omnibus statistic is separate and is not a selection gate for pairwise contrasts.
- Exact enumeration is for these small cases only; do not apply the untied omnibus formula on tied ranks without tie correction. These numbers verify the calculations, not a population inference.

## Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, human behavior, or scientific support.
