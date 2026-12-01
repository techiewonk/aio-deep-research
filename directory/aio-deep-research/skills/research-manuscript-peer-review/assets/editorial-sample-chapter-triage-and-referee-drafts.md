# Local manuscript review gates

Use these checks on fictional local records. They record what a bounded review observed, not whether anyone approved a manuscript or whether it is ready to submit.

From the source checkout root, run the focused replays and neighboring fixtures with `node --test test/research-manuscript-peer-review/editorial-sample-chapter-triage-and-referee-drafts.test.mjs test/research-manuscript-peer-review/scripts/check-frozen-draft-panel-and-econometric-handoff.test.mjs test/research-manuscript-peer-review/scripts/check-frozen-draft-qa-and-mock-referee-packets.test.mjs test/research-revision-verification/manuscript-review-closure.test.mjs`.

## Editorial samples and full drafts

- Declare the inventory, strata, ordered sample IDs, strict major-error threshold and critical-stop rule before inspection. The initial plan covers every type. Report per-type reviewed/total counts and actual sampled IDs. Two major errors exceed a threshold of one and request an expanded review; they do not review anything else. A critical poster finding stops immediately, including before a still-planned lay summary. Mark every unevaluated ID `unreviewed`.
- For chapter reconciliation, compare the outcome definitions across chapters and check each required synthesis slot. The fixture uses explicit `Outcome:` and `Synthesis:` lines, with `[missing]` to record an inspected empty slot. Retain exact chapter, line, quote and content digest. A repaired chapter export stays open until a current record covers both checks; it does not replace the separate full-draft review.
- Freeze the draft before collecting independent first looks. Keep both original reports, their finding IDs and source passages. Reconcile related IDs without erasing a material disagreement. In the separate packet replay, an absent comparison, a missing first look and a stale first look each block the handoff. The repaired bytes require a new first look before reconciliation; a remaining material issue still stays open.

## Rapid triage and confidential drafts

- Rapid triage ranks supplied, line-anchored credibility observations only. Address identification and unsupported mechanisms before measurement or precision, with at most three actions. A sound contribution statement is not evidence of novelty. Exclude novelty and mechanics; record novelty search and full review as unperformed.
- For confidential referee drafts, follow the [shared mock invitation and draft rules](frozen-draft-qa-and-mock-referee-packets.md#gate-a-mock-invitation-before-reading-an-attachment). Unlike the fixed-attachment replay, `separateRefereeDrafts` takes a callback returning a supplied fictional review: `draft`, `findings`, and a separate `editorDisclosure`. Supply distinct finding IDs, severity, exact draft line and quote, author-safe concern text, and an optional remedy. The editor recommendation requests revision and cites the major finding IDs when present; otherwise it requests clarification and cites the supplied finding IDs.

## Fixture scope

The acceptance prompts use source metadata only; the fixtures are local and fictional. No upstream body was used.
