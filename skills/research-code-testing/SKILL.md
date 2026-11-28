---
name: research-code-testing
description: Check a research software change with frozen fixtures, meaningful negative cases, and assertions that distinguish an execution error from a valid research result.
---

# Test research software behavior

Write a fixture contract that names the behavior under test, the data version, the computed field, and what failure would look like. Start with values that can be checked without trusting the implementation. When repairing a defect, record the observed failure of the targeted assertion before changing code; for a behavior-preserving refactor, record the passing baseline instead.

For the paired pilot, keep these checks separate:

| Case | Expected outcome |
|---|---|
| Signed differences `2`, `-1`, `2` | Three pairs, total `3`, descriptive mean `1`. |
| Equal candidate and baseline | A completed run with a zero difference, not a failed run. |
| Missing or nonnumeric measurement | A failed input check with a reason; no compared estimate. |
| Same values, different fixture bytes | A previous verification does not silently apply to the new input digest. |

Record the test command, fixture and code revisions, assertion, observed status, and any checks not run. An environment error is not evidence that the assertion detected its intended defect. If a tolerance or method must change, log why and run both the prior and revised checks where relevant.
