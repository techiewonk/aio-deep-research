# Specification and reporting checks

From the checkout root, run the synthetic examples and the existing sensitivity handoff checks with Node:

```sh
node --test test/research-sensitivity-analysis/scripts/check-specification-multiverse-and-reporting-audit.test.mjs test/research-sensitivity-analysis/scripts/check-sensitivity-handoff.test.mjs
```

The companion module at `skills/research-sensitivity-analysis/scripts/check-specification-multiverse-and-reporting-audit.mjs` exports functions for normalized records. It is not a command-line parser. The examples use fictional data and supplied revision locators; these locators do not authenticate artifacts or establish registration timing.

## Compare fits on the right rows

- `specificationLedger([original, common, adjusted])` records each frozen fit in a separate slot. Supply unique row IDs, the reported count, coefficient, interval (`null` if unavailable), SE if recorded, fixed effects, clustering, a common estimand key, blocks and a source locator. The common baseline must keep the original model blocks and use a subset of the original rows. The adjusted fit must use the same common rows and append one block. A missing SE becomes `null` with status `unknown`; a recorded zero stays zero.
- Read `sample` as restricted baseline minus original baseline, and `sameSampleAdjustment` as adjusted minus restricted baseline. The total includes both changes; neither contrast establishes a causal effect of changing the model. If the estimand, fixed effects or clustering have changed, record those as separate specification changes, not as this one-block comparison.
- `refitCartLedger(rows, source)` demonstrates the refit for bounded synthetic rows (`id`, `x` coded `−1/+1`, integer `y`, `z` coded `0/1` or missing). It uses intercept OLS without fixed effects or clustering. The slope is per coded unit of `x`, not the full `−1` to `+1` contrast. Use original rows for the first fit and complete rows for both remaining fits. Zero `z` is observed. The example drops 20 of 28 rows and gives slopes `9`, `4`, and `2`; the refit does not compute intervals or SEs. Do not equate these refits with the separate frozen source rows that carry fixed-effects, clustering and interval metadata.
- `multiverseLedger(plan, runs)` preserves predeclared plan order. Supply one admissible primary, a shared estimand on eligible plan and run rows, one completed or failed record per admissible specification, and reasons for exclusions. A failed run is distinct from an estimate of zero. Ineligible specifications have no run; the output does not rank by typicality or significance.

## Check reporting and references

- `auditReporting(plan, ledger, draft)` joins normalized rows by specification ID. Freeze the plan roles and ledger outcomes before comparing to draft roles. Preserve the three source locators where available. A registered outcome recorded as `null` can be flagged as omitted; the checker does not label a result null from a p-value. Labeling a later alternative confirmatory is a separate discrepancy. Keep correctly labeled exploration in its own list. Free-text extraction and verification of actual registration are not included.
- `reviewReference({ frozen, observed, alert })` compares the supplied ID and revision of a frozen reference to the ID and revision associated with a fictional table, and retains the alert's row locator. A mismatch blocks comparison; a match establishes only reference identity. This does not calculate a welfare score, forecast, or make any endpoint decision. Native welfare assessment, human review and approved endpoint decisions are outside the check.
- `describeToyDistribution(values)` reports counts relative to uniform expectations for `[0, .04)`, `[.04, .05)`, and `[.05, .06)`. The seeded fixtures contrast uniform values, a localized boundary distortion, and broad excess from a simulated follow-up subset. These shape labels describe only the inspected windows. They are not a calibrated inferential test and cannot identify a reporting or continuation mechanism or attribute individual misconduct.
- `omissionReport({ baseline, roster, runs }, draftSentence)` reconciles completed leave-one-out runs against the expected study IDs, run locators and synthesis context. It reports the largest absolute change in supplied point estimates (ties at Node number precision are retained), with the source interval for each selected run. The draft check compares exactly with the generated sentence; unsupported wording is not verified. Review arbitrary prose manually. The helper does not fit or verify a native meta-analysis, change the synthesis method, or infer causation from influence.

Keep real data permissions, native-runtime results, artifact authenticity, cross-runtime agreement and human or external decisions open unless you have separate evidence.
