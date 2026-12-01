# Keep uncertainty and disclosure in an outreach tone brief

An author can approve a more direct opening without approving a stronger evidentiary claim. Keep preferences about register separate from requirements about what readers must be told.

1. Name the audience and purpose. For each exemplar, record permission for its exact local revision. Link each proposed style rule to the permitted exemplar’s ID and SHA-256; leave unapproved or changed exemplars out. Treat proposed rules as suggestions, not facts, evidence, or approved wording.
2. Record the uncertainty and disclosure as separate, nonempty clauses in the original brief. Pin the brief and keep the author’s approval for that digest. Do not use a later preference to relax those requirements.
3. For a register change, keep the original and make a successor with its own digest, parent digest, and author decision. Compare uncertainty and disclosure directly against the original, even if the author approved the successor. Block changes to either clause and keep the original brief intact. Separately read the rest of the wording for new claims or contradictions; in a real brief, an unchanged caveat cannot undo a misleading headline.

## Fictional case

Two local exemplars suggest leading with a finding and explaining terms plainly. A third, which advocates presenting preliminary findings as definitive, has no permission and yields no proposal. The approved revision changes “A first look at the route-board rehearsal.” to “What the route-board rehearsal found.” It retains both “The rehearsal suggests a shorter wait; the effect remains uncertain.” and “This was a fictional rehearsal, not a field trial.” Replacing the first clause with a claim of proof or dropping the second blocks the revision even when its approval is current.

Replay the bundled case with Node.js:

```sh
node ../scripts/check-editorial-profile-uncertainty-gate.mjs
```

Run that command from this skill’s `assets` directory. It accepts no input files. It reports two source-linked proposals, one exclusion, and an accepted version 2 with no findings. Exemplar pins hash the exact UTF-8 text. Brief pins hash the UTF-8 JSON array, without a trailing newline, of `[id, version, previousSha256, audience, registerOpening, uncertainty, disclosure]` in that order. Only the two exact fixture openings are in scope; the checker does not decide whether arbitrary prose is register-only, verify research claims, or authenticate permissions or approvals.

## Versioned venue order preview

Keep the uncertainty and disclosure check above independent of an order preview. From permission-filtered `proposedRules`, retain conflicting candidates and each rule's exact excerpt locator and digest. Bind the profile to the venue and guidance revision. Record acceptance of one rule against the exact profile and draft pins for `previewVenueOrder`; the replay hashes UTF-8 JSON serialization. Change only the order of named whole paragraph IDs (for example, `finding > setting > limit`), compare their exact payloads, and review whether context changes apparent certainty or detaches a limitation. A changed profile or draft invalidates the selection. Keep the original; a declared preview acceptance is neither authentication nor edit approval.

The [scope and counts adapter](draft-preflight-and-outreach.md#evidence-and-manuscript-preflight) adds permitted extraction scope, exemplar revisions, heading boundaries and citation-key counts with their denominator. Use those observations for style only, not evidence or permission. A venue, guidance or exemplar revision change needs a new scoped record. Keep outline dissent open. See the [ordering example](manuscript-evidence-handoffs.md#venue-style-evidence-readiness-and-substantive-review).
