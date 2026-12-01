# Replay retained review dissent

When two first-look declarations disagree and the only repair leaves the finding unresolved, keep both declarations and stop `still-open`. Do not treat the producer's check, a prior-revision review, or an unavailable reviewer as closure. None of these records changes a release decision.

From a source checkout, run `node --test test/research-revision-verification/retained-review-dissent.test.mjs`. It makes small synthetic files and runs three existing review checkers for revision, round, and post-fix evidence. No reviewers or models are run.

## Preserve and replay an exhausted repair

1. Keep the original candidate and the repaired candidate as separate files. Keep the raw UTF-8 JSON record along with separately retained SHA-256 digests of each artifact and the record. Pin the finding and its closure criterion separately from the candidates. Do not reconstruct the original declarations from a summary or update a pin to accommodate changed bytes.
2. Use a `schemaVersion: 1`, `kind: "retained-review-dissent"` record with `runId`, `producerId`, `repairCap: 1`, and `finding` (`id`, `findingSha256`, `closureCriterionSha256`). Its `events` array holds exactly four entries in recorded order:
   - Two `type: "first-look"` entries. Each has the same `runId`, original `candidateSha256`, and `findingId`, `findingSha256`, `closureCriterionSha256`. Supply a `reviewerId`, a short `reason`, and a `verdict`. Use distinct non-producer labels and opposite verdicts (`open` and `closed`). The `closed` first look is that reviewer's position on the original revision, not a closure decision on the repaired version.
   - One `type: "cross-disclosure"` entry with the same `runId` and original `candidateSha256`.
   - One `type: "repair"` entry with the same `runId`, `attempt: 1`, the two artifact pins (`priorSha256`, `currentSha256`), the same three finding fields, and `outcome: "unresolved"`.
3. From this skill's directory run `node scripts/check-retained-review-dissent.mjs PRIOR CURRENT RECORD` and compare the reported file hashes with the frozen pins. A matching replay returns `still-open`, `budgetExhausted: true`, and both first looks unchanged (exit 1). Invalid sequence or mismatched inputs return exit 2. This narrow checker only replays the exhausted-dissent case; it does not authorize another attempt or determine whether the repair worked.

## Check closure separately

| Supplied evidence | Synthetic result |
| --- | --- |
| A named declaration on revision A and a current unresolved comment on revision B | The declaration is stale when offered for B. The B comment is open even when the A record is kept as history. |
| A passing builder check with no reviewer disposition, a producer self-review, or a distinct reviewer on the prior diff | The finding stays open; the post-fix handoff is blocked. |
| An independent reviewer is unavailable and the required check was not run | Blocked, not closed. |
| A current closure with matching candidate, diff, finding, criterion, and exact receipt bytes | `declared-independent-review-recorded`. Changing only the receipt bytes invalidates the recorded binding. |

For the post-fix cases, reuse `node scripts/check-independent-post-fix-diff.mjs BEFORE CANDIDATE DIFF WORKLIST RECEIPT` from the skill directory. Keep exact diff, worklist, and receipt bytes separately from both artifact versions. An exit 0 records a consistent closure declaration; it does not authenticate the reviewer, prove independence, rerun a check, or authorize release. Likewise, replaying an ordered dissent record does not prove when the reviews were collected or what information reviewers actually saw.
