# Partial review batch accounting

Keep **coverage** separate from **findings**. An unreviewed required batch still blocks a clean summary even if every supplied report is clean. A producer check and an imported reviewer label are not an independent response to a required finding.

1. Declare the required paths, symbol scopes, build targets, and lenses before reviewing. Pin the exact artifact bytes named by each receipt. Report only the scope actually inspected; a static numeric boundary check says nothing about an unchecked build target.
2. Distinguish a missing receipt (`missing-path-batch`), an old citation (`stale-read`), and an explicitly skipped optional batch (`optional-skipped`). Optional absence is not an implicit pass. If a cited required input is not an ordinary readable file, the scoped checker rejects the invocation without a disposition; don't relabel the rejected batch as a clean read.
3. Account for repeated reports against the current revision only. In the synthetic replay, observations at the same path, byte digest and line describe one finding group; retain each report and its severity. Do not pick a severity merely because one report arrived first, and keep any absent lens visible. This grouping key is for the fixture's one-observation-per-anchor case; real reviews can have distinct findings at one line.
4. Separate demonstrated mismatches from provisional concerns. Attach a checkable observation and its exact anchors to the former; state what evidence is missing for the latter. Don't credit an untouched helper as reviewed.

## Synthetic acceptance examples

| Case | Expected result |
| --- | --- |
| Producer pass plus a named reviewer with no response | Record the producer pass; the required independent finding is unanswered. |
| Optional note absent, required input unreadable, two reports on the same issue | Reject the invalid read; a separate diagnostic replay of readable receipts counts one current finding and keeps both reports. |
| Three declared symbols with two reports | One clean, one with a finding, one missing; no clean summary. |
| Benign numeric boundary checked from source text, build target uninspected | Boundary current; target missing. No source or build execution. |
| Two severities for one pinned anchor, third lens absent | One finding group, both severities retained, panel incomplete. |
| Two of three path groups report no findings | Two current receipts, one missing batch; review incomplete. |
| Reported total disagrees with recomputed sum, reporting period not supplied, helper untouched | Demonstrated total mismatch, provisional period concern with a reason, helper unreviewed. |
| Missing required path batch, changed artifact bytes, optional lens explicitly skipped | Three distinct statuses; only missing and stale batches block this replay. |

Use the [scoped evidence checker](../scripts/check-scoped-review-evidence.mjs) for byte and batch status and the [review context checker](../scripts/check-review-context-and-delivery.mjs) for recorded producer checks and unanswered claims. The examples use local synthetic inputs. The checkers do not authenticate reviewers, establish independence, validate finding semantics or severity, deduplicate reports, or authorize readiness or release. The diagnostic grouping and arithmetic are fixture assertions, not new checker behavior.
