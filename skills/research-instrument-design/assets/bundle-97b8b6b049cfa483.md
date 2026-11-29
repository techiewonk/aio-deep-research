# R16 instrument checks: scoring, invariance and screener routing

From the repository root, run `node --test test/bundle-97b8b6b049cfa483.test.mjs`. The test imports the bundled `check-bundle-97b8b6b049cfa483.mjs` checker and uses only fixed fictional records. This is a worked review receipt, not a configurable survey engine or a model fit. Provenance: frozen acceptance packet `B-97b8b6b049cfa483`, snapshot `6a4d9dcac434dae6cc3d4ea39b4b172fb60248ee57b6574f26358be7ea33a10e`; no upstream implementation was consulted or adapted.

## F-8bfa73443d926e48 — Score and item audit

**Frozen scoring v1.0.0.** On the 1–5 scale, key B as `6 − raw B` and average the answered A/B/C items when at least two are present. Missing responses stay missing. Of eight rows, seven receive a score (sum `61/3`); p7 answers two items and scores 2. p8 answers only one and is excluded, not scored as zero. Cronbach's alpha uses only the six complete rows p1–p6. The candidate removal check uses those **same** six rows, even though p7 answered both retained items. Qualitative agreement comes from a separate set of four paired labels.

| Criterion prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| `568888ee` | p1 reverses from 5 to 1; p7 lacks C. The score denominator is 7; alpha is −3 on 6 rows, below the fixture floor of 0.70. Separately, Cohen's kappa is 0.5 on 4 label pairs. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |
| `86de8651` | Corrected B values are 1, 2, 3, 4, 5, 4, 2, and missing; p8 is excluded. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |
| `9fd70324` | The prior routing band exposes P on 5 rows and R on 1. Correlation with the A/B reference is 0 for P; R is below the five-pair minimum and has no estimate. Withhold both candidates; do not equate low exposure with poor response performance. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |
| `bc7d66bc` | With C, alpha is −3; without C it is 1 on the same rows. C's corrected item–rest correlation is −1. These are diagnostics, not a recommendation to revise the frozen score without further evidence. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |

## F-f8ea55e8fe40ff10 — Interpretation and screener readiness

The invariance check compares **supplied synthetic diagnostics**, not a model fit performed by the checker. CFI/RMSEA pairs are 0.98/0.04 and 0.97/0.05. The example uses a loading tolerance of 0.05 and a scalar tolerance of 0.10. B's intercept changes from 2.00 to 2.35 in the continuous example; its third threshold changes from 0.50 to 0.80 in the ordinal example. The metric check permits only a comparison of the supplied loading patterns. Missing fit, loadings, or scalar evidence does not clear the latent-means gate.

| Criterion prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| `d9035124` | `s-stale` stays pending: `chart.activityScore` is from day 12, outside days 13–20 inclusive, and `chart.checklistComplete` is missing. | `returning-fast-track` admits `s-bypass` despite its in-window score of 2 against the minimum of 6. The readiness result stays pending with the stale field and branch named; repairing the bypass does not resolve the stale record. |
| `1584e997` | Both groups meet the fixture's within-group fit rule; B's thresholds differ. Latent means remain blocked after the scoring checks pass. | Seven scored plus one excluded reconciles eight. In the continuous case, B's intercept mismatch blocks latent means despite passing the loading check. |
| `481039ee` | C has negative discrimination (−1); D aligns with the sorting anchor rather than the intended pattern reference in five paired records. Withhold the original total and D; retain only descriptions of A and keyed B for this fixture. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |
| `52086fd4` | Comparable loadings permit a loading-pattern comparison, not latent mean inference after the intercept check fails. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |

No human, clinical, causal, authorization, or native tool evidence is supplied or inferred. Actual model fitting, validation, and pilot or enrollment readiness are outside this receipt.
