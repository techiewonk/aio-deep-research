# Reversible research choices

Companion to `research-decision-memory` (R44). These examples use fictional inputs only. A brief proposes a choice; a pilot review proposes a reversal. Neither approves, changes, or supersedes a decision. Keep the prior revision until a separate owner disposition is actually recorded.

## Assemble a brief

Explain the practical protocol change first. Compare both options with the unchanged approach, naming the tradeoff and evidence for each. Keep numbers beside their input IDs and revisions; keep failed replication and unmeasured outcomes visible. Do not infer a finding from missing or restricted data. Omit questions with recorded answers. End with a conditional recommendation and a dated choice limited in scope, not a decision presented as approved.

The first JSON block supplies two independent inputs to `buildBrief`: one for the plain-language protocol change and one for the synthetic results round. Times are minutes per fictional batch. The reported savings are the difference between the comparison and candidate means, not a pooled or precision-adjusted estimate.

```json
{
  "protocol": {
    "change": "Instead of tagging each sheet by hand, try suggesting a tag that a reviewer can accept or correct.",
    "options": [
      {"id":"try-suggestions","tradeoff":"Less typing, but reviewers still have to catch wrong tags.","evidenceIds":["timing","agreement"]},
      {"id":"write-short-guide","tradeoff":"No software change, but the guide takes time to write.","evidenceIds":["agreement"]},
      {"id":"keep-hand-tagging","tradeoff":"No retraining, but the typing workload stays the same.","evidenceIds":["timing"]}
    ],
    "evidence": [
      {"id":"timing","status":"estimate","inputId":"paper-batch-a"},
      {"id":"agreement","status":"not-measured","outcome":"How often reviewers choose the same tag","accessLimit":"Reviewers can see sample sheets, not the restricted answer key."}
    ],
    "inputs": {"paper-batch-a":{"revision":"a-v1","comparison":[10,12],"candidate":[8,10]}},
    "questions": [
      {"text":"Who checks suggested tags?","recordedAnswer":"The sample batch reviewer."},
      {"text":"Should the next sample test suggestions or a short guide?"}
    ],
    "recommendation":"Test suggestions only if a permitted reviewer can check tag agreement; otherwise keep hand tagging.",
    "nextChoice":{"owner":"fictional protocol reviewer","date":"2026-12-15","scope":"choose suggestions or a short guide for one sample batch"}
  },
  "round": {
    "change": "Put commonly used labels first so reviewers can find them faster.",
    "options": [
      {"id":"fixed-shortlist","tradeoff":"Fast in the first batch; did not reproduce in the second.","evidenceIds":["first","repeat"]},
      {"id":"batch-shortlist","tradeoff":"Can match local labels, but adds setup and has not been timed.","evidenceIds":["batch-timing"]},
      {"id":"keep-alphabetical","tradeoff":"Predictable order; no setup and no demonstrated speed gain.","evidenceIds":["first","repeat"]}
    ],
    "evidence": [
      {"id":"first","status":"estimate","inputId":"round-a"},
      {"id":"repeat","status":"failed-replication","inputId":"round-b"},
      {"id":"batch-timing","status":"not-measured","outcome":"Timing with a batch-specific shortlist"}
    ],
    "inputs": {
      "round-a":{"revision":"round-a-v1","comparison":[20,22],"candidate":[14,16]},
      "round-b":{"revision":"round-b-v2","comparison":[20,22],"candidate":[21,23]}
    },
    "questions": [{"text":"Should one more mixed-label batch test a batch-specific shortlist?"}],
    "recommendation":"Test a batch-specific shortlist only if a mixed-label batch is available; otherwise keep alphabetical order.",
    "nextChoice":{"owner":"fictional round reviewer","date":"2026-12-16","scope":"decide whether to run one mixed-label batch, with no default change"}
  },
  "labelPilot": {
    "options": [
      {"id":"annotate-now","staffHours":12,"reversible":false,"decisionChangingInformation":"How many annotations the unreleased label guide would invalidate"},
      {"id":"wait-for-guidance","staffHours":0,"delayDays":14,"reversible":true,"decisionChangingInformation":"Whether the guide resolves ambiguous labels"},
      {"id":"small-pilot","staffHours":2,"scope":"ten duplicate sheets","reversible":true,"decisionChangingInformation":"Whether reviewed labels actually reduce subsequent work"}
    ],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"labels-v1","rule":"Keep the current labels for the full collection."},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional label lead","date":"2026-12-15","expectedRevision":"labels-pilot-v1","action":"Compare weekly annotation times with the unchanged approach."},
    "rule":{"minimumShortfallHoursPerWeek":3,"proposal":"Drop the trial labels on the duplicate sheets; keep labels-v1 for the full collection."},
    "observation":{"date":"2026-12-15","revision":"labels-pilot-v1","hoursSavedPerWeek":0}
  }
}
```

## Review a reversible pilot

Compare committing now, waiting for new information, and a staged action when all three are available. Record option costs, displaced work, effects on affected groups, what might change the decision, and when the decision is due. Record the original forecast separately from the dated verification and comparison observations. Review only the recorded revision with an assigned owner and matching verification date. If the scheduled check is missing, leave it open rather than recording zero. A shortfall equal to or above the recorded threshold can produce a reversal proposal, never an executed rollback. Preserve the decision and forecast even when the result contradicts them.

The next examples separate opportunity cost, participant burden, pre-collection reversal, and forecast history. For the follow-up example, record the reversal criterion and review the mock results before the first irreversible collection. The example does not schedule collection or change the protocol.

```json
{
  "annotation": {
    "options": [
      {"id":"new-scheme","staffHours":12,"displacedWork":{"task":"transcript checks","staffHours":8}},
      {"id":"unchanged-baseline","staffHours":4,"displacedWork":{"task":"transcript checks","staffHours":0}}
    ],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"tags-v1","rule":"Use existing tags."},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional annotation lead","date":"2026-12-15","expectedRevision":"tags-v2-sample","action":"Compare weekly staff time with tags-v1."},
    "rule":{"minimumShortfallHoursPerWeek":2,"proposal":"Reverse the proposed adoption and continue tags-v1."},
    "observation":{"date":"2026-12-15","revision":"tags-v2-sample","hoursSavedPerWeek":0}
  },
  "measurement": {
    "options": [
      {"id":"extra-self-check","researcherHoursSavedPerWeek":3,"extraMinutesPerParticipant":6,"rollbackStaffHours":2},
      {"id":"retain-interview","researcherHoursSavedPerWeek":0,"extraMinutesPerParticipant":0,"rollbackStaffHours":0}
    ],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"measure-v1","rule":"Use the existing interview prompt."},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional measurement lead","date":"2026-12-15","expectedRevision":"measure-v2-sample","action":"Check staff time records and fictional participant time logs; budget two staff hours to restore the prior form."},
    "rule":{"minimumShortfallHoursPerWeek":2,"proposal":"Remove the added self-check and restore the previous form."},
    "observation":{"date":"2026-12-15","revision":"measure-v2-sample","hoursSavedPerWeek":0}
  },
  "followUp": {
    "options": [
      {"id":"mandatory","workload":{"participantMinutesPerPerson":10,"analystHoursPerWeek":2},"laterInterpretability":{"participants":"Everyone can clarify their first answer.","analysts":"Can compare reasons across all mock responses."}},
      {"id":"optional","workload":{"participantMinutesPerPerson":0,"analystHoursPerWeek":5},"laterInterpretability":{"participants":"People who skip it have no recorded clarification.","analysts":"Missing clarifications may reflect who chose to respond, not a lack of reasons."}}
    ],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"follow-v1","rule":"Keep follow-up optional."},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional follow-up lead","date":"2026-12-15","expectedRevision":"follow-v2-mock","action":"Compare analyst time on mock responses before irreversible collection."},
    "rule":{"recordedOn":"2026-12-01","beforeIrreversibleCollectionOn":"2026-12-16","minimumShortfallHoursPerWeek":2,"proposal":"Remove the mandatory setting before irreversible collection and keep follow-up optional."},
    "observation":{"date":"2026-12-15","revision":"follow-v2-mock","hoursSavedPerWeek":0}
  },
  "switchReview": {
    "options": [{"id":"try-batched-sorting"},{"id":"keep-existing-sort"}],
    "choiceDate":"2026-12-15",
    "prior":{"revision":"sorting-v1","rule":"Sort batches individually.","recordedOn":"2026-11-25"},
    "forecast":{"date":"2026-12-01","hoursSavedPerWeek":3},
    "verification":{"owner":"fictional sorting lead","date":"2026-12-15","expectedRevision":"sorting-v2-sample","action":"Log the weekly time difference after two weeks."},
    "rule":{"minimumShortfallHoursPerWeek":3,"proposal":"Stop the trial of batched sorting and retain the prior sort rule."},
    "observation":{"date":"2026-12-15","revision":"sorting-v2-sample","hoursSavedPerWeek":0}
  }
}
```

From the checkout root, run `node --test test/research-decision-memory/scripts/check-reversible-research-choices.test.mjs` to check both sets using only local fixture data. Add `--test-name-pattern=F-272ddfc2825ad3fd` before the path for the brief and label pilot checks, or `--test-name-pattern=F-4879142130b8909f` for the other pilot checks.
