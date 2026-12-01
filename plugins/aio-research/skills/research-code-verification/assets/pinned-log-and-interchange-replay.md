# Verify research handoff boundaries

A pass belongs to the action, artifact, or calculation actually checked. Before judging readiness, pin the candidate and its inputs, list the required checks, and distinguish a mismatch from missing evidence. The examples below use fictional records only.

From the checkout root with Node.js 22 or newer:

```sh
node skills/research-code-verification/scripts/check-pinned-log-and-interchange-replay.mjs
node --test test/research-code-verification/pinned-log-and-interchange-replay.test.mjs
```

## Use the existing checks for operator paths and notebook freshness

- [Journey and coverage receipts](driven-journey-coverage-and-run-log-evidence.md#compare-declarations-with-observed-actions): state versus driven action, permissions, and candidate-specific recovery.
- [Notebook preflight](convergence-and-notebook-preflight-replay.md#keep-distinct-checks-distinct): freshness, missing outputs, and present zero.

## Identify the log before locating or previewing evidence

See [log identity, search and resume, and sharing previews](driven-journey-coverage-and-run-log-evidence.md#distinguish-log-review-from-export-and-runtime-readiness) for the log checks exercised by the command above. A reviewed log does not establish export or runtime readiness.

## Compare compatible records and keep gaps explicit

| Check | Decision in the fixture |
|---|---|
| Before/after reconciliation | The same input has one wait shorter than five minutes and two waits at most five minutes, a change of `+1` from the boundary rule. The untracked helper has no comparable prior output; its impact is unknown, not zero. |
| Matrix interchange | The `2 × 3` classroom-by-week matrix preserves its axes and `NA` at zero-based position `[0,1]` after JSON round trip. A transpose keeps the values but moves the sentinel and changes the shape and axes; reject it. |
| Tree interchange | A fictional four-tip plant tree preserves tip labels and its unrooted split after JSON round trip. Compare lengths only on shared edges: changing the internal length leaves the split intact, whereas swapping tips across the split changes topology. This verifies only the toy quartet representation, not a native format or tree inferred from biological data. |
| Coupled revisions | Compare the assembled pair to the declared supported pairs. Code v2 with schema v1 fails that check; hold both. Even a compatible pair only advances to the next check. No publication is attempted. |
| Header and partition QA | Independently compare sampling and check for IDs shared across the two halves. Headers report `2` and `3` grid-units per cell, and `p2` occurs in both halves; retain both findings despite the fictional success receipt. This is neither native imaging validation nor proof of statistical independence. |
| Assumption reconciliation | Pin the dated specification and runner revisions. The tie policy retains both leaders but the default returns only one. Separately trace the clustered-uncertainty requirement to the runner configuration and the same-revision diagnostic: both say unclustered. Report both discrepancies with their locators and withhold the inference. |

These replays establish fixture behavior only. They do not verify native numerical interchange, imaging, scientific inference, or any external action. Domain-specific pharmacokinetic fitting remains outside this fixture's scope.
