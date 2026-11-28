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

For the paired synthetic pilot, a candidate must produce a signed candidate-minus-baseline difference, not the absolute difference. A fixture with a negative pair distinguishes the two even when both return numeric output. Hand off the chosen implementation, pinned fixture and reason for rejection of the closest alternative.
