# Review stop reasons

Record why each activity stopped separately from the overall review outcome. A blocked transfer is not a completed or unavailable local review. A closed item is not readiness. When required findings remain open at the cap, report `budget-exhausted` and the reason each item did not close. Do not propose another round in that run.

| Situation | What to retain |
| --- | --- |
| Transfer blocked; local review outstanding | Keep the transfer scope decision (or its absence) and the local review's `pending`/`missing` state separately. Do not dispatch. At the cap, a same-candidate receipt from another run is stale, and a partial receipt does not fill a missing required check. |
| Design finding carried into code review | Keep the finding and closure criterion pins. An operator's rerun can be retained as evidence, but an operator who authored the candidate cannot fill the independent slot. An unavailable independent attempt does not close the blocker. |
| New edit exceeds the authorized scope | Keep the exact before/after candidate pins and the scope finding even if another item closes. Record the scope violation alongside exhaustion; do not report convergence. |
| One item closes; another check is stale | Report which item closed and the remaining required finding. Preserve the stale receipt and any earlier unavailable attempt instead of folding them into one failure. |
| Intermittent mismatch on A; replay blocked on B | Preserve the A observation on its original revision. On B record the replay blocker and separately record that independent review is still outstanding. Do not copy A's result into B's evidence slot. |

## Resume locally

Save the run ID, last round number, independently computed SHA-256 of the candidate and ledger bytes, and the remaining finding IDs and their statuses. Keep separate byte pins for any prior candidate, observation, scope worklist and decision, or transfer proposal used to explain the stop. Check those pins when restoring; replay the local checker on the same bytes. At the cap this restores an evidence checkpoint, not permission to continue the capped run. Missing authorization, an unresolved scope violation, or missing review evidence must still be resolved before making the corresponding claim.

The bounded-round checker checks declaration consistency and the final candidate bytes. It does not authenticate reviewers or inspect observations, detect scope changes, or manage transfer authorization. Use the local scope checkers on separate records where relevant, and retain their reports with the review checkpoint. A test with a synthetic blocked replay does not execute a replay, and a consistency check does not authorize transfer or release.

From the checkout root, run the focused synthetic cases:

```sh
node --test test/research-revision-verification/review-stop-reasons.test.mjs
```
