# Qualitative discovery decision brief

Use this handoff when a qualitative theme informs a decision but the reports disagree. Keep the joint display's construct and group boundaries: show supporting and contrary spans for each group, including exceptions within a group, without turning coded reports into outcome rates. Resolve every span against its exact source revision. Codes are supplied by the analyst; a resolved locator does not validate the code or the interpretation.

In this fictional setup exercise, the candidate theme is “The arrow helps people find the first setup step.” Group A has both a favorable account and an exception; Group B has an unfavorable account. The brief gives low decision confidence: finding the first step is not measured, and both cue placement and prior practice could explain the difference in reports. Keep both explanations tied to the same evidence rather than treating either as established.

Before choosing rollout or redesign, ask whether finding the first step follows arrow placement or prior practice. In a future toy comparison, cross current versus relocated arrows with prior practice versus no practice in each group. Hold the task, wording and observation window fixed, and compare the share of eligible first attempts that find the first correct step without a hint. An improvement after relocation within both practice levels would count against a practice-only explanation. No relocation advantage at either level, but an advantage with practice at both placements, would count against the placement explanation. A mixed or indeterminate result leaves the decision unresolved. This check is proposed, not performed.

Keep three options in the handoff: **rollout** is not supported by a favorable report alone; **redesign** is a candidate to test, not an endorsed fix; **defer** is recommended while the rival explanations remain unresolved. Cite the exact spans behind the reason for each option. Even dropping a contrary row would not turn this interview-only slice into decision-grade evidence for rollout.

## Fictional records

Span offsets are zero-based, end exclusive. The uncited opening of `note-a1` is context, not part of the supporting span.

```json
{
  "sources": [
    {"id":"note-a1","revision":"toy-v1","text":"Setup: The arrow helped."},
    {"id":"note-a2","revision":"toy-v1","text":"I missed the arrow."},
    {"id":"note-b1","revision":"toy-v2","text":"The arrow confused me."}
  ],
  "reports": [
    {"id":"a-helped","group":"group-a","stance":"support","span":{"id":"note-a1","revision":"toy-v1","start":7,"end":24}},
    {"id":"a-missed","group":"group-a","stance":"contrary","span":{"id":"note-a2","revision":"toy-v1","start":0,"end":19}},
    {"id":"b-confused","group":"group-b","stance":"contrary","span":{"id":"note-b1","revision":"toy-v2","start":0,"end":22}}
  ]
}
```

From the checkout root: `node --test test/research-mixed-methods-integration/scripts/check-qualitative-discovery-decision-brief.test.mjs`.
