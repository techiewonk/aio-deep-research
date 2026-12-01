# Statistical result acceptance fixtures

Use `node --test test/research-statistical-analysis/statistical-design-gates-and-estimate-export.test.mjs` from the checkout root. The fixture checks local arithmetic and export gates for fictional classroom, layout and inventory records. It does not validate a real analysis, support a scientific claim, or establish software parity.

## Reuse the existing checks

| Behavior | Checkout command | Canonical method |
| --- | --- | --- |
| Complex survey design | `node --test test/research-statistical-analysis/ordination-risk-sets-and-design-based-estimates.test.mjs` | [Taylor with-replacement variance](survey-design-and-response-audits.md#taylor-with-replacement-variance) |
| Topological stability | `node --test test/research-statistical-analysis/ordination-risk-sets-and-design-based-estimates.test.mjs` | [Topological stability](spatial-topology-and-design-based-estimates.md#topological-stability) |
| Multiple-imputation pooling | `node --test test/research-statistical-analysis/experiment-decision-anomaly-and-pooling-replay.test.mjs` | [Frozen fill pooling and shift sensitivity](missing-data-audits.md#frozen-fill-pooling-and-shift-sensitivity) |
| Quasi-experimental blockers | `node --test test/research-statistical-analysis/scripts/check-causal-receipts-and-measurement-handoffs.test.mjs test/research-study-design/scripts/check-quasi-experimental-identification-and-handoff.test.mjs` | [Staggered comparators and cutoff support](causal-design-acceptance.md#staggered-comparators-and-cutoff-support); [Weak instrument receipts](causal-design-acceptance.md#weak-instrument-receipts) |

## Missingness, count experiments and survey response

- **Fill ledger:** See [Single fill and donor lineage](missing-data-audits.md#single-fill-and-donor-lineage).
- **Item counts:** Compare treatment and control counts, each checked against its assigned list maximum. The two means are `2.5` and `1.5`; the difference is `1`. Flag when half or more of either arm is at its ceiling. In the separate sequence block, flag an absolute difference in first-position proportions exceeding `0.25`. These are independent limits; the audit does not rule out carryover or establish a sensitive-item prevalence interpretation.
- **Survey response:** See [Response mode and attrition](survey-design-and-response-audits.md#response-mode-and-attrition).

## Measurement and post-estimation checks

- **Two factors:** Freeze unit factor variances, positive anchor loadings, zero factor covariance and diagonal residuals. In the fixture, three nonzero within-factor cross-products per factor identify the three loadings with the orientation fixed. With unit item variances, the residual variances follow from `1 − loading²`. The alternative freeing all residual covariances has 27 parameters for 21 distinct covariance moments and is underidentified. Report `A3` as suspect: its three cross-block residual magnitudes exceed `0.2` under the pinned model. Do not silently refit or interpret structural or indirect effects.
- **CFA summaries:** Record the base specification and estimator labels. The fictional summaries yield a loading difference of `0.14` against tolerance `0.05` and identify a post-hoc residual correlation separately with its item pair and engine. Agreeing to tolerance would still not prove model equivalence. These are summary records, not engine runs.
- **Marginal effects:** For the frozen saturated logistic grid, the two strata have arm successes `(2,4)` and `(3,9)` out of ten per cell. The sample mix of `3:1` comes from the fictional target evaluation grid, not the balanced training cells. Marginalize probability differences, using fixed weights and independent-cell plug-in binomial variance for the Wald reference. Equal and sample schemes yield `(point,variance)` of `(0.4,0.0175)` and `(0.3,0.024375)`, respectively. Preserve grid ID and probability-difference scale for both intervals. These illustrative intervals are not a general recommendation for small binary samples.

## Comparison support and result handoff

- **Staggered adoption:** See [Cohort-time export binding](causal-design-acceptance.md#cohort-time-export-binding).
- **Subgroups and folds:** See [Overlap and leakage are independent](participant-fold-and-subgroup-support.md#overlap-and-leakage-are-independent).
- **Weak first stage:** See [Weak instrument receipts](causal-design-acceptance.md#weak-instrument-receipts).
- **Ranked list:** For office supply labels, order descending by score and then ascending ASCII label for ties. Update by `1/2` on a hit and `−1/3` on a miss. The signed running-score trace is `−1/3, 1/6, 2/3, 1/3, 0`, with peak `2/3` at `card`. Record SHA-256 of the exact UTF-8 serialized input and exact implementation bytes (no external library). The trace does not give significance or biological enrichment.
