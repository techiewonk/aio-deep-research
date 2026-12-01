# research-contribution-narrative references

Worked examples and method guides for the research-contribution-narrative skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="contribution-narrative-example"></a>

## Worked example: reframing a draft around its strongest contribution

The study and numbers are fictional.

### Situation

A draft set out to build a faster sentence-embedding model. Final results:

| Comparison | Result |
|---|---|
| Speed versus the standard model | 1.3× faster |
| Accuracy on short-text benchmarks | Equal within error |
| Accuracy on long documents | 6 points lower |
| Memory use | 4× lower |
| Runs on a phone without a server | Yes; the standard model does not |

The draft's abstract led with speed ("a faster embedding model"), described the project chronologically, and ended with "unfortunately, performance on long documents still lags behind."

### Step 1: candidate contributions

| Candidate | Strongest evidence | Directness |
|---|---|---|
| Faster model | 1.3× speedup | Modest; not the clearest advantage |
| Smaller memory footprint | 4× lower memory | Direct and large |
| On-device embedding without a server | Runs on a phone; standard model does not | Direct, and a new capability |

Headline chosen: **embedding on the device itself, with short-text accuracy equal to the standard model.** Memory is the mechanism; speed is a secondary benefit.

### Step 2: the comparison the paper wins

Short-text retrieval on device, under a 512 MB memory budget. The long-document result is reported with its scope, not hidden.

### Revised abstract (excerpt)

> We present a sentence-embedding model that runs entirely on a phone, using 4× less memory than the standard model while matching its accuracy on short-text retrieval. On long documents, accuracy is 6 points lower, which bounds the model to short-text use. …

### Integrity guard

| Item | Type | After (location) | Consequence stated? |
|---|---|---|---|
| Long-document accuracy 6 points lower | limitation | Abstract scope sentence; Results Table 4; Limitations ¶1 | Yes: restricts the claim to short text |
| An earlier pruning approach failed | failed analysis | Appendix B, as a negative result | Yes: explains a design choice |

No result was dropped, and the headline claim is narrowed to short text because the long-document result would otherwise contradict it.

<a id="defensive-wording-guide"></a>

## Defensive wording guide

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

<a id="honest-framing-guard"></a>

## Integrity guard for narrative revisions

Run this check before handing off any reframed draft. Strong framing is acceptable only while every reader can still find what limits the claims.

### Inventory table

List every item from the evidence record and where it appears in the revised draft.

| Item | Type | Before (location) | After (location) | Consequence for claims stated? |
|---|---|---|---|---|
| … | limitation / deviation / null result / failed analysis / excluded data | … | … | yes / no |

### Rules

1. **Nothing disappears.** Every limitation, deviation, null result, and excluded analysis in the evidence record appears in the revised draft, the supplement, or a linked record.
2. **Consequences stay attached.** Each item says which claim it affects and how. Moving a limitation to the discussion is fine; separating it from its consequence is not.
3. **Headline claims absorb critical limits.** If a limitation would change the headline claim, narrow the headline claim (scope, population, condition) rather than relying on the discussion to correct it.
4. **Reframing is not reselection.** Choosing which result to lead with is framing. Dropping planned analyses, outcomes, or comparisons that did not favor the method is selective reporting and is not allowed.
5. **Required sections stay complete.** Venue-required limitation statements, reporting checklists, and preregistration deviations remain complete.
6. **Rebuttals follow the same rules.** A response to reviewers may emphasize strengths and correct misreadings, but it may not deny a limitation the evidence shows.

A draft passes when every row has an "after" location and "yes" in the last column, and no rule is broken.
