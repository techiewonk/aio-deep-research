# Frozen manuscript review

Use the same frozen draft across passes. First forecast objections and record replies and independent interpretations; then inspect computational reporting and the document handoff. An eligible reply is not a verified scientific judgment. The records below are fictional; they represent no real reviewers, submissions, or approvals.

## Objections and responses

- Freeze the revision and anchor each ground to a passage and the comparison it requires. Use [per-ground replay](per-ground-objection-replay.md) for partial replies and [version/comparison replay](objection-confidence-trace.md) to exclude a later revision or unrelated evidence without deleting the citation.
- Rank objections by impact (3 = changes central inference, 2 = changes estimate, 1 = local limitation); prefer feasible checks at equal impact. Allocate only the available checks, preserving the result that would answer each objection. Proposal is not performance.
- Retain the first answer even if its cohort is wrong. Link the follow-up to the answer and the correction to the follow-up under the original ground ID. Record the exact outstanding comparison for a ground with no responsive reply. The replay compares supplied tags; a reviewer must inspect the cited evidence and judge adequacy separately.
- Collect initial interpretations separately before participants see one another's views or receive feedback; record intake order. For a change, record the prior view, source locator, new view and reason. Preserve dissent. Pause only with a reason and a condition for restarting. The replay checks chronology, not actual independence.

## Reporting and handoff

- Compare expected and reported seeds; log uncertainty separately. Check baselines, ablation and resource reporting independently. For a blind review, inspect the artifact label or path as supplied; do not open it to identify the authors. An identifying artifact link is not a statistical defect.
- Under a page cap, tie each architecture question to its required comparison and workload before assigning evaluation space. Keep unrelated throughput tests as context, not support. If a comparison uses another workload, record the discrepancy and unsupported claim. Reserve evaluation space only for matched comparisons; the plan does not establish evidence adequacy or layout.
- Give the intended reader only the frozen draft and a question. Record the missing answer and paragraph before revealing the author memo. The replay checks a literal labeled paragraph, not free prose comprehension. In an actual review, ask the reader to cite the answer they found without prompting them with the author answer.
- Point a missing section to its insertion anchor, record any visible placeholder, and return stale claim judgments for fresh review of the current revision. None is evidence about authorship; none grants readiness.

## Fictional sorting-room fixture

The arrays use one-based paragraph positions. `artifact:mixed-tally` is a weekend aggregate; `artifact:weekday-recount` is a blinded recount of the full weekday tally without duplicate counts. The weekday assignment log is unavailable. Scope and comparison tags are supplied by the fictional reviewer, not inferred by the checker.

```json
{
  "revision": "v1",
  "draft": [
    "P1 Methods: we compare sorting performance with and without colored tokens.",
    "P2 Runs: the layout classifier reports seeds 11 and 23 as point estimates.",
    "P3 Results: the reported gain is a within-room association from weekday teams.",
    "P4 Component evidence: neither a color-cue ablation nor its result is reported.",
    "P5 Resources: [TODO]",
    "P6 Artifact: https://example.invalid/fable-amber-author/token-layout",
    "P7 Claim: the queue architecture scales across room sizes."
  ],
  "grounds": [
    {"id":"measurement","cohort":"weekday","impact":2,"feasible":true,"comparison":"blind-recount","answerIf":"A blinded recount of the full weekday ledger reproduces the total without duplicate tokens."},
    {"id":"confounding","cohort":"weekday","impact":3,"feasible":false,"comparison":"balanced-issuance","answerIf":"Dated weekday assignment precedes the speed change and is independent of pre-issuance speed for comparable teams."}
  ],
  "events": [
    {"kind":"answer","id":"reply-1","ground":"measurement","parent":"measurement","cohort":"weekend","comparison":"blind-recount","evidence":"artifact:mixed-tally","note":"The weekend tally balances."},
    {"kind":"follow-up","id":"question-2","ground":"measurement","parent":"reply-1","comparison":"blind-recount","note":"Please give the weekday recount for the original teams, not the weekend total."},
    {"kind":"correction","id":"reply-2","ground":"measurement","parent":"question-2","cohort":"weekday","comparison":"blind-recount","evidence":"artifact:weekday-recount","note":"The blinded full weekday recount reproduces the total without duplicates."},
    {"kind":"follow-up","id":"question-3","ground":"measurement","parent":"reply-2","comparison":"row-reconciliation","note":"Supply the mapping from recounted weekday rows to the manuscript aggregate."}
  ],
  "interpretations": [
    {"kind":"initial","id":"reader-a","view":"causal","reason":"Initially read the gain as caused by token assignment."},
    {"kind":"initial","id":"reader-b","view":"reject-comparison","reason":"Cannot tell how weekday assignments were made; would not credit the comparison."},
    {"kind":"source-check","id":"reader-a","view":"association-only","at":3,"reason":"P3 restricts the observation to an association within the weekday room, so withdraw the causal interpretation."}
  ],
  "evidenceLimit": {"reason":"No weekday assignment log was supplied; the draft scope check cannot settle the residual disagreement.","resumeWith":"Inspect timestamped assignments and pre-issuance speeds for comparable original weekday teams."},
  "ml": {"runsAt":2,"expectedSeeds":[11,23,47],"reportedSeeds":[11,23],"reportedUncertainty":false,"ablationAt":4,"ablation":"missing","computeAt":5,"compute":"unknown","linkAt":6,"blind":true,"identifyingLink":true},
  "plan": {"cap":6,"reserved":4,"questions":[{"id":"batching","comparison":"batch-vs-sync-latency","workload":"weekday-standard","pages":1},{"id":"queue-scalability","comparison":"queue-vs-single-worker-throughput-curve","workload":"weekday-standard","pages":1}]},
  "latency": {"comparison":"batch-vs-sync-latency","workload":"weekday-standard"},
  "unrelatedTrial": {"comparison":"label-printing-throughput","workload":"weekday-standard"},
  "changedWorkloadTrial": {"comparison":"queue-vs-single-worker-throughput-curve","workload":"weekend-mini"},
  "readerPrompt": {"question":"Which teams form the comparison group?","at":1,"label":"Comparison group:"},
  "memo": {"id":"author-note-a","answer":"Only the weekday teams using plain trays form the comparison group."},
  "sections": [{"id":"methods","at":1},{"id":"results","at":3}],
  "placeholderAt":5,
  "claim": {"at":7,"revision":"v0"}
}
```

From the source checkout, run `node --test test/research-manuscript-peer-review/scripts/check-frozen-review-objection-exchange-and-readiness-worklist.test.mjs test/research-manuscript-peer-review/scripts/check-objection-confidence-trace.test.mjs test/research-manuscript-peer-review/scripts/check-per-ground-objection-replay.test.mjs`. The fixture tests call the [local review functions](../scripts/check-frozen-review-objection-exchange-and-readiness-worklist.mjs) directly. No links are followed and no external artifact is accessed.
