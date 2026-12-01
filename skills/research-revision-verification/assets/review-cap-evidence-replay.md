# Replay recorded review at the two-round cap

A passing review on identical candidate bytes is not transferable between runs. This synthetic exercise replays recorded evidence without dispatching a reviewer, rerunning a check on the candidate, or authorizing any action.

From a source checkout, run `node --test test/research-revision-verification/review-cap-evidence-replay.test.mjs`. The test uses the existing `scripts/check-bounded-review-rounds.mjs` checker, tiny synthetic local files, and an exact candidate and ledger SHA-256 for each snapshot. It does not depend on a previous checkout or any external service.

| Recorded situation | Replay at cap | Required findings still open |
| --- | --- | --- |
| Current row-count closure and an unavailable units review | Row count is `declared-closed`; units is `unavailable`. | `units` |
| Run A declared a pass; run B has the same candidate digest and an open units review | Run A's ledger remains separate. A declared human decision to continue drafting is retained but cannot change run B's result. | `units` |
| Run A's completed units receipt is presented in run B; labels are partial; denominator was not reviewed | `stale-receipt`, `partial`, and `missing` are all retained. | `units`, `labels`, `denominator` |
| Partial labels review and timed-out units review | `partial` and `blocked` with `attemptStatus: "timed-out"`; restart changes neither. | `labels`, `units` |
| Run A's prior pass and run B's provisional approval of the same bytes | Run B stays `open` with `attemptStatus: "provisional"`. | `units` |
| Run B's closing receipt cites the same evidence digest as a declaration from run A | `stale-evidence`; a declaration pinned to run B is the positive control. | `units` |

## Freeze and replay the exact state

1. Keep each run's full `bounded-review-round-ledger` and exact candidate bytes. Include every earlier round and its original receipts and evidence declarations. Keep the candidate and ledger digests separately from the snapshot. A digest of the candidate alone cannot distinguish two runs.
2. Keep outcomes separate from permissions. In this exercise, `unavailable` and `partial` are native receipt verdicts. The synthetic `attemptStatus` on a non-closing receipt preserves `timed-out` or `provisional` without inventing a new checker verdict. The checker echoes receipt records but does not interpret `attemptStatus`. A separately recorded `humanDecision` is archival metadata, covered by the ledger digest but not read as review evidence or authenticated by the checker. Do not turn any of these declarations into a `closed` verdict.
3. On restart, compare the candidate and ledger bytes to their retained digests before running `node scripts/check-bounded-review-rounds.mjs FINAL-CANDIDATE LEDGER` from the skill directory. Use the bytes as frozen, not reconstructed from a summary or repinned to accept a change. Keep the prior receipts and the reported `remainingRequiredIds`, even if a finding had a passing receipt in an earlier round.
4. Record `pending` below cap and `budget-exhausted` at cap if required findings remain (both exit 1). Replay at cap is not permission to add another round; the two-round checker input rejects a third round (exit 2). A future authorized review needs its own fresh, exactly pinned receipts. Exit 0 records consistent closure declarations only; actual evidence sufficiency, reviewer independence, human authority, and any promotion or release decision remain outside this replay.
