---
name: research-software-selection
description: Decide whether a research dependency is suitable by matching its behavior, permissions, and reproducibility to an explicit study requirement.
---

# Select software for a study

Create a decision record before adopting a library, adapter or baseline. Name the specific artifact it must produce and the environments in which that artifact must be reproducible.

| Decision field | Record |
|---|---|
| Required behavior | Known input, expected output and tolerance; reject a candidate that changes the meaning of the result. |
| Constraints | Permitted data, runtime, license, distribution and compute requirements. Identify who resolves unknown permissions. |
| Candidate evidence | Exact candidate revision, dependency footprint, and the local fixture outcome or reason it could not be evaluated. |
| Exit strategy | How to reproduce the result if this candidate becomes unavailable; note any conversion or adapter. |

Compare the current implementation with at least one credible alternative when the decision is consequential. Keep observed fixture output separate from supplier claims. Do not install or run unreviewed candidates just to fill a row. If no candidate meets a required constraint, record a blocked decision rather than weakening the constraint after seeing the result.

Use the [synthetic option scorecard](references.md#option-scorecard-sensitivity) to disclose weights, test rank reversals, and apply required vetoes before ranking. Unknown costs and missing measurements remain unknown; the toy results are not tool recommendations.

The [scorecard gates and preferences replay](references.md#scorecard-gates-and-preferences) checks mixed units, missing measurements, retention constraints, and conflicting preference judgments before releasing a ranking.

Use the [synthetic migration parity check](references.md#migration-metadata-parity-hold) to hold cutover when result numbers match but required metadata differs. Retain the active-study pin and proposed rollback owner without executing a rollback.

- [Check version-matched debugging evidence](references.md#version-matched-debug-evidence): a plausible workaround is not current evidence if its version or fixture binding differs.
- [Replay compute cost crossover](references.md#compute-cost-crossover-fixture): compare fixed workload levels and apply a nonnegotiable quality floor before ranking.

For the paired synthetic pilot, a candidate must produce a signed candidate-minus-baseline difference, not the absolute difference. A fixture with a negative pair distinguishes the two even when both return numeric output. Hand off the chosen implementation, pinned fixture and reason for rejection of the closest alternative.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
