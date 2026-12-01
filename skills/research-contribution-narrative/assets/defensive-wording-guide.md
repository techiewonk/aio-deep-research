# Defensive wording guide

Defensive writing weakens a paper without making it more honest. Replace it with plain, calibrated statements. The right-hand column keeps the same information.

| Pattern | Example | Calibrated replacement |
|---|---|---|
| Apologetic adverb | "Unfortunately, our method only achieves 71% on B." | "On B, the method reaches 71% (baseline 74%); B's long documents exceed the context the method was designed for." |
| Minimizer | "We merely add a filtering step." | "We add a filtering step that removes 60% of label errors." |
| Stacked hedges | "This may possibly suggest a potential improvement." | "This suggests an improvement" (indirect evidence) or "This shows an improvement" (direct evidence). |
| Unprompted self-attack in the abstract or introduction | "Although our evaluation is limited and our baselines are weak, …" | State the scope in the scope sentence ("on three English benchmarks") and give limitations their full treatment in the limitations section. |
| Lab diary | "We first tried X, which failed, then Y, then finally Z." | "Z works because …" Report X and Y as ablations or negative results if they inform the reader. |
| Vague loss | "Performance drops somewhat on noisy data." | "Accuracy falls from 88% to 79% at 20% label noise." |
| Pre-emptive concession to a reviewer | "Reviewers may object that the dataset is small." | "The dataset has 312 cases; Section 5 gives the power analysis and the effects it can detect." |

What is not defensive writing, and must stay:

- A limitation stated with its consequence ("Results apply to adults; the trial excluded participants under 18").
- A null or negative result reported where it was planned ("H2 was not supported; difference 0.4 points, 95% CI −1.1 to 1.9").
- A protocol deviation and its effect on the analysis.
- Uncertainty intervals, and calibrated verbs where the evidence is indirect.
