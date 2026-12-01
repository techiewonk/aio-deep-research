# Two-round query lineage replay

This offline example asks three toy questions: how readers find library shelves, where readers prefer to sit, and how libraries label return bins. The query strings and result IDs below are invented. They do not describe a live search or identify real publications.

Freeze the branch order, the round cap, and the attempt limit for each round. In this example, round 1 spends two attempts on breadth; round 2 spends one attempt on a variant. Replay the supplied captures in plan order within each round. Before counting anything, match each capture to its exact query ID and text. For a variant, retain the exact round-1 parent and the recorded reason for proposing that variant. An unprobed parent cannot seed an attempted variant.

## Original plan and captures

```json lineage-plan
{
  "roundCap": 2,
  "attemptLimits": [2, 1],
  "families": ["shelf-signs", "reading-seats", "return-bins"],
  "branches": [
    {"id":"A1","family":"shelf-signs","round":1,"query":"library shelf signs wayfinding","parent":null,"expansionReason":null},
    {"id":"B1","family":"reading-seats","round":1,"query":"public library reading seat preference","parent":null,"expansionReason":null},
    {"id":"C1","family":"return-bins","round":1,"query":"library book return bin labels","parent":null,"expansionReason":null},
    {"id":"A2","family":"shelf-signs","round":2,"query":"library sign legibility shelf wayfinding","parent":"A1","expansionReason":"A1 used the phrase 'sign legibility'; replay that alternate wording."},
    {"id":"B2","family":"reading-seats","round":2,"query":"public library reading corner","parent":"B1","expansionReason":"B1 returned zero in the toy capture; try the broader phrase 'reading corner'."}
  ]
}
```

```json lineage-captures
[
  {"id":"A1","query":"library shelf signs wayfinding","recordIds":["toy-sign-legibility-v1"]},
  {"id":"B1","query":"public library reading seat preference","recordIds":[]},
  {"id":"A2","query":"library sign legibility shelf wayfinding","recordIds":["toy-shelf-wayfinding-v1","toy-sign-legibility-v1"]}
]
```

## Consolidated receipt

The receipt includes every planned branch, even when a round ran out of attempts. `B1` has a measured zero **in the toy capture**. `C1` and `B2` have no count or result list. A proposed variant retains its expansion reason even when `notRunReason` records why it was skipped. Stop after round 2; do not turn either skipped branch into evidence of absence or infer comprehensive coverage. The counts are per query, not a deduplicated study count.

```json lineage-receipt
{
  "branches": [
    {"id":"A1","family":"shelf-signs","round":1,"query":"library shelf signs wayfinding","parent":null,"expansionReason":null,"status":"probed","hitCount":1,"recordIds":["toy-sign-legibility-v1"]},
    {"id":"B1","family":"reading-seats","round":1,"query":"public library reading seat preference","parent":null,"expansionReason":null,"status":"probed","hitCount":0,"recordIds":[]},
    {"id":"C1","family":"return-bins","round":1,"query":"library book return bin labels","parent":null,"expansionReason":null,"status":"not-run","notRunReason":"round-attempt-limit"},
    {"id":"A2","family":"shelf-signs","round":2,"query":"library sign legibility shelf wayfinding","parent":"A1","expansionReason":"A1 used the phrase 'sign legibility'; replay that alternate wording.","status":"probed","hitCount":2,"recordIds":["toy-shelf-wayfinding-v1","toy-sign-legibility-v1"]},
    {"id":"B2","family":"reading-seats","round":2,"query":"public library reading corner","parent":"B1","expansionReason":"B1 returned zero in the toy capture; try the broader phrase 'reading corner'.","status":"not-run","notRunReason":"round-attempt-limit"}
  ],
  "attemptsByRound": [2, 1],
  "stop": {"afterRound":2,"reason":"round-cap"}
}
```

The [local checker](../scripts/check-two-round-query-lineage-replay.mjs) exports `replayLineage(plan, captures)` to build a receipt and `checkLineageReceipt(plan, captures, receipt)` to reject discrepancies. Pass the parsed JSON blocks as arguments. A missing capture for a budgeted probe is a replay error, not a zero. The checker does not contact an index, schedule follow-up queries, or assess evidence.
