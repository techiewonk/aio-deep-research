---
name: research-protocol-review
description: Review a protocol before execution. Return a traceable artifact, not a completion claim without evidence.
---

# Review a protocol before execution

## Required inputs

Exact protocol and analysis-plan versions, feasibility evidence and applicable approvals. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Pin the protocol and analysis-plan revisions. Compare the planned quantities, units and denominators at their source locations; review methods, feasibility and authority separately.
2. Separate blocking findings from suggestions. Give each blocker a stable ID, owner, exact location, expected and observed values, and a testable closure criterion. Bind both the finding and its criterion to the original protocol revision and the reference revision used for comparison. Preserve this record when a correction is proposed.
3. Recheck the correction against the pinned reference. Have a reviewer who did not author the correction inspect the exact candidate revision and record the finding, criterion, candidate digest, verdict and evidence. A passing number comparison or an author's statement alone does not close a blocker. If the candidate changes again, the prior review does not transfer.
4. Return open, stale or unevidenced findings to the source owner. If the reference plan changes, review the change explicitly rather than rewriting the original closure criterion.

## Handoff to pilot and readiness (R21)

Record the disposition, exact candidate revision, findings ledger, closure evidence, feasibility limits and approval state. Withhold the handoff while a blocker is open. Once required closures are verified, the reviewed revision may be handed off for pilot planning; that disposition is not permission to conduct a pilot or start live work. Label actions that were proposed but not performed.

## Synthetic desk review

[The timing fixture](assets/synthetic-timing-review.json) uses a fictional file-labeling task. The analysis plan specifies `12 s per label`; protocol v1 says `12 ms per label`. Keep a blocking finding at the v1 timing rule, with a closure criterion requiring the candidate's rule to match the pinned analysis plan. Protocol v2 corrects the unit but remains blocked until an independent review records closure on those exact bytes.

The repository regression `test/research-protocol-review/assets/synthetic-timing-review.test.mjs` exercises this handoff with the existing `research-claim-audit` reported-values checker and `research-revision-verification` checker. The first compares extracted values, not whole documents; the second checks recorded closure links, not reviewer identity or approval. If those companion skills are not installed, make the comparison and verify the links explicitly. This example does not run a pilot.

## Acceptance check

Verify that each required finding and criterion still refer to the original reviewed revision, that the corrected values pass the criterion, and that independent closure evidence refers to the exact handoff candidate. Return unresolved blockers to the source owner and keep approval for execution separate.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
