# Check exact manuscript patch scope

The fictional examples use complete caller-supplied in-memory buffers of at most 1 MiB. A declared approval does not authenticate the approver or allow a write.

## One approved plain line

Call `reviewManuscriptPatch({ path, source, proposed, approval, findingIds })` with complete source and proposed buffers. With no matching approval record, stay in review-only mode. The supplied synthetic `approved` record binds the exact `path`, `sourceSha256`, one-based `line`, and exact `before` and `after` lines. Use LF source and a single plain ASCII prose line; markup and multiline edits are unsupported. The gate reconstructs the one permitted replacement and compares the whole proposed buffer. It will not move the change to another occurrence or accept extra changes to citations, IDs, references, or embeds elsewhere in the file. If the source digest changes, obtain a new review of the current bytes instead of relabeling the approval.

`admitted-for-review` means the proposed bytes fit the supplied record. It does not authenticate an approver, prove claims were preserved, verify Quarto rendering, or authorize writeback. The claims and format checks are `not-run`; findings stay open pending separate evidence. For the fictional Quarto case, the ID, both source references, and the embed remain byte-identical only in the separately approved candidate.

## Preview one current selected edit

`patchPreview` records the origin, exact line, before/after text, recorded disposition and rationale for each proposal. With no decisions the projection is unchanged. The packet keeps all three matched anchors and their separate dispositions:

| Edit | Origin and line | Before → after | Disposition and rationale |
| --- | --- | --- | --- |
| `typo` | `annotation-1`, 1 | `Red ktie is on display.` → `Red kite is on display.` | Approved: Copyedit only |
| `claim` | `tracked-1`, 2 | `A blue tag accompanies the kite.` → `A blue tag causes the kite.` | Rejected: Changes meaning |
| `wording` | `annotation-1`, 2 | `A blue tag accompanies the kite.` → `The kite has a blue tag.` | Deferred: Revisit wording |

Project the single current selection via the [same exact-line gate](#one-approved-plain-line), with only this diff:

```diff
-Red ktie is on display.
+Red kite is on display.
```

Hold the projection if the source is stale, a decision is duplicated, or multiple edits are selected. The result `admitted-for-fixture-review` is an in-memory preview, with actual authorization `not-verified`; it neither edits a file nor clears the claims.
