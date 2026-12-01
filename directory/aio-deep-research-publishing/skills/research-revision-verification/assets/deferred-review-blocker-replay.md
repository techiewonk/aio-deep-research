# Replay a deferred review blocker

Keep the original receipt on the revision it reviewed. When proposing revision B, retain revision A's digest and receipt, name the owner of the remaining blocker, and record what evidence is still missing. Narrowing a claim or closing an advisory item is not a substitute for checking a required finding on B.

From this skill directory, run `node scripts/check-bounded-review-rounds.mjs FINAL-CANDIDATE LEDGER` with the exact B bytes and the recorded `bounded-review-round-ledger`. Preserve A separately. Compare A, B, and the ledger against independently retained SHA-256 values before replay; do not regenerate expected values from the inputs. The checker reads only B and the ledger; it does not read historical candidate or evidence bytes.

| Synthetic case | Observed on replay | Still required |
| --- | --- | --- |
| The claim shrinks from two windows to one. | Round 2 retains the comparator dissent, links the narrowed claim to the comparator, and records it as `unrun` with no evidence. | `missing-comparator` (`pending`) |
| A closing disposition on A is presented in B's round. | A stays `declared-closed`. Even with the current round number, B reports `stale-receipt` because the disposition still names A's digest. | `denominator-check` (`pending`) |
| The scope is settled and two review attempts are incomplete. | The unchanged scope, `partial` and `unavailable` outcomes, and unresolved finding remain at the two-round cap. | `units-review` (`budget-exhausted`) |
| B's round closes only an advisory item. | The earlier `blocked` disposition and owner remain recorded. B declares the advisory closed while the required receipt is `missing`. | `units-calibration` (`pending`) |

All four cases exit 1, with both revision digests recorded and the blocker still assigned in the saved handoff on B. Owner, dissent, comparator state, scope IDs, and handoff fields are archival declarations. The replay checks their retention; the bounded checker does not interpret them as evidence. A distinct reviewer ID or an internally consistent `closed` declaration does not establish review independence, authenticate a reviewer, or authorize implementation or release. Exhausting the cap is not approval or permission to start another round.

In a source checkout, run `node --test test/research-revision-verification/deferred-review-blocker-replay.test.mjs` from the repository root to replay the four pinned synthetic ledgers. The checkout test is not bundled with this skill.
