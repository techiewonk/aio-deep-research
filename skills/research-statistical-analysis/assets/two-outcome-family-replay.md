# Two-outcome family replay

The two layouts are alternative synthetic studies, not one study or one four-test family. In each layout the two named outcomes, `primary` and `secondary`, are both confirmatory. Before looking at the scores, fix one family containing both outcomes, two-sided zero-mean-contrast nulls, and Holm adjustment at family alpha 0.05. No missing, substituted, duplicated, or post hoc family members are allowed. Adjust within each layout, never across layouts. Despite the outcome names, neither test is a gatekeeper for the other.

- **Independent units (`independent`):** Each row is one device in one of two disjoint arms. Use Welch's t for mean B minus mean A, in points, for each outcome. Retain arm sizes, means, sample variances, ranges and moment skewness; the first outcome has appreciably unequal variances. Independence and the approximation for the sampling means are design/model assumptions, not consequences of these diagnostics.
- **Repeated units (`repeated`):** Each device contributes one baseline and one candidate row, joined by ID, with candidate rows intentionally out of order. Use paired t for mean candidate minus baseline within device, in points, for each outcome. Retain the roster, differences, and difference summaries. The first outcome reuses the eight paired readings from [design-bound inference replay](design-bound-inference-replay.md). Devices must be independent of one another; the small-sample t model assumes approximately normal differences. A missing, duplicate, or altered pairing key blocks the paired result, never triggering an independent fallback.

These are fixed routes, not tests selected after looking at the diagnostics or p-values. The summaries are descriptive checks, not tests of model validity. With real data, investigate dependence, missingness, extreme observations and model fit before relying on these routes; withhold inference if its assumptions are not defensible.

## Frozen input

The score columns are in family order. In each independent arm, row position indexes a different device; no positions are paired across arms. In the repeated layout, each row starts with a device key. The checker pins the declaration and each layout's records separately, so a corrupted repeated key cannot change the independent result.

```two-outcome-family-v1
{"schemaVersion":1,"family":{"outcomes":["primary","secondary"],"alternative":"two-sided","method":"Holm","alpha":0.05},"independent":{"A":[[3,9],[6,7],[5,8],[6,10],[0,6],[6,11],[3,4],[7,12],[4,5],[0,10],[2,7],[3,8]],"B":[[2,10],[8,6],[8,9],[12,12],[12,7],[4,11],[2,8],[4,9],[10,6],[12,12],[8,8],[6,9],[10,13],[2,10]]},"repeated":{"baseline":[["P01",11,36],["P02",16,32],["P03",21,28],["P04",25,27],["P05",32,22],["P06",38,20],["P07",43,16],["P08",49,11]],"candidate":[["P04",27,29],["P01",10,42],["P08",55,19],["P03",22,28],["P07",46,20],["P02",16,36],["P06",41,30],["P05",34,20]]}}
```

## Reference results

| Layout | Outcome | Effect (points) | Marginal 95% CI (points) | Raw p | Holm p | Reject at family alpha 0.05? |
| --- | --- | ---: | --- | ---: | ---: | --- |
| Independent | primary | 3.392857 | [0.853296, 5.932418] | 0.011162 | 0.022323 | Yes |
| Independent | secondary | 1.202381 | [-0.692748, 3.097510] | 0.202050 | 0.202050 | No |
| Repeated | primary | 2.000000 | [0.212512, 3.787488] | 0.033146 | 0.050927 | No |
| Repeated | secondary | 4.000000 | [0.655916, 7.344084] | 0.025464 | 0.050927 | No |

The interval for each effect is marginal, not simultaneous or Holm-inverted. In the repeated layout both marginal intervals exclude zero, but neither adjusted test rejects. Sort raw p-values ascending, double and cap the smaller at 1, then assign the larger raw p-value or the first adjusted value, whichever is greater, to the second rank. Map the results back to outcome IDs. The repeated layout reverses the p-value order relative to the declaration and exercises that cumulative maximum. Non-rejection does not establish no effect or equivalence.

Reference values were computed locally with SciPy 1.15.3: `ttest_ind(B, A, equal_var=False, axis=0)` or `ttest_rel(candidate_aligned, baseline, axis=0)`, followed by each result's `confidence_interval(confidence_level=0.95)` and the two-rank Holm calculation above. Differences were keyed before passing the aligned rows to SciPy. The Node checker uses its own bounded numerical integration for t probabilities and quantiles; SciPy is not a runtime dependency.

## Run

From the skill directory (POSIX shell):

```sh
node scripts/check-two-outcome-family-replay.mjs independent < assets/two-outcome-family-replay.md
node scripts/check-two-outcome-family-replay.mjs repeated < assets/two-outcome-family-replay.md
```

Each run emits one JSON record with the declaration, route-specific fixture hash, estimand, diagnostics, and both results. Rejected input produces no result. This is a bounded replay, not a general-purpose test-selection engine: it does not verify actual prespecification, sample justification, statistical assumptions, simultaneous coverage, or applicability to other records.
