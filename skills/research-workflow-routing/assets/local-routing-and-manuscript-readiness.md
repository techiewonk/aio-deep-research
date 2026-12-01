# Local research routing and readiness

Use the routing skill to propose a next action, not to advance the workspace. These in-memory checks work on fictional records and report what the supplied evidence supports. They neither run the proposed action nor authenticate a receipt.

From the checkout root, replay the integrated fixture with:

```sh
node --test test/research-workflow-routing/manuscript-integrity-and-local-readiness.test.mjs
```

## Discover a phase and review readiness

Reuse `manuscriptStage` from the existing local routing helper to identify supported localized headings by line number. An empty results heading still suggests a possible phase, but it is not evidence that results exist. Compare each review pin to the current manuscript bytes, then ask for confirmation of the intended stage and review revision. Do not update a stage or edit the manuscript.

Use `localReadiness` from `../scripts/check-local-routing-and-manuscript-readiness.mjs` to review supplied units in declared order. Each unit has an ID, a declared state, and predecessor IDs (`after`). A declared completion is current only if it pins the current bytes and binds the latest passing review for those bytes, and every predecessor has a current completion. Supply reviews oldest first. Keep all recorded blocker reasons and the completion and review locators. A unit can be active without being verified, and a successor waits on a stale predecessor even when an independent unit can proceed. The first eligible ID is a suggestion only. Keep recorded decisions, checkpoint freshness and unsaved observations separate. Configured providers stay unknown in this local view; historic success does not show reachability. This check does not estimate host context or token usage.

## Bind manuscript integrity to one paper

Use `manuscriptIntegrity` with a stable `paperId`, current artifact bytes by role, and receipts in chronological order. A similar title or identical input bytes cannot make another paper's figure receipt admissible. Keep accepted-paper receipt history even when a receipt goes stale; report rejected locators separately. Each check requires the exact role set and byte digests, including roles inherited from its prerequisites. The latest matching-paper receipt for a check controls its disposition; do not fall back to older passes. Missing, stale, nonpassing and dependency-blocked records remain distinct.

The initial review hold requires passing bibliography and data checks. The final hold independently requires final-candidate citation and data checks, the build record and the final review. A pre-review pass cannot fill a final condition. Replacing a bibliography or data input reopens the final checks. A changed source table reopens its dependent claims, build and final review but not the independent section's claim check. Use result locators to request fresh records; do not compile, submit, publish, or claim that recorded checks represent a native build.

## Report bounded branch coverage

Use `branchCoverage` for one modeled planning wave. It reuses the typed dependency planner and its two distinct views: proposed slots under a caller-supplied cap, and the supplied outcomes with their dependency states. Recorded and timed-out attempts must belong to the wave. An unavailable branch consumes no slot and supplies no evidence. Report timeouts separately, keep their dependents blocked, and supply only completed pins to the synthesis handoff. Questions that require missing, unavailable, stale or timed-out evidence stay pending. The output is a local coverage record, not a worker scheduler or a claim about actual throughput.

## Recommend a skill without invoking it

Use `recommendRoute` with a goal, confirmed target and evidence pins (`locator`, `sha256`). A small cue catalog distinguishes figure audit, eligibility screening, evidence synthesis, instrument design, qualitative analysis, revision verification, and claim audit. For a revised table, put revision verification first and keep claim audit visible with its additional claim-revision requirement. Explain each candidate's missing exact pins. Ask one question on mixed or underspecified research intent; return no fit for unrelated goals and missing context when the target is unconfirmed. Do not invoke a skill.

For interview planning, recommend instrument design using the study-brief pin. For qualitative findings, block notes unless the supplied permission record names the same target and notes digest. If allowed in the model, hand off only findings linked to that revision and preserve a negative case or name it as pending. This is not proof of consent and does not authorize collecting, soliciting, or transferring any notes.
