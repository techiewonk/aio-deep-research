# Theory mapping: synthetic comparison fixtures

R12 worked records for packet `B-014f05d5e716e536`. All source IDs, spans,
review states and revisions below are fictional and local to this example.
From the repository root, run `node --test test/research-theory-mapping/scripts/check-model-blend-taxonomy-and-ontology.test.mjs`.
The tests read the JSON below and call the companion checker directly. This
is not evidence of external tool use, causality, or study authorization.

## F-07367246b12e154f: models and taxonomy

Align directed roles and predicates before comparing labels. Keep both
spans for a shared relation; a matching word with different roles does not
count. Compare blend and source-alone outcomes using the same measure. A
computed interaction pertains only to the declared Boolean model.

Use reviewed records with a single supported candidate to populate the
proposed branch/leaf map. A record with multiple candidates stays unplaced;
a leaf without placed evidence stays unsupported. The proposed map does not
replace the prior approved fixture revision. The checker does not approve
revisions or authenticate an approval.

```json
{
  "models": [
    {"source":"tray-model","revision":"r1","relations":[
      {"locator":"L1","excerpt":"A guide reduces misplaced tiles.","from":"cue","predicate":"reduces","to":"routing-errors","term":"guide"},
      {"locator":"L2","excerpt":"A buffer holds spare tiles.","from":"storage","predicate":"holds","to":"spares","term":"buffer"}
    ]},
    {"source":"card-model","revision":"r3","relations":[
      {"locator":"L4","excerpt":"A marker reduces cards filed in the wrong slot.","from":"cue","predicate":"reduces","to":"routing-errors","term":"marker"},
      {"locator":"L5","excerpt":"A buffer delays card release.","from":"delay","predicate":"postpones","to":"release","term":"buffer"}
    ]}
  ],
  "blend": {"factors":["guide","latch"],"outcomes":[
    {"id":"guided-lock","measure":"guided-lock-flag","sourceMeasures":["guided-lock-flag","guided-lock-flag"],"blendMeasure":"guided-lock-flag","rule":"all","requires":["guide","latch"]},
    {"id":"guide-visible","measure":"visibility-flag","sourceMeasures":["visibility-flag","visibility-flag"],"blendMeasure":"visibility-flag","rule":"all","requires":["guide"]}
  ]},
  "taxonomy": {
    "draftRevision":"r5",
    "approvedPrior":{"revision":"r4","label":"Card and tray practices"},
    "branches":[{"id":"organizing","leaves":["routing","batching","stacking"]}],
    "records":[
      {"id":"P1","reviewed":true,"term":"marker","candidates":["routing"],"span":{"source":"P1","revision":"r1","locator":"p2","excerpt":"Markers indicate destinations."}},
      {"id":"P2","reviewed":true,"term":"packet","candidates":["batching"],"span":{"source":"P2","revision":"r2","locator":"p4","excerpt":"Packets group outgoing cards."}},
      {"id":"P3","reviewed":true,"term":"buffer","candidates":["routing","batching"],"span":{"source":"P3","revision":"r1","locator":"p3","excerpt":"Buffer could refer to a staging area or a group."}},
      {"id":"P4","reviewed":true,"term":"bin code","candidates":["routing"],"span":{"source":"P4","revision":"r1","locator":"p5","excerpt":"Bin codes mark destinations."}},
      {"id":"P5","reviewed":true,"term":"bundle","candidates":["batching"],"span":{"source":"P5","revision":"r1","locator":"p6","excerpt":"Bundles group dispatches."}},
      {"id":"P6","reviewed":true,"term":"slot","candidates":["routing"],"span":{"source":"P6","revision":"r1","locator":"p7","excerpt":"Slot numbers guide placement."}}
    ]
  }
}
```

The six-paper case uses the complete corpus and all proposed leaves. The
four-paper case uses P1–P4 with the routing and batching leaves, including
one exact duplicate of P1 to exercise deduplication.

## F-0a701a0566f46319: ontology and transfer

The competency audit checks directed class signatures, explicit evidence
spans and any hierarchy dependencies named by each query. It does not prove
semantic completeness or infer edges, class identity or alias resolution.
In the frozen defective revision `r2`, the `route-placement` query depends
on the cyclic hierarchy and on a relation with no range. The directed reuse
case applies the `r3` replacement below to that relation and its edge and
clears the hierarchy cycle, so the reversed signature is tested separately.

Look up patterns by exact source, revision and locator, not label similarity.
Record conditions unconfirmed by the proposed context without dropping either
entry. A match on declared conditions would not establish transfer validity.

```json
{
  "ontology": {
    "revision":"r2",
    "prior":{"revision":"r1","relations":[{"term":"routes","domain":"card","range":"tray"}]},
    "classes":[
      {"id":"card","aliases":["holder"],"span":{"source":"toy-glossary","revision":"r1","locator":"L1","excerpt":"Card: item to file."}},
      {"id":"tray","aliases":["holder"],"span":{"source":"toy-glossary","revision":"r1","locator":"L2","excerpt":"Tray: destination."}},
      {"id":"marker","aliases":[],"span":{"source":"toy-glossary","revision":"r1","locator":"L3","excerpt":"Marker: label on a card."}},
      {"id":"holder-insert","aliases":[]}
    ],
    "subclasses":[["card","tray"],["tray","card"]],
    "relations":[{"term":"routes","domain":"card"},{"term":"labels","domain":"marker","range":"card"}],
    "edges":[
      {"term":"routes","from":"card","to":"tray","span":{"source":"toy-ledger","revision":"r1","locator":"L1","excerpt":"Card is routed to tray."}},
      {"term":"labels","from":"marker","to":"card","span":{"source":"toy-ledger","revision":"r1","locator":"L2","excerpt":"Marker labels card."}}
    ],
    "queries":[{"id":"route-placement","term":"routes","from":"card","to":"tray","hierarchy":["card"]},
      {"id":"marker-placement","term":"labels","from":"marker","to":"card"}]
  },
  "directionCase": {
    "revision":"r3","subclasses":[],
    "relation":{"term":"routes","domain":"tray","range":"card"},
    "edge":{"term":"routes","from":"tray","to":"card","span":{"source":"toy-ledger","revision":"r3","locator":"L1","excerpt":"Tray routes card."}}
  },
  "patterns": [
    {"id":"bench-buffer","label":"Sorting buffer","span":{"source":"bench-notes","revision":"r1","locator":"L7","excerpt":"A holding slot with one operator."},"conditions":{"operator-count":1,"holding-slot":"reserved"}},
    {"id":"desk-buffer","label":"Sort buffer","span":{"source":"desk-notes","revision":"r2","locator":"L7","excerpt":"A holding slot shared by two operators."},"conditions":{"operator-count":2,"holding-slot":"shared"}}
  ],
  "transfer": {"source":"desk-notes","revision":"r2","locator":"L7","proposedConditions":{"operator-count":2}}
}
```
