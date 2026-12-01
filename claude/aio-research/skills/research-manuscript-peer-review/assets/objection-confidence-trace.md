# Manuscript objection, promise and rigor review

Use this bounded internal review after checking artifact structure. Freeze the draft and artifact set. Start with a manuscript-only objection pass: record the strongest supported point, the inference it does **not** establish, and one strong alternative explanation split into separately testable grounds. Keep author history and prior replies out of that pass. Then collect a separate response tied to the same draft and grounds. Have a reviewer who did not draft either side adjudicate the exchange when available; if roles were not independent, say so. Do not infer a strong objection, a valid comparison or reviewer independence from a successful replay.

For each reply, retain its evidence locator, assessed revision, comparison and limitation. Record `answered` only for decisive evidence within the ground's scope, `qualified` for relevant but limited evidence, and `unresolved` for missing or ineligible evidence. Neither a later-revision result nor an exact quote from an unrelated test answers the frozen objection. Leave the overall verdict `conditional` while any ground is qualified or unresolved. Carry dissent forward. Record what changed in each round and why; a repeated result is not new support. Stop when each ground has a decisive same-revision comparison, or pause at a documented evidence/access limit with remaining grounds still open. No-change alone does not prove saturation.

## Fictional bounded replay

All passages, reviews, access declarations and evidence below are invented examples, not actual peer review, scientific support, submission or release. The example models distinct critique, reply and adjudication records as a handoff, not separate people or sessions that actually performed work. The sample objection and promise pass use only v1 without prior author context; the sample defense and adjudication use the supplied artifact evidence. No appendix or author history is available. Locators such as `draft v1:7` and `artifacts:3` mean one-based entries in the corresponding arrays below. The replay receipt binds those locators to the supplied JSON bytes by SHA-256.

The strongest supported point is the within-room association of −2 minutes (`draft v1:6` → `artifacts:1`). Preserve it; challenge “the tokens caused quicker sorting” at `draft v1:7`. Its warrant assumes that issuance preceded changes in sorting speed. The rival explanation is that already-fast teams were issued tokens sooner. A plausible defense is timestamped assignment preceding the change, with comparable baseline teams and assignment independent of their prior speed. The two-roster pilot in `artifacts:5` addresses only the recorded order in two rosters, not independent assignment across the original teams. The needed comparison remains part of the open ground.

The following fixture uses one frozen draft, three grounds and three rounds. R1's measurement reply has a decisive duplicate-tally control. Its timing replies cite both an unrelated placebo and a timing result limited to v2. R2 repeats R1; R3 adds the limited v1 timing comparison. The third ground (transport) has no reply. A two-ground view uses only measurement and timing, so the only eligible R1 reply closes measurement while timing remains unanswered.

```json
{
  "revision": "v1",
  "draft": [
    "We report the within-room association between colored tokens and sorting time.",
    "The gain holds across all sorting rooms.",
    "Appendix A gives the full allocation log.",
    "The success cutoff of 3 minutes was confirmatory.",
    "The out-of-room result is 5 minutes (run alpha).",
    "Within this room tokens were associated with sorting times 2 minutes shorter (run alpha).",
    "The tokens caused quicker sorting."
  ],
  "artifacts": [
    "Run alpha: within-room association -2 minutes; no out-of-room run.",
    "Notebook: inspected the outcome before choosing the 3-minute cutoff.",
    "Run beta: out-of-room 5 minutes; pilot only.",
    "Blinded recount of the full v1 ledger reproduces the tally without duplicate tokens.",
    "v1 timing pilot: issuance precedes the change in two dated rosters only; original assignment balance not tested.",
    "Placebo: paper color has no association with box weight.",
    "v2 revised roster: issuance precedes the change in all revised teams."
  ],
  "grounds": [
    { "id": "tally", "draftLine": 6, "objection": "A duplicate count may inflate the estimate.", "comparison": "blind-recount", "need": "Reproduce the full v1 tally in a blinded recount with no duplicate tokens." },
    { "id": "timing", "draftLine": 7, "objection": "Already-fast teams may have received tokens sooner.", "comparison": "assignment-timing", "need": "Compare original v1 teams using timestamped issuance and pre-issuance speed, with assignment independent of baseline speed." },
    { "id": "transport", "draftLine": 2, "objection": "One room does not establish the effect across rooms.", "comparison": "cross-room", "need": "Measure the same comparison in the promised rooms with comparable protocols." }
  ],
  "replies": [
    { "id": "recount", "ground": "tally", "revision": "v1", "comparison": "blind-recount", "line": 4, "strength": "decisive", "basis": "The complete blinded recount reproduced the original tally without duplicates." },
    { "id": "placebo", "ground": "timing", "revision": "v1", "comparison": "box-weight", "line": 6, "strength": "decisive", "basis": "The reply offers a null association for box weight instead of testing issuance timing." },
    { "id": "revised", "ground": "timing", "revision": "v2", "comparison": "assignment-timing", "line": 7, "strength": "decisive", "basis": "This comparison concerns only the revised roster." },
    { "id": "pilot", "ground": "timing", "revision": "v1", "comparison": "assignment-timing", "line": 5, "strength": "limited", "basis": "Two roster timestamps weaken the timing objection locally; assignment remains untested." }
  ],
  "rounds": [["recount", "placebo", "revised"], ["recount", "placebo", "revised"], ["recount", "placebo", "revised", "pilot"]]
}
```

Use [the bundled replay](../scripts/check-objection-confidence-trace.mjs) to check the recorded revision/comparison tags and produce the confidence trace. Save just the JSON block as UTF-8 and pass it on stdin (`node scripts/check-objection-confidence-trace.mjs` from the skill directory). Option `--two-grounds` selects the first two grounds from the same packet. The checker consumes reviewer-supplied tags and strengths; it does not parse prose, establish relevance, authenticate artifact provenance or check causality. Check those judgments before replay. It uses a cumulative, non-contradictory evidence model; if later evidence disputes an earlier result, stop and reassess rather than appending it as stronger support.

## Promise coverage

Review commitments against delivered passages within the supplied manuscript. Mark `overstated` only when the accessible text supports a narrower claim; mark `unchecked` rather than undelivered when the place that could satisfy the promise cannot be inspected. Record prior author-context access before interpreting the coverage.

| Promise | Delivery locator | Disposition |
| --- | --- | --- |
| Within-room association, draft v1:1 | Draft v1:6; artifacts:1 | Fulfilled within the stated scope. |
| All rooms, draft v1:2 | Draft v1:6; artifacts:1,3 | Overstated: main run covers one room and the only out-of-room evidence is a pilot. |
| Full allocation log, draft v1:3 | Appendix A unavailable | Unchecked, not undelivered. Inspect the full allocation log before judging delivery. |

## Artifact-only rigor trace

Follow each claim to the decision or experiment, then to the actual evidence. Score each checked dimension on this local scale: **0** = material contradiction or missing chain; **1** = traceable but materially limited; **2** = explicit and supported within scope. Unavailable artifacts are unchecked/unscored rather than automatically zero. Keep findings individually located and severity-ranked: `critical` invalidates a core verdict, `major` materially limits an inference or its auditability, `minor` does not change the inference. A score does not close a finding.

| Dimension / score | Located chain | State and required correction |
| --- | --- | --- |
| Exploration integrity / 0 | Draft v1:4 → cutoff decision → artifacts:2; the cutoff was chosen after inspecting the outcome. | Critical, open: relabel exploratory or provide a dated pre-outcome protocol and independent confirmation. |
| Claim/run traceability / 0 | Draft v1:5 → run alpha → artifacts:1 has no out-of-room run; artifacts:3 places the value in pilot run beta. | Major, open: reconcile the cited run with the actual result and label the pilot scope. |
| Argument coherence / 1 | Draft v1:6 → run alpha → artifacts:1 supports the association; draft v1:7 goes beyond it. | Major, open: narrow to association or meet the timing comparison above. |

Keep this rigor trace separate from promise coverage and the response verdict. It records the reviewer's reasoning over supplied artifacts, not a rerun of the experiment or evidence of readiness.
