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

Use the [owned test-gate replay](references.md#owned-test-gate-coverage) to verify schema rejection and independent recomputation separately from unit tests. Keep skipped checks, unowned rules, and unverified dependencies visible.

- [Check the mobile empty-state fixture](references.md#mobile-empty-state-and-caution): keep empty-state explanation, hidden uncertainty, and recovery distinct from chart keyboard checks. The fixture models visibility and focus; browser behavior still needs verification.
- [Replay weighted batch state](references.md#weighted-batch-state-replay): retain merge membership and exclusions. Matching aggregate numbers do not establish that the samples match.
- [Check revision-bound test history](references.md#revision-bound-test-gate-history): keep filtered and planned checks out of current coverage, and compare timing only across matching cache states.
- [Check test boundary substitutions](references.md#test-boundary-substitution-coverage): credit only the exercised calculation or unit behavior. A mock output does not verify persistence, delivery, CLI entry, or a host dialog.

Record the test command, fixture and code revisions, assertion, observed status, and any checks not run. An environment error is not evidence that the assertion detected its intended defect. If a tolerance or method must change, log why and run both the prior and revised checks where relevant.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
