# Study governance metadata review

Run the bundled fixture from the checkout root:

```sh
node skills/research-ethics-and-data-governance/scripts/check-study-governance-metadata.mjs
```

The checker reads only this frozen fictional fixture. It emits one review receipt (`1` for open review findings; `2` without a receipt if the input or command is invalid). A fixture digest pins the JSON text after newline normalization; it does not authenticate the referenced records. Use the receipt to route work, not to establish compliance, approval, access, or release. No live sources, raw records, images, media, or transfer actions are used.

- **AI use:** Preserve the supplied provision reference, date and obligation note by scenario. Keep the research-only prototype separate from deployment, even when they share a model. Operator evidence belongs to its scenario, not to the model in general. Refer open actor, user scope or classification questions to counsel; the fictional provision is not a legal source for real decisions.
- **Observation provenance:** Record frozen export and filters; preserve quality and license metadata even for excluded records. Do not reconstruct or emit coordinates for obscured records. A restricted photo is omitted, not downloaded. Reporting coverage is not a determination of species absence.
- **Animal welfare:** Record an administrative alternatives rationale and welfare reviewer, with replacement, reduction and refinement notes for discussion. Missing items remain open. No procedures or approvals are included.
- **Dataset controls and residual risk:** Trace high-severity missing control evidence through exact dataset revision and each project's proposed run. A control cited in one project is not inherited by another. Link each risk to its rule, test evidence, owner and retest trigger; an approved recipient list does not override a failed review. For a separate revocation replay, use the [held dataset use authorization](held-dataset-use-authorization.md) checker with the `revoked` snapshot.
- **Medical image release:** This packet does not inspect native image files, labels, private tags or geometry. Keep image release open for actual inspection by the responsible steward; metadata alone is not evidence of image findings.

```json
{
  "fixtureId": "toy-governance-v1",
  "ai": {
    "provisions": [{"id":"training-policy-7","source":"fictional training policy §7 rev. 2","date":"2026-04-10","obligation":"Document who operates the proposed classroom service and who would use it."}],
    "scenarios": [
      {"id":"prototype","mode":"research-only","model":"toy-indexer","classification":"unresolved","operator":"workshop-team","actorRole":null,"users":"exercise authors","evidence":["prototype-notes-v1"],"provisionIds":["training-policy-7"]},
      {"id":"district-plan","mode":"deployment","model":"toy-indexer","classification":"unresolved","operator":"district-office","actorRole":null,"users":null,"evidence":["district-plan-v2"],"provisionIds":["training-policy-7"]},
      {"id":"library-plan","mode":"deployment","model":"toy-indexer","classification":"unresolved","operator":"library-office","actorRole":"proposed operator","users":"workshop facilitators","evidence":["library-plan-v1"],"provisionIds":["training-policy-7"]},
      {"id":"unassigned-plan","mode":"deployment","model":"toy-indexer","classification":"unresolved","operator":null,"actorRole":null,"users":"museum educators","evidence":["unassigned-plan-v1"],"provisionIds":["training-policy-7"]}
    ]
  },
  "observations": {
    "export":"toy-observation-export-v2",
    "filters":{"region":"practice-grid","start":"2026-04-01","end":"2026-04-30","quality":"research-grade"},
    "reportingEffort":"Incomplete voluntary reporting; no uniform survey effort recorded.",
    "records":[
      {"id":"card-a","quality":"research-grade","license":"toy-open-record","location":{"visibility":"obscured","region":"practice-grid","coordinates":[11,22]},"photo":{"ref":"restricted-photo-a","license":"toy-no-redistribution","redistributable":false}},
      {"id":"card-b","quality":"casual","license":"toy-open-record","location":{"visibility":"open","region":"practice-grid","coordinates":[33,44]},"photo":null}
    ]
  },
  "welfare":{"proposal":"classroom-welfare-drafting-exercise-v1","alternativesRationale":null,"welfareReviewer":null,"replacement":"Discuss use of archival teaching material.","reduction":null,"refinement":null},
  "datasets": {
    "sources":[{"id":"toy-lesson-index","revision":"v2","owner":"curriculum-steward"}],
    "controls":[
      {"id":"index-scope-a","datasetId":"toy-lesson-index","revision":"v2","project":"exercise-a","severity":"high","status":"missing","rule":"training-register-v1#scope","evidence":null},
      {"id":"index-scope-b","datasetId":"toy-lesson-index","revision":"v2","project":"exercise-b","severity":"high","status":"recorded","rule":"training-register-v1#scope","evidence":"toy-scope-note-v1"}
    ],
    "runs":[
      {"id":"exercise-a-plan","project":"exercise-a","inputs":[{"id":"toy-lesson-index","revision":"v2"}]},
      {"id":"exercise-b-plan","project":"exercise-b","inputs":[{"id":"toy-lesson-index","revision":"v2"}]}
    ]
  },
  "risks":[
    {"id":"recipient-scope","owner":"access-steward","rule":"training-access-rule-v1#independent-review","control":"recipient-list-check","recipientListDisposition":"approved-in-fixture","test":{"evidence":"toy-access-review-v2","result":"failed"},"retestTrigger":"New independent review of the exact list revision"},
    {"id":"measurement-drift","owner":"exercise-coordinator","rule":"training-measurement-plan-v2#drift","control":"pilot-drift-check","test":{"evidence":"toy-pilot-notes-v1","result":"inconclusive"},"retestTrigger":"Repeat pilot when the rubric revision is frozen"}
  ]
}
```
