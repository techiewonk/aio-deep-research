# R16 instrument design evidence replay

From the repository root, run this companion to [research instrument design](../SKILL.md):

```sh
node skills/research-instrument-design/scripts/check-instrument-tradeoff-and-pilot-replay.mjs
```

The checker reads only the record in this file and digests its exact bytes. All inputs, observations, session events, and point payouts are fictional. The receipt is not approval, validation of a real instrument, or evidence that a person, viewport, or device was tested. It needs neither credentials nor network access.

- **Design tradeoff:** The holder is for classroom shape cards. Partition by time (rigid on the desk, flexible in the packing envelope) or by space (rigid center, flexible edges). Retain both outcomes for each tested transformation: a passing mass reading cannot compensate for failed stiffness. A hard dimensional conflict is a distinct reason for rejection; a third, untested transformation remains open. The storage-case handoff preserves ergonomic functions rather than requiring the named latch. Dry-only evidence cannot establish wet transfer.
- **Assessment alignment:** Record an objective-to-task mapping and inspect each item before retaining the smallest defensible learning inference. The 90% ceiling flag is a fixture rule, not a universal cutoff. Attendance and logins measure exposure, not learning; no click or login records are ingested, and logs not permitted for this purpose are excluded.
- **Choice tasks:** The willingness-to-trade estimand here is a separate offer-specific share in each mode, not an individual switching threshold. Use different frames for two risk choices and keep the payoff state order fixed. The modeled incentive applies the selected option on one draw with two equally likely states. Hypothetical points are not delivered. The positive key checks the variable option's outcome in a specified state, not whether someone picked the obviously better choice. A defective check or payout excludes that task's estimate. Wilson intervals illustrate binomial uncertainty assuming independent choices within task; do not pool across modes, attribute a difference to incentives, or forecast demand.
- **Validity ledger:** Use identical complete rows for expected-proxy and format-cue correlations. Preserve both even if one undermines the construct interpretation. The format-controlled comparison is a plan, not a completed test.
- **Pilot burden:** `reached` counts sessions entering each viewport/stage, including sessions that later exit. Mean elapsed time includes completion or exit; zero reaches has no mean. `validationFailures` counts events, while `recovered` counts sessions that complete that stage after a failure. Report only fictional aggregates, not event traces or responses. Real small-cell release would require separate review of disclosure risk and permissions.

Provenance: independently authored synthetic fixture. No upstream bodies consulted. The baseline offers study comparison, construct mapping, scoring, routing, and instrument checks for mismatched anchors, but not these specific constraint, learning, elicitation, matched-correlation, or burden receipts.

```instrument-design-1-v1
{
  "version": "instrument-design-1-v1",
  "holder": {
    "conflict": {"classification":"operating-state and mass–stiffness tradeoff","statement":"More rigid support on the measurement desk can add mass and make the holder too inflexible for packing."},
    "criteria": [
      {"id":"stiffness","test":"desk support score","unit":"score","condition":"measuring","min":8},
      {"id":"flexibility","test":"packing flex score","unit":"score","condition":"packing","min":6},
      {"id":"mass","test":"holder mass","unit":"g","condition":"assembled","max":100}
    ],
    "candidates": [
      {"id":"switch-state","principle":"separate by time","change":"Lock a support for measurement, fold it away for packing.","observations":{
        "stiffness":{"test":"desk support score","unit":"score","condition":"measuring","value":9},
        "flexibility":{"test":"packing flex score","unit":"score","condition":"packing","value":7},
        "mass":{"test":"holder mass","unit":"g","condition":"assembled","value":93}
      }},
      {"id":"split-zones","principle":"separate by space","change":"Place support in a center panel with flexible side zones.","incompatibility":{"constraint":"assembled width at most 30 cm","reason":"minimum width of split zones is 33 cm"},"observations":{
        "stiffness":{"test":"desk support score","unit":"score","condition":"measuring","value":5},
        "flexibility":{"test":"packing flex score","unit":"score","condition":"packing","value":7},
        "mass":{"test":"holder mass","unit":"g","condition":"assembled","value":82}
      }},
      {"id":"change-material","principle":"separate by condition","change":"Explore a surface that stiffens under desk support; no comparable readings available.","observations":{}}
    ]
  },
  "storageCase": {
    "request":"Add a lever latch to the classroom card case.",
    "functionStatement":"Hold at least 12 N and permit release between 4 and 7 N without specifying the mechanism; verify whether the same release band transfers to wet handling.",
    "inherited":[
      {"id":"hold-load","test":"case hold","unit":"N","condition":"dry","min":12},
      {"id":"release-force","test":"case release","unit":"N","condition":"dry","min":4,"max":7},
      {"id":"wet-transfer","test":"case release","unit":"N","condition":"wet","min":4,"max":7}
    ],
    "observations":{
      "hold-load":{"test":"case hold","unit":"N","condition":"dry","value":13},
      "release-force":{"test":"case release","unit":"N","condition":"dry","value":5}
    }
  },
  "learning": {
    "ceilingAt":0.9,
    "objectives":[{"id":"justify","skill":"justify a diagram"},{"id":"classify","skill":"classify unfamiliar shapes"}],
    "tasks":[
      {"id":"printed-key","objective":"classify","skill":"classify unfamiliar shapes","cue":true,"maxScores":10,"scored":10},
      {"id":"new-shapes","objective":"classify","skill":"classify unfamiliar shapes","cue":false,"maxScores":6,"scored":10}
    ],
    "logs":[
      {"objective":"justify","kind":"login","permitted":false},
      {"objective":"justify","kind":"attendance","permitted":true},
      {"objective":"classify","kind":"click","permitted":false}
    ]
  },
  "choices": {
    "states":["tails","heads"],
    "assumptions":["Each state has probability 1/2, declared before choosing.","One simulated draw resolves the selected option in incentivized tasks; stated choices are imagined, not paid.","The Wilson intervals assume independent answers within each task."],
    "tasks":[
      {"id":"stated-gain","mode":"hypothetical","frame":"gain from zero","prompt":"Imagine keeping 4 points for sure or receiving 0 on tails and 10 on heads.","choice":[[4,4],[0,10]],
       "check":{"type":"state-payout","optionIndex":1,"stateIndex":0,"key":0},"answers":["variable","variable","variable","fixed","fixed"]},
      {"id":"points-deduction","mode":"incentivized","frame":"deduction from ten","prompt":"From 10 fictional credits, give up 6 for sure or give up 10 on tails and none on heads. Your chosen option determines simulated points on one draw.","choice":[[4,4],[0,10]],"promised":[[4,4],[0,10]],"observed":[[4,4],[0,10]],
       "check":{"type":"state-payout","optionIndex":1,"stateIndex":1,"key":10},"answers":["variable","fixed","fixed","fixed","fixed"]},
      {"id":"miswired-points","mode":"incentivized","frame":"deduction from ten","prompt":"Keep 4 points or draw for 0 on tails and 10 on heads.","choice":[[4,4],[0,10]],"promised":[[4,4],[0,10]],"observed":[[4,4],[0,8]],
       "check":{"type":"pick-better","options":[[1,1],[2,3]],"key":1},"answers":["variable","fixed"]}
    ]
  },
  "validity": {
    "construct":"rule-based indexing of classroom cards",
    "rows":[{"score":1,"proxy":1,"cue":10},{"score":2,"proxy":3,"cue":20},{"score":3,"proxy":2,"cue":30},{"score":4,"proxy":5,"cue":40},{"score":5,"proxy":4,"cue":50}],
    "controlledComparison":"Hold rule difficulty fixed, independently vary formatting across otherwise equivalent tasks, and compare agreement with the expected proxy within formats."
  },
  "pilot": {
    "viewports":["compact","wide"], "stages":["instructions","exercise","review"],
    "sessions":[
      {"viewport":"compact","stages":[
        {"id":"instructions","events":[{"kind":"start","second":0},{"kind":"complete","second":10}]},
        {"id":"exercise","events":[{"kind":"start","second":10},{"kind":"validation-failure","second":20},{"kind":"complete","second":40}],"response":"fictional-response-not-for-receipt"},
        {"id":"review","events":[{"kind":"start","second":40},{"kind":"complete","second":48}]}
      ]},
      {"viewport":"compact","stages":[
        {"id":"instructions","events":[{"kind":"start","second":0},{"kind":"complete","second":12}]},
        {"id":"exercise","events":[{"kind":"start","second":12},{"kind":"exit","second":32}]}
      ]},
      {"viewport":"wide","stages":[
        {"id":"instructions","events":[{"kind":"start","second":0},{"kind":"complete","second":8}]},
        {"id":"exercise","events":[{"kind":"start","second":8},{"kind":"complete","second":22}]},
        {"id":"review","events":[{"kind":"start","second":22},{"kind":"complete","second":28}]}
      ]}
    ]
  }
}
```
