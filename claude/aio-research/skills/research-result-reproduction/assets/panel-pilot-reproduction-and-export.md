# Replay a fictional panel reproduction

From the checkout root, run:

```sh
node skills/research-result-reproduction/scripts/check-panel-pilot-reproduction.mjs
```

The command emits a plan, frozen source rows, result ledger, descriptive exhibit, and two offline export comparison receipts. It reads no external inputs. The script also exports `checkExhibit(exhibit)`: use it to check a retained copy against the current fixture. Only `matches-pinned-exhibit` passes. A current revision label alone is insufficient: the checker also compares the manifest, denominator, specification, estimates, diagnostics, interpretation, and caption. It checks this structured fixture, not arbitrary manuscript prose.

## What to check

- The fictional plan is dated 2021-01-01 and names 2021 and 2022 as pre-program years and 2023 as post-program. The complete-company rule yields 12 of 14 supplied rows and four of five companies. The entire outpost subgroup (company E) is lost: `E/2021` exists, `E/2022` has an unmeasured outcome, and `E/2023` is absent. `A/2021` is a measured zero and remains in the sample.
- The primary contrast is program minus comparison mean change from 2022 to 2023 among the retained companies. Its estimate is exactly zero on these inputs, not missing and not evidence of no causal effect. The matched-stratum sensitivity uses the same periods and target here because each retained stratum has one company per arm: its stratum contrasts are +1 and −1, yielding zero overall. Using 2021 instead of 2022 changes the contrast, so its +3 is separately labeled exploratory, never promoted to primary.
- The pretrend gap (+3) and negative-control placebo gap (+1) breach the plan's synthetic zero thresholds. Both failures stay in the result ledger with the attrition and sensitivity; the exhibit stays descriptive. The thresholds are fixture checks, not significance tests. No causal inference, uncertainty interval, or result beyond the complete sample is claimed.
- The exhibit uses the ledger's revision and plan/source digests. A prior source revision changes an excluded value and leaves the displayed estimates unchanged; its exhibit is still stale. Replacing the current denominator with the original 14 rows/five companies, or changing its displayed primary specification, also fails. Digests pin the script's JSON records, not independently authenticated dates or runtime identities.

## Offline export check

The before/after receipts compare fictional records, not runtime executions. Before repair both exports agree on eligible groups (headline `n=2`, estimate 2, SE 1; zero `n=2`, estimate 0, SE 0), but one drops the all-missing `unmeasured` group and declares a different missing-group policy. The receipt reports `mismatch`. The repaired record retains `unmeasured` with `n=0` and null estimate and SE; eligible groups and the declared sample-SD-over-square-root-n convention match, yielding `recorded-values-reconciled`. Matching values with a different SE convention do not pass.

Native Stata, R, StatsPAI, and Python execution, independent runtime equivalence (including missing-value and join semantics), and external or human validation were not observed. The fixture does not substitute for those checks or reproduce a published study.
