# Study design handoff replay

This offline exercise uses fictional learning centers and administrative records. From the checkout root, replay the Markdown record with Node. For a reviewed handoff, use the digest fixed by the reviewer, not a freshly calculated digest of the candidate. To demonstrate locally in a POSIX shell:

```sh
fixture=skills/research-study-design/assets/pinned-study-design-handoff.md
expected=$(sha256sum "$fixture" | cut -d ' ' -f 1)
node skills/research-study-design/scripts/check-pinned-study-design-handoff.mjs "$expected" < "$fixture"
```

On PowerShell at the checkout root:

```powershell
$fixture = 'skills/research-study-design/assets/pinned-study-design-handoff.md'
$expected = (Get-FileHash -Algorithm SHA256 $fixture).Hash.ToLowerInvariant()
cmd /c "node skills/research-study-design/scripts/check-pinned-study-design-handoff.mjs $expected < $fixture"
```

The receipt separates protocol findings from arm arithmetic, design eligibility from selection, local comparisons from pooling, and observed values from missing ones. The case/interview comparison adds a pre-collection methods crosswalk to the owner's existing quote attribution check. `ordinal` is a zero-based index into the declared Cartesian product; the bound applies before filtering and unexamined tuples are neither accepted nor rejected. Pooling is a check against declared equivalence and minimum independent-unit counts, not a power or measurement-invariance analysis. The nested parent/subunit check applies equally to any repeated observations nested in their independent source (for example, ratings within classrooms); it does not prescribe data collection.

All refs, objections and measurements below are invented. A valid receipt can contain open and blocked findings. It does not verify source contents, assert real review, grant research approval, run statistical models or select a design for the owner.

```design-grouped-study-design-1
{
  "schema": "design-grouped-study-design-1",
  "trial": {
    "draftRevision": "study-r4",
    "concealment": {"status":"violation", "evidence":"fixture-log-r2#visible-assignment"},
    "arms": [
      {"id":"desk-card", "assigned":8, "analyzed":8, "exclusions":[]},
      {"id":"wall-card", "assigned":7, "analyzed":6, "exclusions":[{"id":"record-W4", "reason":"Duplicate outcome form under the declared analysis rule"}]},
      {"id":"standard", "assigned":9, "analyzed":9, "exclusions":[]}
    ]
  },
  "qualitative": {
    "questions": [
      {"id":"meaning", "aim":"interpretive", "question":"What does restarting a worksheet mean to adult learners?", "options":[
        {"id":"interviews", "method":"interview-study", "ontology":"Situated accounts", "epistemology":"Interpret reported meanings", "axiology":"Honor learner accounts", "alignment":"Treat interpretations as contextual rather than universal", "recruitment":"Offer invitations across morning and evening classes", "collection":"Open-ended individual interviews", "analysis":"Compare interpretations across accounts", "negativeCases":"Retain accounts that describe restarts as helpful", "accessConfirmed":true, "accessRationale":"Fixture records access to both class schedules", "fitRationale":"Learners can explain meanings that are not in policy documents"},
        {"id":"case", "method":"comparative-case", "ontology":"Situated practice", "epistemology":"Triangulate records and accounts", "axiology":"Retain differing accounts", "alignment":"Restrict interpretation to bounded sites", "recruitment":"Invite staff from both sites and learners from both schedules", "collection":"Site logs and accounts", "analysis":"Build a matrix within and across sites", "negativeCases":"Retain sites where the policy was not followed", "accessConfirmed":false, "accessRationale":"Only one site has a usable log in this fixture", "fitRationale":"Good for site practice but gives less direct access to individual meanings"},
        {"id":"co-analysis", "method":"participatory", "ontology":"Socially situated practice", "epistemology":"Co-interpret accounts", "axiology":"Share interpretation", "alignment":"Interpretation must include learners", "recruitment":"Invite across class schedules", "collection":"Reflection notes", "analysis":"Review tentative themes jointly", "negativeCases":"Preserve dissent separately", "accessConfirmed":true, "interpretationRole":false, "accessRationale":"Learners can be contacted but no interpretation role is recorded", "fitRationale":"Could include learner interpretations only after revising the design"}
      ]},
      {"id":"policy", "aim":"policy-comparison", "question":"How do two centers implement their worksheet return policies?", "options":[
        {"id":"case", "method":"comparative-case", "ontology":"Context-dependent implementation", "epistemology":"Compare bounded sites using two record types", "axiology":"Represent conflicting accounts", "alignment":"Limit comparison to these cases", "recruitment":"Invite staff by role at both sites", "collection":"Versioned policy manuals and staff accounts", "analysis":"Compare common and divergent steps across sites", "negativeCases":"Retain cases that bypass the written process", "accessConfirmed":true, "accessRationale":"Both manuals and staff are available in the fixture", "fitRationale":"Bounded case comparison links policy text to site implementation"},
        {"id":"co-analysis", "method":"participatory", "ontology":"Socially situated practice", "epistemology":"Co-interpret accounts", "axiology":"Share interpretation", "alignment":"Learners need hands-on access to the analysis", "recruitment":"Invite learner representatives at both centers", "collection":"Joint policy notes", "analysis":"Interpret with learner representatives", "negativeCases":"Log unresolved objections", "accessConfirmed":false, "interpretationRole":true, "accessRationale":"Fixture has no contact route for one center", "fitRationale":"Could surface learner priorities, but the required access is absent"}
      ]}
    ],
    "quotes": [
      {"id":"q1", "participant":"learner-A", "locator":"toy-notes#1", "stance":"supports", "text":"I looked back at the example."},
      {"id":"q2", "participant":"learner-A", "locator":"toy-notes#2", "stance":"supports", "text":"The last line helped."},
      {"id":"q3", "participant":"learner-A", "locator":"toy-notes#3", "stance":"supports", "text":"I kept the old sheet."},
      {"id":"q4", "participant":"learner-A", "locator":"toy-notes#4", "stance":"supports", "text":"I marked my place."},
      {"id":"q5", "participant":"learner-A", "locator":"toy-notes#5", "stance":"contrary", "text":"One day I started again without notes."}
    ]
  },
  "precedent": {
    "draftRevision":"study-r4", "comparators":[{"id":"desk-script"},{"id":"self-guided-kiosk"}],
    "precedents":[
      {"id":"desk-pilot", "comparator":"desk-script", "revision":"desk-note-r3", "locator":"toy-desk#method", "applicable":true, "rationale":"Same staff-led delivery and target task"},
      {"id":"old-kiosk", "comparator":"self-guided-kiosk", "revision":"kiosk-note-r1", "locator":"toy-kiosk#scope", "applicable":false, "rationale":"Records attendance only, not self-guided help"}
    ], "review":{"id":"handoff-2", "draftRevision":"study-r4", "status":"pending"}
  },
  "alternatives": {
    "factors":[{"id":"schedule", "levels":["continuous","sparse"]},{"id":"desk", "levels":["north","south","annex"]}],
    "constraints":[{"id":"no-annex-continuous", "forbidden":{"schedule":"continuous","desk":"annex"}, "rationale":"Annex has only intermittent staffing"}],
    "limit":6,
    "change":{"assumption":"schedule", "before":"continuous", "after":"sparse", "constraintId":"staff-minutes", "budget":30, "beforeCost":60, "afterCost":20, "fixed":{"measure":"worksheet restart", "site":"north"}, "outcome":{"measure":"Share of missed restart events", "check":"Compare sampled vs reference counts in a separately reviewed toy replay"}}
  },
  "pooling": {
    "claim":"Compare worksheet restart scores", "countries":[
      {"id":"Alderland", "instrumentRevision":"form-a2", "translationRevision":"translation-a3", "pilotRevision":"pilot-a2", "heterogeneityNote":"Evening schedules differ", "heterogeneityReviewed":true, "localMeasureSupported":true},
      {"id":"Bellshore", "instrumentRevision":"form-b2", "translationRevision":"translation-b5", "pilotRevision":"pilot-b3", "heterogeneityNote":"Evening results remain imprecise", "heterogeneityReviewed":true, "localMeasureSupported":true}
    ], "items":[
      {"id":"marked-page", "equivalence":{"Alderland":"pass","Bellshore":"pass"}, "evidence":"toy-pilot#marked-page"},
      {"id":"asked-for-help", "equivalence":{"Alderland":"pass","Bellshore":"fail"}, "evidence":"toy-pilot#help-wording"}
    ], "strata":[
      {"id":"a-evening", "country":"Alderland", "available":26, "minimum":24},
      {"id":"b-evening", "country":"Bellshore", "available":12, "minimum":24}
    ]
  },
  "reviews": {
    "lenses":[
      {"id":"operations", "position":"conditional-complete-records", "objection":"Incomplete logs may simply follow staffing gaps", "evidence":"toy-audit#missing-by-shift"},
      {"id":"measurement", "position":"hold", "objection":"People who are struggling may be less likely to submit forms", "evidence":"toy-audit#partial-form-sample"}
    ], "conditional":{"decision":"Hold causal comparison", "premise":"Missingness may track the recorded baseline score within shift", "check":"Tabulate missingness by baseline score band within shift", "reverseIf":"All absolute gaps are below 5 points in the declared sensitivity check", "revisedDecision":"Reopen review of the descriptive comparison"},
    "owner":"study-owner-role", "criteria":[{"id":"spillover","rule":"Compare likely cross-unit contact"},{"id":"imbalance","rule":"Compare balance of baseline worksheet volume"}],
    "designs":[
      {"id":"classes", "proposalRef":"toy-proposal-A-r2", "assignmentUnit":"classroom", "biasObjection":"Learners in adjacent rooms may share cards", "evidence":"toy-site-map#adjacency"},
      {"id":"centers", "proposalRef":"toy-proposal-B-r1", "assignmentUnit":"center", "biasObjection":"Few centers may leave baseline volume imbalanced", "evidence":"toy-register#baseline-volume"}
    ], "comparison":[
      {"criterion":"spillover", "byDesign":{"classes":"Shared break areas","centers":"No shared break areas in the fixture"}, "rationale":"Center boundaries address recorded contact better"},
      {"criterion":"imbalance", "byDesign":{"classes":"More same-volume clusters","centers":"Too few comparable centers"}, "rationale":"The volume criterion favors the classroom design in this fixture"}
    ]
  },
  "cycles": {
    "cycles":[
      {"id":"cycle-1", "plan":"Post one prompt at opening", "rights":[{"id":"learner-panel", "decisionRight":"Choose prompt timing and retain dissent"}],
       "observations":[{"id":"late-arrivals", "finding":"Evening arrivals miss the opening prompt", "locator":"toy-cycle1#attendance"}],
       "objections":[{"id":"crowding", "status":"open", "text":"Extra prompts could cause a queue"}],
       "handoff":{"observation":"late-arrivals", "next":"cycle-2", "nextPlan":"Repeat prompt at evening arrival", "rationale":"Address the missed arrivals without changing the wording"}},
      {"id":"cycle-2", "plan":"Repeat prompt at evening arrival", "rights":[{"id":"learner-panel", "decisionRight":"Retain or remove the repeated prompt"}],
       "observations":[{"id":"queues", "finding":"Queue length was not recorded", "locator":"toy-cycle2#unknowns"}], "objections":[]}
    ], "transfer":{"context":"Adult centers with staggered arrivals", "similarityToCheck":"Shift schedule and lobby layout", "rationale":"The timing problem may recur in a similar setting; check context locally first"}
  },
  "priorEvidence": {
    "target":{"outcome":"restart count", "unit":"restarts per class", "contrast":"prompt vs usual", "window":"one week", "population":"adult evening classes"},
    "results":[
      {"id":"prior-a", "revision":"toy-pilot-a-r1", "locator":"toy-pilot-a#result", "method":"Before-after comparison", "assumptions":"Comparable class change absent other shifts", "confound":"Instructor schedule changed", "effect":2, "outcome":"restart count", "unit":"restarts per class", "contrast":"prompt vs usual", "window":"one week", "population":"adult evening classes"},
      {"id":"prior-b", "revision":"toy-pilot-b-r2", "locator":"toy-pilot-b#result", "method":"Feedback form", "assumptions":"Comparable scoring within site", "effect":4, "outcome":"satisfaction", "unit":"score points", "contrast":"prompt vs usual", "window":"one week", "population":"adult evening classes"}
    ], "sensitivity":{"prior-a":{"rationale":"Instructor scheduling could explain the whole difference; include no effect", "scenarios":[0,1,2]}}
  },
  "observational":[
    {"id":"controls", "kind":"matched", "caseFrame":"evening-enrollment", "controlFrame":"day-enrollment", "recruitmentRule":"Match on level after recruiting controls from a different schedule"},
    {"id":"cohort", "kind":"timeline", "eligibility":5, "timeZero":5, "assignment":5, "followUp":5, "ascertainmentStart":3, "ascertainmentEnd":12, "exposureKnown":5, "observations":[{"id":"early-form","day":3,"ascertainable":true,"value":1},{"id":"lost-form","day":8,"ascertainable":false,"value":0},{"id":"present-form","day":9,"ascertainable":true,"value":0}]},
    {"id":"emulation", "kind":"timeline", "eligibility":5, "timeZero":5, "assignment":5, "followUp":5, "ascertainmentStart":5, "ascertainmentEnd":12, "exposureKnown":9, "observations":[{"id":"missing","day":8,"ascertainable":false}]},
    {"id":"nested", "kind":"nested", "independentUnit":"classroom", "analysisUnit":"worksheet", "subunit":"worksheet", "rows":[{"id":"w1","parent":"room-A","batch":"scan-one"},{"id":"w2","parent":"room-A","batch":"scan-one"},{"id":"w3","parent":"room-B","batch":"scan-two"},{"id":"w4","parent":"room-B","batch":"scan-two"}]}
  ]
}
```
