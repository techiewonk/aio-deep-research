---
name: research-revision-verification
description: Verify closure on a revised research artifact. Return a traceable artifact, not a completion claim without evidence.
---

# Verify closure on a revised research artifact

## Required inputs

Prior findings, exact old and new revisions, proposed changes and evidence. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Map fixes to findings.
2. rerun affected checks on the revised artifact.
3. distinguish resolved, still open, and not checkable.
4. preserve earlier evidence.

## Check independent closure records

Have a reviewer who did not make the changes check the exact revised artifact. Record the original finding and the closure criterion separately; a changed criterion needs fresh evidence. Name all editors in the author list. Keep prior receipts and unresolved advisory findings visible.

Run `node scripts/check-revision-review.mjs REVISED-ARTIFACT WORKLIST`. Use `kind: "revision-review-worklist"`, `schemaVersion: 1`, `priorSha256`, `candidateSha256`, and `authorIds`. Each `findings` entry has `id`, `findingSha256`, `closureCriterionSha256`, and `level` (`required` or `advisory`). Each `reviews` entry has the same `id`, `reviewerId`, `candidateSha256`, `findingSha256`, `closureCriterionSha256`, `verdict` (`closed`, `open`, or `blocked`), and `evidenceSha256` (or `null` if not available).

The checker reads the exact candidate bytes and reports missing, stale, same-author, blocked, and unsupported closure records. It does not inspect the evidence or authenticate reviewer identity. Verify actual independence and evidence before approval.

The repository fixture `node --test test/research-revision-verification/manuscript-review-closure.test.mjs` reruns the number check against each candidate and uses its actual output digest as closure evidence. A wording-only change does not close an incorrect denominator. Changing the candidate after the successful recheck invalidates that receipt.

## Check a bounded ledger of recorded rounds

Use `node scripts/check-bounded-review-rounds.mjs FINAL-CANDIDATE LEDGER` from this skill directory to check records already supplied. This is separate from the single-revision checker and never initiates another round.

- Use `kind: "bounded-review-round-ledger"`, `schemaVersion: 1`, a `runId`, a `roundCap` from 1 to 32, and a fixed `findings` worklist with at least one required finding. Each finding has `id`, `findingSha256`, `closureCriterionSha256`, and `level` (`required` or `advisory`). Use lowercase SHA-256 hex strings for all digests.
- Supply `rounds` in sequence from `number: 1`, at most `roundCap` entries. Each round pins its `candidateSha256`, declares every producer/editor in `authorIds`, and has `evidence` and `receipts` arrays (either may be empty). The final candidate bytes must match the last round's digest; historical candidate digests are declarations only.
- Put at most one evidence declaration and one receipt per finding per round. Both records carry `id` (the finding ID), `runId`, `round` (the round number), `candidateSha256`, `findingSha256`, `closureCriterionSha256`, and `evidenceSha256`. A receipt also has `reviewerId` and `verdict` (`closed`, `open`, `blocked`, `partial`, or `unavailable`); its evidence digest may be `null` when absent. For closure, both records must match the current pins and each other's evidence digest, and the reviewer must be distinct from every listed author. Do not relabel old evidence as current.

Only the last round counts toward closure, even when the candidate bytes are unchanged. Exit 0 (`required-closures-recorded`) means all current required findings have matching declarations; it does not authenticate anyone, inspect evidence bytes, or authorize release. Exit 1 is `pending` below the cap or `budget-exhausted` at the cap, with remaining required IDs and per-round results. Exit 2 means invalid or unreadable input, including duplicate JSON keys or a final-candidate mismatch. Preserve the pinned ledger and earlier records; never report budget exhaustion as success.

- [Replay query and claim revisions](references.md#query-iteration-and-claim-replay): keep failed retrieval and unresolved claims visible and reject stale report clearance.
- [Replay deferred blockers](references.md#deferred-review-blocker-replay): keep the prior receipt, the current owner, and any unrun comparator check visible. Closing an advisory item does not clear a required blocker.
- [Replay an exhausted review cap](references.md#review-cap-evidence-replay): keep unavailable, partial, timed-out, and provisional records distinct; a pass from another run does not transfer even if the candidate bytes match.
- [Check context and delivery separately](references.md#review-context-and-delivery): late responses belong to the revision they reviewed, and an on-revision check does not establish that a handback arrived.

- [Keep review stop reasons separate](references.md#review-stop-reasons): a blocked transfer, pending local review, stale evidence, and exhausted round budget are distinct. A restart record does not authorize another attempt.
- [Retain independent review dissent](references.md#retained-review-dissent): preserve first-look declarations and unresolved disagreement after repair, and keep any closure declaration tied to the exact revised evidence.

- [Track a finding across revisions](references.md#review-stable-finding-coverage): preserve its stable ID, record unread material and early exposure separately, and do not promote a higher-scoring revision with an unresolved regression.
- [Review scoped lenses with incomplete coverage](references.md#scoped-lens-coverage-fixtures): missing, stale, and explicitly skipped batches are different. Keep dissent and speculative concerns separate from observed regressions.

## Recheck scoped review evidence after an artifact change

Run `node scripts/check-scoped-review-evidence.mjs ARTIFACT-DIRECTORY REVIEW-RECORD` from this skill directory. Select a trusted, stable local directory. The checker reads bytes only; it does not run the reviewed software, rerun reviews, edit receipts, or authorize release.

- Supply `kind: "scoped-review-evidence"`, `schemaVersion: 1`, `batches`, and `receipts`. Define the batches before review. Each batch has a unique `id`, a `lens` (`architecture`, `diff`, or `documentation`), a boolean `required`, and nonempty `paths` using slash-separated paths relative to the artifact directory. Include at least one required batch. The checker accepts up to 64 batches, up to 32 paths per batch, and up to 128 distinct paths. Each input file is limited to 1 MiB.
- Record one receipt per completed batch with the same `id`, a `verdict` (`pass` or `findings`), and `reads`, an array of `{path, sha256}` pins for the exact bytes observed. A skipped optional batch must explicitly record `verdict: "skipped"`, empty `reads`, and a `reason`. A missing receipt is not a skip. Duplicate JSON keys, batch IDs, receipt IDs, or paths within one batch or receipt are invalid.
- When artifact bytes change, rerun the checker on the same record. It preserves the receipts and compares only their cited paths. `stale-read` identifies a changed digest, `missing-path-batch` identifies absent or incomplete path coverage, `missing-artifact` identifies a cited path no longer available, and `optional-skipped` records an explicit omission. When a batch has multiple issues, inspect both its uncited paths and individual read statuses. Obtain new observations only for affected batches; do not replace old pins without a fresh review.

Exit 0 (`clean`) means all recorded checks passed against their current scoped bytes or were explicitly skipped as optional. Exit 1 (`blocked`) reports the outstanding batches; incomplete or stale checks never produce a clean handoff. Exit 2 means invalid input or a read error. Freshness does not establish reviewer identity or independence, adequacy of the worklist, or correctness of the recorded verdicts.

For a [partial batch replay](references.md#partial-review-batch-accounting), keep producer results, missing required batches, competing severity judgments, and unchecked work separate. An unreadable required input blocks; grouping duplicate reports does not clear it.

Use the [review blocker and tally check](references.md#review-batch-blocker-and-tally) to keep an unreadable required input in the blocked result while counting duplicate current findings once. Optional absence and stale findings stay separate.

## Check independent review of the exact post-fix diff

For the local synthetic case, run `node scripts/check-independent-post-fix-diff.mjs BEFORE CANDIDATE DIFF WORKLIST RECEIPT` from this skill directory. Use a trusted, stable directory. This deliberately supports only two distinct, single-line printable ASCII fixtures ending in LF. The supplied diff must byte-match the one-line unified replacement (`--- a/fixture.txt`, `+++ b/fixture.txt`, `@@ -1 +1 @@`, then the exact old and new lines prefixed with `-` and `+`). It does not inspect a repository or run the candidate.

- Use the revision worklist above with one required finding. Preserve prior receipts and producer checks, but request a new observation on the exact post-fix diff and criterion from someone who did not make the change. Give them the scope and criterion without steering them with earlier verdicts.
- Use a `code-review-receipt` with `scope.kind: "diff"`, the exact diff digest, and a top-level `reviewerId` matching the revision review. Its required check for the finding's `id` must carry that finding's `closureCriterionSha256`. Set the revision review's `evidenceSha256` to the SHA-256 of the exact receipt file. Duplicate JSON keys in either record are invalid.
- Exit 0 (`declared-independent-review-recorded`) means the declared closure and the receipt are consistent with the observed candidate bytes and exact diff. Exit 1 (`blocked`) includes producer-only checks, stale receipts, or mismatched bindings. Exit 2 means malformed or unreadable input or a dependency failure. The check does not authenticate anyone, verify actual independence or the timing of a review, assess correctness, or authorize release.

Run `node --test test/research-revision-verification/scripts/check-independent-post-fix-diff.test.mjs` from the source checkout for all three outcomes in one synthetic case.

## Handoff

Revision verification matrix and residual findings. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

An edited passage does not close a finding unless its closure criterion was checked. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
