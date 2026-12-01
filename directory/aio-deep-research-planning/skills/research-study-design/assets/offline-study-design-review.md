# Offline study-design review

This worksheet uses fictional school, library and classroom planning records. It reports evidence references and holds; it does not authenticate references, confirm a researcher decision, grant clearance or issue device commands.

From the repository root in a checkout:

```sh
node skills/research-study-design/scripts/review-offline-study-design.mjs skills/research-study-design/assets/offline-study-design-review.md
node --test test/research-study-design/offline-study-design-review.test.mjs
```

## Identification and specification

Use assignment information to choose the comparison, not predictive accuracy: the [quasi-experimental identification and handoff replay](quasi-experimental-identification-and-handoff.md) covers time-of-adoption DiD (pre-period placebo), cutoff RD (covariate and placebo checks) and randomized-encouragement IV (first-stage screen, not proof of exclusion). Its numerically equal naive comparison with ineligible controls is not a causal alternative. The new event-time receipt uses independent pairs and a last-pre-period reference. Every horizon has its own eligibility ledger and paired t interval; cohorts in treatment or anticipation at either endpoint cannot be controls. Wide placebo intervals are inconclusive, not affirmative evidence. These are marginal toy intervals, not simultaneous event-study bands or estimates for every staggered treatment cohort.

The two-period replay computes a paired contrast with a prespecified t interval. The separate conjugate normal sensitivity screen takes its standard error as fixed and checks whether the decision threshold changes across the declared priors; it is not production Bayesian uncertainty. A concurrent treated-cohort change blocks identification independently of the arithmetic. Neither fit success nor a clean diagnostic warrants causal wording.

The specification review retains the hypothesis and inspected-data summary separately, records what blocks each candidate strategy, and offers only a post-only summary or a bounded conceptual replication. Ask the researcher which feasible scope they want, document its deviations and bind any later confirmation to that scope and revision. No researcher confirmation or selection is in this fixture. Do not copy the original causal scope into a confirmation for a fallback.

## Feasibility and observation

Use inclusive calendar days and the lower of calendar throughput and site capacity. A delay is a scenario, not a probabilistic forecast. The enrollment funnel tracks the first source-linked input that pushes expected counts below target; neither site arithmetic nor the funnel can grant clearance. Match designs to the supplied checklist revisions and check registration and approval references independently. A missing reference stays open.

Review changes to instruments with their accountable owner. A changed item without a comparability bridge cannot be pooled across revisions. Preserve conflicting accounts and positionality separately from restrictions on collecting new evidence. The toy observing grid is pre-calibrated metadata for a classroom sky exercise, with a stable priority sort after mask and compatibility exclusions. Report requested time before exclusions; verify the proposed list separately against the sixty-minute budget. There is no camera, mount, live lookup or device output.

## Measurement and comparison

For matching, keep the original plan and use the pooled pre-match standard deviation as the fixed scale for both balance summaries. For classroom outcomes, give each classroom its own mean of aligned items. There is only one classroom per arm, so the outcome difference is descriptive and no effect interval is reported; fidelity counts remain separate. The thumbnail comparison holds the base revision and unit label fixed and changes placement only. Its declared ordering and scores are synthetic, not evidence that a preregistration or human pilot occurred. Count diary coverage independently of workload and leave absent participant-weeks unobserved. Do not compare unequally finished prototypes; repeat the same success tasks with matched polish and stimuli. Retain help, completion, and unaided completion as distinct observations.

```study-design-review-v1
{
  "revision": "classroom-library-design-r1",
  "eventTime": {
    "staggered": {
      "plan": {"estimand":"Focal library cohort mean outcome change relative to eligible libraries by event time","estimator":"Equally weighted matched-pair difference-in-differences","uncertainty":"Marginal 95% paired t interval","anticipation":1,"placeboTolerance":0.5},
      "adoption": 0, "periods": [-2,-1,0,1],
      "pairs": [
        {"id":"later-a","controlAt":1,"treated":[8,10,12,13],"control":[18,20,28,30]},
        {"id":"later-b","controlAt":3,"treated":[6,10,13,15],"control":[18,20,21,22]},
        {"id":"later-c","controlAt":4,"treated":[8,10,14,16],"control":[18,20,21,22]},
        {"id":"never-d","controlAt":null,"treated":[12,10,15,17],"control":[18,20,21,22]}
      ]
    }
  },
  "twoPeriod": {
    "confounded": {
      "plan": {"revision":"paired-plan-r1","estimand":"Mean change attributable to extending the toy library reminder among adopting branches","estimator":"Paired difference-in-differences","uncertainty":"Marginal 95% paired t interval, prespecified in toy plan","decisionThreshold":0,"priors":[{"id":"broad","mean":0,"sd":5},{"id":"skeptical","mean":-2,"sd":0.25}]},
      "pairs": [
        {"id":"a","treated":[10,12],"control":[20,21]}, {"id":"b","treated":[10,13],"control":[20,21]},
        {"id":"c","treated":[10,14],"control":[20,21]}, {"id":"d","treated":[10,15],"control":[20,21]}
      ],
      "concurrentChanges":[{"id":"weekend-hours-r2","cohort":"treated","period":"post","description":"Adopting branches also extended weekend hours"}]
    }
  },
  "reporting": {
    "checklists":[
      {"design":"observational","revision":"classroom-observation-r2","source":"toy reporting card O:2","registrationRequired":false,"approvalEvidenceRequired":true},
      {"design":"randomized","revision":"classroom-allocation-r3","source":"toy reporting card R:3","registrationRequired":true,"approvalEvidenceRequired":true}
    ],
    "designs":[{"id":"library-log","design":"observational","approval":"toy archive index A:1"},{"id":"lesson-order","design":"randomized"}]
  },
  "specification": {
    "revision":"desk-interview-draft-r2","expectation":"A reminder reduces average time to resume a worksheet.","contribution":"Clarify what can be learned from the available toy desk logs.",
    "panel":[{"desk":"toy-east","period":"post","cohort":"adopting","minutes":6},{"desk":"toy-west","period":"post","cohort":"adopting","minutes":9}],
    "strategies":[{"id":"timing","needsPre":true,"needsComparison":true,"needsAssignment":true},{"id":"cutoff","needsPre":false,"needsComparison":true,"needsAssignment":true}],
    "questions":[{"id":"effect","rank":1,"kind":"causal","text":"Does the reminder reduce time?","estimand":"Average effect on restart minutes in adopting desks","design":"timing"},{"id":"summary","rank":2,"kind":"descriptive","text":"What times did desks log?","estimand":"Mean logged post-rollout restart minutes","design":"post-only"}],
    "originalInputs":[{"id":"baseline-r1","available":false},{"id":"allocation-r1","available":false}],
    "alternatives":[
      {"id":"post-only","kind":"post-only","scope":"Summarize observed post-rollout desk times, without attributing differences","deviations":["No pre-period or comparison group"]},
      {"id":"conceptual","kind":"conceptual-replication","scope":"Review a bounded proposal to use days-to-resume in another fictional library setting","deviations":["Original inputs missing","Alternative measure and setting; not an exact replication"]}
    ]
  },
  "capacity": {
    "target":90,"deadline":"2030-01-10",
    "sites":[{"id":"east","start":"2030-01-01","capacity":60,"perDay":5,"delayDays":0,"source":"toy desk schedule East:1"},{"id":"west","start":"2030-01-05","capacity":60,"perDay":8,"delayDays":3,"source":"toy desk schedule West:2"}],
    "funnel":[{"id":"eligible","count":120,"source":"toy workshop roster forecast R:3"},{"id":"enrolled","fraction":0.7,"source":"toy conversion assumption E:4"}]
  },
  "fieldwork": {
    "cycles":[{"id":"listen","revision":"guide-r1"},{"id":"reflect","revision":"guide-r2"}],
    "change":{"item":"restart","from":"guide-r1","to":"guide-r2","requestedBy":"toy participant circle","requestReference":"circle note C:2","approvalOwner":"school project review lead"},
    "analyses":[{"id":"restart score trend","items":["restart"]},{"id":"unchanged access tally","items":["access"]}],
    "fieldwork":{
      "accounts":[{"id":"o1","kind":"observation","locator":"O:3","text":"The class resumed with the cue on display."},{"id":"i1","kind":"interview account","locator":"I:5","text":"The cue was not visible from my seat; I asked a peer."}],
      "conflicts":[["o1","i1"]],"positionality":"The toy observer was the designer of the cue and stood by the display.",
      "groups":[{"id":"after-school group"}]
    }
  },
  "observing": {
    "grid":{"width":3,"height":3,"modes":["paper-grid"]},
    "windowMinutes":60,"setupMinutes":2,
    "cases":[
      {"id":"budget","orientation":"north-up","gridRevision":"classroom-sky-mask-r1","flagged":[],"incompatible":"fictional-patch-c"},
      {"id":"masked","orientation":"north-up","gridRevision":"classroom-sky-mask-r2","flagged":[[1,2]]},
      {"id":"unknown","orientation":"unknown","gridRevision":"classroom-sky-mask-r2","flagged":[[1,2]]}
    ],
    "targets":[
      {"id":"fictional-patch-a","x":0,"y":0,"mode":"paper-grid","exposures":3,"minutes":8,"overhead":1,"priority":1},
      {"id":"fictional-patch-b","x":1,"y":2,"mode":"paper-grid","exposures":4,"minutes":7,"overhead":1,"priority":3},
      {"id":"fictional-patch-c","x":2,"y":1,"mode":"paper-grid","exposures":2,"minutes":10,"overhead":2,"priority":2}
    ]
  },
  "matching": {
    "plan":{"revision":"match-workshop-r1","estimand":"Effect for exposed fictional workshops under the declared match","matchOn":"baseline","covariates":["baseline","workload"],"limit":0.2,"caliper":0.25},
    "exposed":[{"id":"e1","baseline":1,"workload":8},{"id":"e2","baseline":2,"workload":9},{"id":"e3","baseline":3,"workload":10}],
    "unexposed":[{"id":"u1","baseline":1,"workload":1},{"id":"u2","baseline":2,"workload":2},{"id":"u3","baseline":3,"workload":3}]
  },
  "education": {
    "plan":{"assignmentUnit":"classroom","proposedIndependentUnit":"student","objectives":["identify patterns"],"items":[{"id":"patterns","objective":"identify patterns"},{"id":"colors","objective":"name colors"}]},
    "classrooms":[{"id":"oak","arm":"new","students":[{"patterns":2,"colors":0},{"patterns":4,"colors":0}],"delivered":2,"planned":4},{"id":"elm","arm":"reference","students":[{"patterns":1,"colors":8},{"patterns":3,"colors":8}],"delivered":4,"planned":4}]
  },
  "recognition": {
    "plan":{"revision":"recognition-r1","sequence":1,"thumbnailRevision":"fictional-library-score-thumbnail-r1","unitLabel":"points","task":"At thumbnail size identify the unit used for the score","n":10,"minCorrect":8,"variants":[{"id":"below","placement":"below title"},{"id":"beside","placement":"beside score"}]},
    "readout":{"planRevision":"recognition-r1","sequence":2,"rows":[{"id":"below","n":10,"correct":6},{"id":"beside","n":10,"correct":7}]}
  },
  "diary": {
    "revision":"reading-room-diary-r2","participants":["toy-a","toy-b"],"weeks":["w1","w2"],
    "entries":[{"id":"d1","participant":"toy-a","week":"w1","minutes":4},{"id":"d2","participant":"toy-a","week":"w1","minutes":3},{"id":"d3","participant":"toy-a","week":"w2","minutes":5},{"id":"d4","participant":"toy-b","week":"w1","minutes":6}]
  },
  "usability": {
    "prototypes":[{"id":"drawer","polish":"sketch","stimulusRevision":"toy-catalog-r1"},{"id":"tabs","polish":"finished mockup","stimulusRevision":"toy-catalog-r2"}],"matchedStimulus":"toy-catalog-r3",
    "tasks":[{"id":"find","successCriterion":"Open the exact worksheet specified on the task card"},{"id":"save","successCriterion":"Save the worksheet in the practice folder"}],
    "attempts":[{"id":"attempt1","prototype":"drawer","task":"find","completed":true,"help":"Moderator pointed to the search control"},{"id":"attempt2","prototype":"tabs","task":"save","completed":true,"help":null}]
  }
}
```
