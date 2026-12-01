# Reproduction receipts for fictional results

Use the [base reproduction worklist](../SKILL.md) for generic identity and metric comparisons. Run the scoped fixtures from the checkout root:

```sh
node --test test/research-result-reproduction/scripts/check-design-population-and-numerical-balance.test.mjs test/research-result-reproduction/scripts/check-panel-pilot-reproduction.test.mjs
```

These are local checks on invented school, office, and mathematical records. They do not establish reproduction of a real study, independent human involvement, tool availability, or scientific support.

## Bind design, population, and evaluation before interpreting a match

- **Design trace:** Record each design choice as a versioned source locator, named configuration field, and expected value. Pin the split and metric separately. In the fictional handbook example, compare all configuration fields and require the changed fields to contain only the intended window setting. Retain the full configuration identity and a SHA-256 of the raw result bytes for each run; a newline change breaks the pinned byte comparison. Neither matched hashes nor a changed score excuse a different split or metric. See also the [benchmarking skill](../../research-algorithm-benchmarking/SKILL.md) for the full set of controls to check in a real comparison.
- **Population reconciliation:** Compare exact eligible IDs, exclusions by named attrition step, and variable identity before calling two outputs equivalent. Check only the named cells against their fixed tolerances. Two independent toy calculations can return the same slope on different samples; even a cell within tolerance cannot clear a substituted predictor or a changed attrition step. The [existing offline export fixture](panel-pilot-reproduction-and-export.md#offline-export-check) covers missing-group policy and standard-error convention: retaining a group with `n=0` and unmeasured statistics is not equivalent to silently dropping it. This is not evidence of genuine cross-runtime agreement.
- **Draft crosswalk:** Carry the frozen plan digest, the actual evaluation record digest, declared timing and evaluation type, the numerical replay status, all failed attempts, and reviewer independence status. A threshold selected after outcome access stays ineligible for confirmatory wording even when the count matches exactly. An exploratory evaluation with a failed rerun remains nonconfirmatory, with failure and absent review visible to the writer. Apply the [preregistration chronology rules](../../research-preregistration/SKILL.md) to authorized real records; this fixture does not authenticate timing, verify review, or approve wording.

## Check denominators, coordinates, and numerical balance separately

- **Nested filters:** Replay the stored parent and child rules on generic school-event scores under the frozen transform revision. Record the child numerator `2`, parent denominator `3`, and original event denominator `5`; do not use the global total for the parent-relative rate. Wrong parent or transform revision blocks the count comparison, even if the stored totals appear plausible.
- **Analytic line:** Freeze axis order, units, line coordinates, time points, and tolerance. The seeded line on the invented points field yields `[14, 16]` and `[22, 24]` at two times, with zero maximum absolute error. Reject swapped axes or missing units before comparing values, and treat a shifted line as a different sample.
- **Fraction grid:** On an abstract two-component grid, require finite fractions in `[0, 1]` and a sum of one within tolerance. Compare refinement only at matching coordinates under a separate tolerance. An invalid new midpoint can coexist with stable shared points; stability is neither conservation nor experimental evidence. No real material properties, phase-equilibrium model, or experimental evidence are supplied.

## Clean rebuild evidence still open

The [existing rebuild notes](seeded-replay-and-model-receipt-fixtures.md#native-checks-still-open) distinguish a fresh notebook replay from cached state, and locked-report restoration from regeneration. No native notebook, pinned R report, or pinned toolchain rebuild is evidenced here. For notebooks, retain the actual clean ordered execution outcome, kernel and dependency identities, parameters and seed, and regenerated export status and digest. For a locked report, retain the restoration result separately, check declared input closure, and compare regenerated table bytes to the pinned reference. For a toolchain, an actual clean rebuild under matched tool pins is required; a floating replacement is drift and matching an output or manifest digest alone cannot clear it.
