# Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Review an author’s editorial profile](editorial-preference-replay.md)
- [Evidence-linked abstract review](evidence-linked-abstract-replay.md)
- [Adapt one held result for outreach](held-result-outreach-formats.md)
- [Abstract coaching and exact-candidate build checks](abstract-coaching-and-build-diagnostics.md)
- [Plan a section argument and reverse-outline the draft](section-argument-and-reverse-outline.md)
- [Review a section without rewriting it](multilingual-section-review-and-bridge.md)
- [Check three manuscript handoffs against frozen evidence](frozen-manuscript-handoffs.md)
- [Rehearse revision-bound manuscript handoffs](revision-bound-manuscript-preflight.md)
- [Check held manuscript derivatives and Methods provenance](derivative-and-methods-provenance.md)
- [Replay manuscript transitions, discussion and abstracts](study-narrative-and-abstract.md)
- [Offline manuscript checks](offline-manuscript-text-and-page-checks.md)
- [Local manuscript handoff checks](editorial-and-results-readiness.md)
- [Evidence handoffs for manuscript drafts](manuscript-evidence-handoffs.md)
- [Drafting preflight and outreach handoff](draft-preflight-and-outreach.md)
- [Review manuscript revision handoffs](manuscript-revision-evidence.md)
- [Review contribution, Methods and outline changes](contribution-methods-and-outline-review.md)
- [Manuscript draft and handoff checks](manuscript-revision-handoffs.md)
- [Native draft PDF checks](native-draft-pdf-evidence.md)

## Manuscript handoff methods

- [Abstract slot, title and package reviews](evidence-linked-abstract-replay.md#annotated-slot-review) and [held derivative fidelity](held-result-outreach-formats.md#held-derivative-review)
- [Synchronized review scaffold](review-narrative-evidence-coverage.md#synchronized-review-scaffold) and [section argument review](section-argument-and-reverse-outline.md#bounded-contribution-review)
- [Comparative Results](comparative-results-handoff.md), [Methods reconciliation](methods-plan-and-run-reconciliation.md) and [reporting crosswalk](reporting-crosswalk.md)
- [Venue order preview](editorial-profile-uncertainty-gate.md#versioned-venue-order-preview) and [static preflight](native-draft-pdf-evidence.md#static-preflight-only)
- [Structure-only coaching](source-bounded-style-review.md#structure-only-exemplar-coaching) and [pinned translation text](translation-fidelity.md#pinned-text-fidelity-examples)

## Edition excerpt provenance

Use the [non-IMRaD edition paragraph](manuscript-revision-evidence.md#preserve-provenance-and-separate-it-from-interpretation) as the fixed example. Keep each edition, translator, page, line and revision locator separate. Recheck the quotation against each exact pinned excerpt; do not treat one page as a correction of another. Welcome and hesitation are interpretations, not source text. Leave an unconfirmed match open; no independent corpus lookup was done.

## Offline metrics and seeded tutorial

- **Narrow counting.** Use the metrics prose and key in the first section and first JSON block of the [offline manuscript fixture](offline-manuscript-text-and-page-checks.md#offline-manuscript-checks). The fixture counts ASCII alphanumeric words with allowed internal apostrophes and punctuation-run sentence boundaries; it includes a final unterminated word-bearing segment. Keep the empty receipt distinct. Words per sentence is just the seeded proxy, not a readability grade, multilingual counter or authorship measure.
- **Seeded tutorial.** In that same first block, use the separate worked and exercise keys. Recompute rows from the supplied toy table and check both answers and the generated Markdown order and caveat. No live dataset or reuse rights were observed.

## Checkout replays

From the checkout root, run `node --test test/research-manuscript-drafting/editorial-and-results-readiness.test.mjs test/research-manuscript-drafting/scripts/check-editorial-preference-replay.test.mjs test/research-manuscript-drafting/scripts/check-editorial-profile-uncertainty-gate.test.mjs test/research-manuscript-drafting/assets/two-audience-result-handoff.test.mjs`. Keep the optional two-audience rendering variables unset for the offline run. Fixture inputs and entry points remain where the local tests read them. The checks record findings and handoffs, not edits, render observations or release decisions.
