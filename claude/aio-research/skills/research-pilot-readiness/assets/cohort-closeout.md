# Cohort closeout

## Workshop feedback and extension

`assessCohortCloseout` compares declared cohort counts, role coverage and open blockers with the versioned thresholds. It preserves dated feedback and competing reports with explicit next actions. In the fixture, eight of twelve recruits complete, four are lost, no auditor completes, and two blockers remain. That supports an extension recommendation even though the build succeeds. Recheck the blockers and role coverage; leave the participant notice and graduation pending separate scoped human review. Nothing is sent, approved, or graduated by the checker.

The workshop gates require 10 completers, at most 2 losses, scheduler and auditor coverage, and zero open blockers. The 2029-06-02 alternate-name lookup blocker requires its own replay; the 2029-06-03 successful exact-name lookup does not resolve it. The 2029-06-04 summary report calls for rechecking the identifier and filling the auditor role. Preserve the conflict, dates and next actions.

## Thresholds, feedback and pending actions

Use `cohort` under the [grouped held packet](interface-adoption-cohort-instrument-packet.md#adoption-closeout-and-instrument-records). Retain all four loss locators (`roster-p09` through `roster-p12`). Compare retained 8 against minimum 10, losses 4 against maximum 2, reviewers 8 and auditors 0 against their respective minima of 1, and two open blockers against maximum 0. Deduplicate blockers for gating, not at the report level: keep both `missing-index` reports (2031-03-01 and 2031-03-02) and the separate `unreadable-label` report, with their locators and next actions.

Recommend `extend` under the original thresholds; even the amended fixture that clears every gate reaches only `review-only`. Both proposed notice (owner, retained revision, `sent: false`) and graduation remain pending separate scoped human approval.
