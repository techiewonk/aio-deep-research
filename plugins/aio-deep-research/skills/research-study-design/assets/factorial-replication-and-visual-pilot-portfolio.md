# Synthetic study-design handoffs

These are offline records for a toy material-free chamber and toy display studies. Nothing here was executed; the records are not human evidence or authorization. Replay from the repository root with `node --test test/research-study-design/scripts/check-fractional-factorial-alias-map.test.mjs test/research-study-design/scripts/check-factorial-replication-and-visual-pilot-portfolio.test.mjs`.

The physical-level ledger extends the [existing coded fraction](fractional-factorial-alias-map.md) without changing its runs or blocks. Low is a representative point; high is the upper boundary. The lower bounds are declared but not sampled. The spacing refers to the two sampled levels, not the whole allowable range. The existing alias gate still blocks a separate AB estimate.

The replication plans are pinned to a synthetic original revision and claim; the proposed success rule is not a result. The conceptual plan replaces the operational measure and does not qualify as exact. The portfolio keeps the highest fitness non-vetoed candidate per protected family (novelty breaks ties). Round two considers a new slate, not automatic carryover; keep an explicit loss flag even if a viable parent existed in round one.

The visual pilot records a prospective recognition task, two annotation-only alternatives and a later synthetic readout for each plan. All non-annotation content is identified by the same base revision within each plan. For the unit-label task, neither variant reaches 8 correct of 10. For the legend task, the permitted synthetic feedback theme motivates the comparison; both variants reach 8 of 10, leaving a null observed contrast. Engagement is descriptive and never breaks a tie. An incomplete readout leaves the decision open. The declared ordering is part of the toy record, not proof of a real preregistration event.

```json
{
  "factorial": {
    "factors": [
      {"id":"A","quantity":"temperature","unit":"degC","boundary":{"min":10,"max":30},"spacing":{"kind":"difference","step":10},"levels":{"-1":{"value":20,"role":"representative"},"1":{"value":30,"role":"boundary"}}},
      {"id":"B","quantity":"duration","unit":"min","boundary":{"min":5,"max":25},"spacing":{"kind":"difference","step":10},"levels":{"-1":{"value":15,"role":"representative"},"1":{"value":25,"role":"boundary"}}}
    ],
    "rows": [
      ["R1","B2",{"value":20,"role":"representative"},{"value":15,"role":"representative"}],
      ["R2","B1",{"value":30,"role":"boundary"},{"value":15,"role":"representative"}],
      ["R3","B2",{"value":20,"role":"representative"},{"value":25,"role":"boundary"}],
      ["R4","B1",{"value":30,"role":"boundary"},{"value":25,"role":"boundary"}],
      ["R5","B1",{"value":20,"role":"representative"},{"value":15,"role":"representative"}],
      ["R6","B2",{"value":30,"role":"boundary"},{"value":15,"role":"representative"}],
      ["R7","B1",{"value":20,"role":"representative"},{"value":25,"role":"boundary"}],
      ["R8","B2",{"value":30,"role":"boundary"},{"value":25,"role":"boundary"}]
    ]
  },
  "replication": {
    "original":{"id":"toy-score","revision":"toy-score-v1","team":"origin","claim":"Positive score contrast against the fixed reference","measure":"first-read-score","unit":"points","comparator":"fixed-reference"},
    "plans":[
      {"id":"direct","originalRevision":"toy-score-v1","team":"independent","measure":"first-read-score","unit":"points","comparator":"fixed-reference","precision":{"level":0.95,"halfWidth":2,"unit":"points","rationale":"Keep interval half-width within two points, the toy decision tolerance."},"successRule":"Interval above zero and half-width at most two points"},
      {"id":"conceptual","originalRevision":"toy-score-v1","team":"independent","measure":"delayed-read-score","unit":"points","comparator":"fixed-reference","precision":{"level":0.95,"halfWidth":2,"unit":"points","rationale":"Use the same point-scale tolerance for the alternative measure."},"successRule":"Interval above zero and half-width at most two points on the alternative measure"}
    ]
  },
  "portfolio": {
    "rules":{"families":["serial","parallel"],"comparator":"fixed-reference","maxRuns":8,"aggregationUnit":"points"},
    "rounds":[
      [
        {"id":"serial-1","family":"serial","parents":[],"edits":[],"fitness":7,"novelty":4,"seed":{"cadence":4,"unit":"points","layout":"single","comparator":"fixed-reference","runs":6}},
        {"id":"parallel-1","family":"parallel","parents":[],"edits":[],"fitness":8,"novelty":6,"seed":{"cadence":3,"unit":"points","layout":"paired","comparator":"fixed-reference","runs":8}},
        {"id":"over-cap","family":"serial","parents":[],"edits":[],"fitness":10,"novelty":9,"seed":{"cadence":4,"unit":"points","layout":"single","comparator":"fixed-reference","runs":9}}
      ],
      [
        {"id":"cadence-2","family":"serial","parents":["serial-1"],"edits":[{"operator":"set","component":"cadence","value":2}],"fitness":8,"novelty":5},
        {"id":"hybrid-2","family":"parallel","parents":["parallel-1","serial-1"],"edits":[{"operator":"inherit","component":"cadence","from":"serial-1"},{"operator":"set","component":"comparator","value":"swapped-reference"}],"fitness":10,"novelty":9},
        {"id":"unit-2","family":"parallel","parents":["parallel-1"],"edits":[{"operator":"set","component":"unit","value":"tokens"}],"fitness":9,"novelty":7}
      ]
    ]
  },
  "visual": {
    "plans": [
      {"revision":"unit-v1","stage":"preregistered-toy-plan","sequence":1,"base":"toy-display-v1","component":"unit-label","task":"Identify the unit used for the score","outcome":"correct comprehension answers","nPerVariant":10,"minCorrect":8,"variants":[{"id":"u1","annotation":"Score (points)"},{"id":"u2","annotation":"Score — measured in points"}]},
      {"revision":"legend-v1","stage":"preregistered-toy-plan","sequence":1,"base":"toy-display-v1","component":"legend","feedback":{"source":"synthetic-permitted-feedback","theme":"Confusing legends"},"task":"Identify which series is the fixed reference","outcome":"correct comprehension answers","nPerVariant":10,"minCorrect":8,"variants":[{"id":"l1","annotation":"Reference / Candidate"},{"id":"l2","annotation":"Fixed reference / Test candidate"}]}
    ],
    "readouts": [
      {"planRevision":"unit-v1","stage":"synthetic-readout","sequence":2,"rows":[{"id":"u1","n":10,"correct":6,"engaged":9},{"id":"u2","n":10,"correct":7,"engaged":4}]},
      {"planRevision":"legend-v1","stage":"synthetic-readout","sequence":2,"rows":[{"id":"l1","n":10,"correct":8,"engaged":4},{"id":"l2","n":10,"correct":8,"engaged":9}]}
    ]
  }
}
```
