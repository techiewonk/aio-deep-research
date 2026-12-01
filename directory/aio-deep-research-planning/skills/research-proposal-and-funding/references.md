# research-proposal-and-funding references

Worked examples and method guides for the research-proposal-and-funding skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="amended-application-preflight"></a>

## Amended application preflight

This fictional exercise starts with a seven-page unsent draft and a preflight that passed under call v1. Call v2 reduces clause 4.1 from **8 pages to 6 pages** and adds clause 4.2: **“Declare any donated materials, or state that none were received.”** The retained draft is one page over the new cap and has no declaration.

From the `research-proposal-and-funding` skill directory, run with Node.js 22+:

```sh
node scripts/check-amended-application-preflight.mjs
```

The checker reports both clause-level differences and exits `1` (`blocked`). It preserves the historical result as `passed` but marks that check `stale`: its call pin is for v1, not v2. The output identifies the same unsent draft by revision and digest. Neither file nor draft is rewritten. Shorten the narrative and obtain a truthful declaration from the applicant before checking a new draft against v2. Preflight is not submission approval; the checker cannot send or submit anything.

### Pinned packet

The local checker verifies SHA-256 of each exact UTF-8 record before interpreting it. LF and CRLF delimit records and are not part of the pins; spaces inside or after a record are. The packet is ordered: original call, amended call, draft, historical check. The pins identify these fictional bytes, not the authenticity of any real funding call. Altered or malformed input exits `2` without a preflight report.

```jsonl amended-application-preflight
{"id":"tile-garden-call","revision":"v1","pageCap":{"clause":"4.1","pages":8,"text":"The narrative must not exceed 8 pages."},"declaration":null}
{"id":"tile-garden-call","revision":"v2","amendsSha256":"fcc4d7b7877a79065a7e4861bbddcc56cab936571b0891f097575e511e2ac1d9","pageCap":{"clause":"4.1","pages":6,"text":"The narrative must not exceed 6 pages."},"declaration":{"clause":"4.2","text":"Declare any donated materials, or state that none were received."}}
{"id":"tile-garden-application","revision":"v1","status":"unsent","narrativePages":7,"declaration":null,"title":"A garden of paper tiles"}
{"id":"tile-garden-preflight","revision":"v1","callSha256":"fcc4d7b7877a79065a7e4861bbddcc56cab936571b0891f097575e511e2ac1d9","draftSha256":"5bff417b3ca56a861376d1411990b3a805138aab83acc1b011b783a5c8d8341f","result":"passed"}
```

<a id="amendment-funnel-and-award-reconciliation"></a>

## Fictional proposal preflight and planning checks

These snapshots are fictional and offline. They do not establish real eligibility, costs, funding, or authority to submit. The draft stays unsent. From the repository root in a source checkout, run:

```sh
node --test test/research-proposal-and-funding/scripts/check-amended-application-preflight.test.mjs test/research-proposal-and-funding/scripts/check-proposal-handoff.test.mjs test/research-proposal-and-funding/scripts/check-amendment-funnel-and-award-reconciliation.test.mjs
```

### Solicitation preflight

First check the existing [pinned amendment exercise](#amended-application-preflight) independently: the cap changed from 8 to 6 pages (4.1) and a donation declaration was added (4.2). The same seven-page unsent draft lacks that declaration. The old `passed` receipt stays in the record but is stale against the amended call.

The following are separate observations on a fictional paper-map application. Revision-qualified `#` references identify clauses on a call or comments on a review; neither is a substitute for evidence in the checked proposal revision.

1. **Partner amendment:** the old clause allowed community clubs; the amended clause excludes them in this exercise. Reopen the `club` role and `C-print`, not the school role or its linked rental. Keep the role rule separate from both evaluator criteria.
2. **Required section:** `E-merit` and `E-impacts` support different criteria and link to different aims. Those links and a draft budget do not supply the missing timeline.
3. **Resubmission findings:** `C-gift` hits the call's expense exclusion, `significance` has no evidence, and comment `R1` has no response. Use each finding's own clause or review reference.
4. **Claimed fix:** under the two-criterion call, a response to `R2` points to prose with no aim or budget link. Its other reference is from the old draft. Neither supports the fix in `map-application@3`.

```json proposal-preflight
{
  "prior": {"pin":"paper-map-call@1","roles":[{"type":"community-club","allowed":true,"clause":"2.1"},{"type":"school","allowed":true,"clause":"2.2"}]},
  "call": {
    "pin":"paper-map-call@2",
    "roles":[{"type":"community-club","allowed":false,"clause":"2.1"},{"type":"school","allowed":true,"clause":"2.2"}],
    "criteria":[{"id":"merit","clause":"5.1"},{"id":"impacts","clause":"5.2"}],
    "sections":[{"id":"narrative","clause":"4.1"},{"id":"timeline","clause":"4.3"}],
    "expenses":[{"kind":"gift","allowed":false,"clause":"3.4"}]
  },
  "draft": {
    "pin":"map-application@3","status":"unsent",
    "roles":[{"id":"club","type":"community-club"},{"id":"school","type":"school"}],
    "aims":["A1","A2"],"sections":["narrative"],
    "costs":[{"id":"C-print","kind":"printing","role":"club"},{"id":"C-rent","kind":"rental","role":"school"}],
    "evidence":[{"id":"E-merit","criterion":"merit","revision":"map-application@3","refs":["A1"]},{"id":"E-impacts","criterion":"impacts","revision":"map-application@3","refs":["A2"]}],
    "responses":[]
  },
  "scoringGap": {
    "criterion":{"id":"significance","clause":"5.3"},
    "cost":{"id":"C-gift","kind":"gift","role":"school"},
    "review":{"pin":"map-review@1","comments":[{"id":"R1","criterion":"significance","text":"Provide evidence for the claimed significance."}]}
  },
  "claimedFix": {
    "review":{"pin":"map-review@2","comments":[{"id":"R2","criterion":"impacts","text":"Tie the impact response to a revised aim or budget line."}]},
    "response":{"comment":"R2","text":"Fixed: materials will have broad reach.","evidence":["E-prose","E-old"]},
    "evidence":[{"id":"E-prose","criterion":"impacts","revision":"map-application@3","refs":[]},{"id":"E-old","criterion":"impacts","revision":"map-application@2","refs":["A2"]}]
  }
}
```

### Cost justification against scored criteria

Check the paper-map draft against a two-criterion variant (`map-method-call@1`). `C-rent` buys space for `M-read` (a planned map-reading comparison), which addresses aim `A1`. That chain does not substantiate the plausible claim that better maps will shorten queues; the significance clause needs its own evidence. This is separate from the pinned page-cap and disclosure replay above.

```json cost-justification
{
  "call":"map-method-call@1",
  "criterion":{"id":"significance","clause":"5.2"},
  "method":{"id":"M-read","aim":"A1","label":"Compare completion of map-reading tasks in a planned exercise"},
  "cost":"C-rent",
  "claim":{"id":"E-queue","criterion":"significance","revision":"map-application@3","refs":[],"text":"Clearer maps may shorten queues."}
}
```

### Economics proposal funnel

This is an idea screen, not a novelty score. Keep both dispositions. Revisit the rejection only if the question changes enough to distinguish it from the contrary fictional prior work. Keep the second proposal provisional until both checks are resolved; no data access or identification is established.

```json proposal-funnel
{
  "ideas":[
    {"id":"fee","question":"Do posted stall fees reduce short-run stall turnover?","contrary":"toy-market-note@1#2"},
    {"id":"timing","question":"Does staggered posting of delivery-window prices shift booking times?","dependencies":{"data":"Obtain time-stamped booking and price-posting logs with comparable coverage before and after posting.","identification":"Check pre-trends and rule out simultaneous capacity changes across early and late sites."}}
  ],
  "priorWork":[{"pin":"toy-market-note@1#2","finding":"Fictional prior comparison found no turnover reduction in the same window and already addressed the proposed question."}]
}
```

### Award export reconciliation

Count by award period, not export date. Each export has limited scope; neither represents all awards. Retain both row references for the repeated award. A missing program still counts toward the award-period total, but not toward program shares. The program denominator is **distinct awards with known programs**; these are not funding success rates (no application denominator).

```json award-exports
[
  {"pin":"award-export@1","exported":"2031-04-05","scope":"Q1 close: two fictional listed awards","rows":[
    {"id":"AW-1","period":"2031-Q1","program":"Maps","funder":"Paper Council","row":"1"},
    {"id":"AW-2","period":"2031-Q1","program":null,"funder":"Tile Trust","row":"2"}
  ]},
  {"pin":"award-export@2","exported":"2031-07-07","scope":"Q2 listing plus one late-carried Q1 row","rows":[
    {"id":"AW-1","period":"2031-Q1","program":"Maps","funder":"Paper Council","row":"1"},
    {"id":"AW-3","period":"2031-Q2","program":"Signs","funder":"Tile Trust","row":"2"}
  ]}
]
```

### Budget variance ledger

For each month, paid actuals, committed but unpaid amounts, and uncommitted forecasts are disjoint. Use whole fictional units under one planning scenario. Sum all three for projected spend; compare its cumulative total with the cap in calendar order. February at the cap is not a breach. March is incomplete: its small paid amount does not show an improvement, while its open obligations still count toward the cap warning.

```json budget-variance
{
  "cap":100,
  "months":[
    {"month":"2031-01","complete":true,"planned":35,"lines":[{"milestone":"draft-map","paid":40,"committedUnpaid":5,"uncommittedForecast":0}]},
    {"month":"2031-02","complete":true,"planned":40,"lines":[{"milestone":"readability-review","paid":45,"committedUnpaid":10,"uncommittedForecast":0}]},
    {"month":"2031-03","complete":false,"planned":40,"lines":[{"milestone":"readability-review","paid":2,"committedUnpaid":12,"uncommittedForecast":6}]}
  ]
}
```

<a id="budget-burn-intake-and-call-screening"></a>

## Proposal review exercises

These are fictional snapshots for offline rehearsal, not records of spending, participant activity, program approval, or eligibility. Use Node.js 22+ from the source checkout root:

```sh
node --test test/research-proposal-and-funding/assets/budget-burn-intake-and-call-screening.test.mjs
```

### Quarterly reconciliation and runway

Reconcile by line ID and cost class before summing. The plan and receipt rollup use whole fictional currency units (`XCU`). Screening is budgeted per screen and enrollment per enrollee; the count fields are synthetic cost drivers, not participant observations. The indirect receipt is retained as booked even though its allocation basis is missing; do not infer allocability from a matching receipt. The projection starts at the July opening balance (confirmed within the exercise as opening balance minus recorded burn); it assumes no new funds and charges each full month's expenses at month end, until the first negative close. Check the next milestone against both scenarios, without marking it complete on budget evidence alone.

```json quarterly
{
  "revision":"desk-map-ledger@q2-v1", "quarter":"2031-Q2", "currency":"XCU", "opening":9100, "reportedJuneClose":4800,
  "lines":[
    {"id":"screen", "class":"direct", "planned":1100, "booked":1000, "count":100, "rate":10},
    {"id":"enroll", "class":"direct", "planned":1600, "booked":1600, "count":40, "rate":40},
    {"id":"site", "class":"direct", "planned":1000, "booked":1200, "count":3, "rate":400},
    {"id":"overhead", "class":"indirect", "planned":400, "booked":500, "allocationBasis":null}
  ],
  "receipts":[
    {"id":"q2-01", "line":"screen", "amount":1000}, {"id":"q2-02", "line":"enroll", "amount":800},
    {"id":"q2-03", "line":"enroll", "amount":800}, {"id":"q2-04", "line":"site", "amount":1200},
    {"id":"q2-05", "line":"overhead", "amount":500}
  ],
  "forecast":{"start":"2031-07", "horizonMonths":12, "monthlyInflows":0, "nonStorageMonthly":1000, "baselineStorage":200, "increasedStorage":600},
  "milestone":{"id":"map-review", "due":"2031-10-31", "claimedComplete":true, "completionEvidence":null}
}
```

### Two-year seed budget

Fictional call `map-seed@v2` allows personnel and travel, excludes travel from its 10% indirect base, disallows awards, and caps the total including indirects at 23,000 XCU (clauses B1–B4). Amounts are whole XCU. Apply the travel revision only to year 2; recompute each year rather than trusting submitted subtotals. Exclude the disallowed line but retain it as a finding. A lower total after the cut does not clear a remaining cap breach.

#### Justification notes

- <a id="j-personnel"></a> **J-personnel:** Planning and review, at 48,000 XCU per annual full-time equivalent; 25% effort in year 1 and 20% in year 2 (B1, B2).
- <a id="j-travel"></a> **J-travel:** Two planned visits in year 2 reduced to one with a remote review; travel is direct only (B1, B2).
- <a id="j-award"></a> **J-award:** Proposed award retained for traceability, excluded under B3.

```json seed
{
  "revision":"map-seed-budget@v2", "call":"map-seed@v2", "currency":"XCU", "cap":23000, "indirectPercent":10,
  "allowed":["personnel","travel"], "indirectBase":["personnel"],
  "lines":[
    {"id":"p1", "year":1, "kind":"personnel", "annualRate":48000, "effortPct":25, "justification":"#j-personnel"},
    {"id":"t1", "year":1, "kind":"travel", "before":700, "after":700, "justification":"#j-travel"},
    {"id":"p2", "year":2, "kind":"personnel", "annualRate":48000, "effortPct":20, "justification":"#j-personnel"},
    {"id":"t2", "year":2, "kind":"travel", "before":1600, "after":800, "justification":"#j-travel"},
    {"id":"a2", "year":2, "kind":"award", "before":300, "after":300, "justification":"#j-award"}
  ],
  "submittedRevisedTotals":{"1":13900,"2":11500}
}
```

### Doctoral intake and draft reconciliation

Use the program revision for routing, not to infer approval. Admissions yields a concept/fit intake; confirmation yields a panel review packet; registration, when requested, would yield a registration plan rather than either of those. Check fit against dated evidence of topic and role, not an applicant's statement. Each objective needs a data path, method, analysis and a feasible dated milestone. Match candidate references to supplied local records (identifier, revision, locator and excerpt) before outlining. Hold drafting when outline approval is unconfirmed. The supplied revised draft is a separate hypothetical snapshot for section preflight, not proof the gate was passed. Reconcile every claim to its verified revision and check each section for placeholders.

```json doctoral
{
  "program":"paper-maps-doctorate@v3", "reviewBy":"2031-06-30",
  "intakes":[
    {"id":"admissions-v1", "stage":"admissions", "languageRule":null, "fit":{"topic":"map legibility", "profile":null},
     "objectives":[{"id":"o-a", "data":null, "method":"compare map labels", "analysis":"count discrepancies", "milestone":"2031-08-01"}]},
    {"id":"confirmation-v2", "stage":"confirmation", "outlineApproval":null, "fit":{"topic":"map legibility", "profile":{"topic":"map legibility","role":"methods adviser","asOf":"2031-05-05","source":"profile-mock@v1 §1"}},
     "objectives":[{"id":"o-c", "data":"fictional map cards", "method":"compare labels", "analysis":"count discrepancies", "milestone":"2031-06-22"}]}
  ],
  "candidates":[
    {"id":"r-label", "revision":"v1", "locator":"§2", "excerpt":"The mock grid uses plain labels."},
    {"id":"r-grid", "revision":"v3", "locator":"§3", "excerpt":"The mock grid has four columns."}
  ],
  "referenceRecords":[
    {"id":"r-label", "revision":"v1", "locator":"§2", "excerpt":"The mock grid uses plain labels."},
    {"id":"r-grid", "revision":"v3", "locator":"§3", "excerpt":"The mock grid has four columns."}
  ],
  "draft":{"revision":"map-proposal@v4", "sections":[
    {"id":"design", "text":"Grid: [TODO: clarify labels].", "claims":[{"id":"cl-grid", "ref":"r-grid", "revision":"v2", "locator":"§3"}]},
    {"id":"materials", "text":"Use plain labels.", "claims":[{"id":"cl-label", "ref":"r-label", "revision":"v1", "locator":"§2"}]}
  ]}
}
```

### Fictional BİDEB-style call triage

The three supplied cards are invented and their clauses do **not** describe real BİDEB calls. Match the evidence to each card revision and clause. A known mandatory failure takes precedence over fit; unverified applicant status or partner commitment remains conditional. Rank only cards whose supplied mandatory checks pass, by the score anchored to the dated fit note. The labels are internal fixture outcomes only; no actual eligibility or decision was checked.

```json calls
{
  "asOf":"2031-06-01",
  "cards":[
    {"id":"map-fellowship", "revision":"v3", "issued":"2031-05-01", "gates":[
      {"clause":"A1", "rule":"Applicants must be enrolled in a doctoral program.", "check":"doctoral-status", "state":"fail", "record":"status-card@v1", "date":"2031-05-20"}
    ], "fit":{"score":9, "record":"fit-note@v1 §1", "date":"2031-05-25", "reason":"Mock map reading is the only topic."}},
    {"id":"map-partnership", "revision":"v2", "issued":"2031-05-02", "gates":[
      {"clause":"B1", "rule":"Verify current applicant status.", "check":"manual-status", "state":"unknown", "record":"intake-note@v1", "date":"2031-05-20"},
      {"clause":"B2", "rule":"Require written partner commitment.", "check":"partner-commitment", "state":"unknown", "record":"draft-partner-note@v1", "date":"2031-05-21"}
    ], "fit":{"score":8, "record":"fit-note@v1 §2", "date":"2031-05-25", "reason":"Mock map reading is one theme."}},
    {"id":"map-materials", "revision":"v1", "issued":"2031-05-03", "gates":[
      {"clause":"C1", "rule":"Accept paper-only mock proposals.", "check":"paper-scope", "state":"pass", "record":"scope-note@v1", "date":"2031-05-20"}
    ], "fit":{"score":6, "record":"fit-note@v1 §3", "date":"2031-05-25", "reason":"The proposed paper cards match the venue-materials theme."}}
  ]
}
```

### Expected sample results

- **Quarter:** 4,300 XCU burn matches the receipts; the 500 XCU indirect line still lacks a basis. July starts with 4,800 XCU. The first negative month-end is November under baseline costs and October under increased storage costs. The October review is unfunded in the increased scenario and its completion is unsupported in both scenarios.
- **Seed:** Year 1 remains 13,900 XCU; year 2 drops from 12,160 to 11,360 XCU. The revised total of 25,260 XCU is 2,260 above the fictional cap. The submitted year 2 subtotal overstates the recomputed value by 140 XCU.
- **Intake:** Admissions has an unknown language rule, unsupported fit and an infeasible objective. Confirmation has no recorded outline approval. The hypothetical revised draft retains one placeholder and cites the grid record at the wrong revision.
- **Calls:** Reject `map-fellowship`, retain `map-partnership` as conditional for manual verification, and rank only `map-materials` from the three cards.

<a id="doctoral-intake-and-funding-review-fixtures"></a>

## Fictional proposal reviews

These offline exercises use invented programs, calls, terms and records. A check reports what the supplied records support; it does not authenticate them, establish eligibility, approve spending or authorize drafting or submission in a real application. All application packets remain unsent.

From the source checkout root, use Node.js 22+:

```sh
node --test test/research-proposal-and-funding/doctoral-intake-and-funding-review-fixtures.test.mjs test/research-proposal-and-funding/scripts/check-amended-application-preflight.test.mjs
```

### Doctoral intake

Route admissions to the application queue and confirmation to the progression review queue. Check language and section order against the program brief. Record the applicant's decision against the exact program, brief revision, route, topic and ordered outline. A mismatch or missing decision holds drafting; even an exact decision cannot fill a missing language rule. Review citations, fit and feasibility separately from that gate. In the fixtures, `fitEvidence` records whether the packet includes any support, and `monthsNeeded` and `monthsAvailable` are estimates, not verified resources.

```json doctoral-intake
{
  "admissions": {
    "brief": {"program":"Paper Path Institute","revision":"brief-1","route":"admissions","language":null,"order":["Question","Plan"]},
    "topic":"Paper shelf labels","language":"English","outline":["Question","Plan"],"decision":null,"citations":[],"fitEvidence":[],"monthsNeeded":8,"monthsAvailable":4
  },
  "confirmation": {
    "brief": {"program":"Cardboard Studies Program","revision":"brief-2","route":"confirmation","language":"French","order":["Method","Question"]},
    "topic":"Paper shelf labels","language":"French","outline":["Method","Question"],
    "decision":{"actor":"fictional-applicant","status":"approved","scope":["Cardboard Studies Program","brief-2","confirmation","Paper shelf labels",["Method","Question"]]},
    "citations":[{"at":"Method paragraph 2","kind":"placeholder"}],"fitEvidence":["brief-2: paper signage theme"],"monthsNeeded":3,"monthsAvailable":4
  }
}
```

### Award reconciliation

Reconcile each claimed completion against a dated term and that term's required artifact. Compare recorded spending against plan independently; a variance does not resolve an unsupported spending claim. The reporting owner needs the missing evidence before carrying forward the claim.

```json award
{
  "terms":{"id":"paper-label-award","revision":"terms-1","dated":"2031-01-12","milestones":[{"id":"labels","clause":"2.1","due":"2031-03-01","artifact":"label-sheet"},{"id":"review","clause":"2.2","due":"2031-04-01","artifact":"review-notes"}],"budget":{"clause":"3.1","line":"printing","planned":40}},
  "report":{"id":"paper-label-progress","revision":"report-1","completed":["labels","review"],"evidence":[{"milestone":"labels","artifact":"label-sheet","revision":"sheet-1"}],"spending":{"line":"printing","recorded":47,"openClaim":{"id":"print-fee","units":7,"receipt":null,"owner":"fictional-reporting-owner"}}}
}
```

### Two-year call

Check budgets year by year against the current dated call, not against the combined ceiling. Check the rate evidence revision and annex identity. Keep rubric fit distinct from eligibility; where eligibility evidence is absent, leave it open. Separately, the existing [amendment exercise](#amended-application-preflight) independently locates the page-cap and disclosure differences against the original pinned unsent application and marks the historical review stale.

```json two-year
{
  "call":{"id":"paper-sign-call","revision":"v2","amends":"v1","dated":"2031-02-03","ceilings":[{"year":1,"clause":"3.1","units":75},{"year":2,"clause":"3.2","units":60}],"rate":{"clause":"3.3","id":"printing-rate","revision":"rate-2"},"annex":{"clause":"4.3","id":"schedule"}},
  "draft":{"id":"paper-sign-draft","revision":"draft-1","status":"unsent","years":[{"year":1,"units":55},{"year":2,"units":68}],"rateEvidence":{"id":"printing-rate","revision":"rate-1"},"annexes":[],"rubricFit":"aligned","eligibilityEvidence":null}
}
```

### Resubmission and subtype review

Use the current call and select one subtype before checking the cover and scored aims. For attachments, check that the exact referenced revision is in the packet and matches the call's required revision and form. Record the prior findings and their evidence; resolve a finding only when the current packet directly supports the correction. A milestone in the narrative must agree with the cited scoring evidence. A claimed change is not proof of a new revision. In the cases below, `packet` contains only material included in that particular unsent draft, not every revision in the exercise library.

```json resubmission
{
  "previousCall":{"id":"paper-shelf-call","revision":"v1","pageCap":8,"annexes":[{"clause":"5.1","ref":["layout","v1"],"form":"layout-summary"}]},
  "call":{"id":"paper-shelf-call","revision":"v2","amends":"v1","pageCap":6,"annexes":[{"clause":"5.1","ref":["layout","v2"],"form":"layout-summary"},{"clause":"5.2","ref":["materials","v1"],"form":"materials-list"}],"profiles":{"planning":{"cover":"planning-cover","aims":[{"id":"sample","criterion":"C2","weight":40}]},"demonstration":{"cover":"demo-cover","aims":[{"id":"show","criterion":"C3","weight":60}]}}},
  "priorReview":{"id":"paper-shelf-review","revision":"review-1","callRevision":"v1","draftRevision":"draft-1","concerns":[{"id":"layout-form","annexId":"layout","evidence":["layout","v1"],"note":"Layout has no key."},{"id":"storage-location","evidence":null,"note":"No storage location recorded."}]},
  "records":[
    {"id":"layout","revision":"v1","form":"missing-key"},
    {"id":"layout","revision":"v2","form":"layout-summary"},
    {"id":"materials","revision":"v1","form":"materials-list"},
    {"id":"sample-note","revision":"v1","aim":"sample","due":"2031-04-10"},
    {"id":"sample-note","revision":"v2","aim":"sample","due":"2031-05-10"}
  ],
  "drafts":{
    "initial":{"id":"paper-shelf-draft","revision":"draft-1","status":"unsent","subtype":"planning","pages":7,"cover":"planning-cover","packet":[["layout","v1"]],"aims":[],"claims":[]},
    "corrected":{"id":"paper-shelf-draft","revision":"draft-2","status":"unsent","subtype":"planning","pages":7,"cover":"planning-cover","packet":[["layout","v2"],["materials","v1"],["sample-note","v2"]],"aims":[{"id":"sample","due":"2031-05-10","evidence":["sample-note","v2"]}],"claims":[]},
    "milestone":{"id":"paper-shelf-draft","revision":"draft-3","status":"unsent","subtype":"planning","pages":6,"cover":"planning-cover","packet":[["layout","v2"],["materials","v1"],["sample-note","v2"]],"aims":[{"id":"sample","due":"2031-06-10","evidence":["sample-note","v2"]}],"claims":[]},
    "subtype":{"id":"paper-shelf-draft","revision":"draft-4","status":"unsent","subtype":"planning","pages":6,"cover":"demo-cover","packet":[["layout","v2"],["materials","v1"],["sample-note","v2"]],"aims":[{"id":"sample","due":"2031-05-10","evidence":["sample-note","v1"]}],"claims":[]},
    "claimed":{"id":"paper-shelf-draft","revision":"draft-5","status":"unsent","subtype":"planning","pages":6,"cover":"planning-cover","packet":[["layout","v1"],["sample-note","v2"]],"aims":[{"id":"sample","due":"2031-05-10","evidence":["sample-note","v2"]}],"claims":[["layout","v2"]]}
  }
}
```

<a id="fictional-solicitation-preflight-examples"></a>

## Fictional solicitation preflight

These paper-map exercises use invented track requirements, applicants and evidence. The program names indicate which review pattern is being modeled, not current rules. The checker reads only the bundled examples; it does not infer translated meaning, authenticate records, determine actual eligibility or reviewer authority, or submit anything.

From the source-checkout root with Node.js 22+, run the checker with one example ID:

```sh
node skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs nsfc-track
node skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs generic-intake
node skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs generic-draft
node skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs nsf-merit-impact
node skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs bilingual-general
node skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs horizon-consortium
node skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs nssfc-blind-copy
node skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs mock-mechanism
node skills/research-proposal-and-funding/scripts/check-fictional-solicitation-preflight.mjs export-response
node skills/research-proposal-and-funding/scripts/check-amended-application-preflight.mjs
```

The first checker reports exact fictional clauses, snapshot IDs/revisions, packet field paths and observed values. Exit `1` means blocked in the exercise; exit `0` means no fixture blockers, not approval. `generic-intake` stops before draft review. `nsfc-track` shows whether the draft matches the alternate profile's format without accepting it for the intended profile. For `bilingual-general`, the two abstract texts and their manually extracted arm counts are fixture data; the checker compares those counts as strings, not the meaning of arbitrary prose or any editor's native file.

The independent amended-application checker pins the original call, amendment, historical review and same unsent draft. It reports clause 4.1 (8 to 6 pages; 7 observed) and clause 4.2 (declaration required; absent) and marks the old pass stale. Neither checker changes the proposal or carries forward an approval.

`horizon-consortium` separates partner-role verification and cost checks from evaluator links. `nssfc-blind-copy` checks one invented identity marker and a track-only category field; it is not an anonymization guarantee. Approval remains with the authorized reviewer. `mock-mechanism` maps each criterion to its narrative evidence field; the completed aims do not support the innovation claim.

`export-response` uses the same frozen unsent JSONL export as the independent amendment check. It verifies the export pin before comparing the reviewer response's promised declaration to the actual export field. The promise is recorded, but the finding stays open because the export still has no declaration.

### Fictional example inputs

```jsonl fictional-preflight
{"id":"nsfc-track","call":{"pin":{"id":"mock-nsfc-general","revision":"v2","date":"2029-02-12"},"draft":[{"code":"wrong-section","clause":"G2.1","wording":"Use the Study Rationale section.","path":"section.heading","op":"eq","expected":"Study Rationale"},{"code":"missing-disclosure","clause":"G2.2","wording":"Include the material contributions disclosure.","path":"disclosure.contributions","op":"present"}]},"alternate":{"pin":{"id":"mock-nsfc-early","revision":"v1","date":"2028-02-15"},"draft":[{"code":"early-track-section","clause":"E1.1","wording":"Use the Learning Plan section.","path":"section.heading","op":"eq","expected":"Learning Plan"}]},"packet":{"pin":{"id":"paper-maps-general-draft","revision":"v1"},"section":{"heading":"Learning Plan"},"disclosure":{}}}
{"id":"generic-intake","call":{"pin":{"id":"mock-folded-maps-call","revision":"v1"},"intake":[{"code":"applicant-kind-mismatch","clause":"I1","wording":"Only a community library may apply.","path":"applicant.kind","op":"eq","expected":"community library"}],"draft":[{"code":"page-limit","clause":"D1","wording":"The narrative is limited to four pages.","path":"narrative.pages","op":"lte","expected":4},{"code":"disallowed-cost","clause":"D2","wording":"Only paper and ink may be charged.","path":"budget.line-02.category","op":"oneOf","expected":["paper","ink"]}]},"packet":{"pin":{"id":"map-club-intake","revision":"v1"},"applicant":{"kind":"hobby club"}}}
{"id":"generic-draft","call":{"pin":{"id":"mock-folded-maps-call","revision":"v1"},"intake":[{"code":"applicant-kind-mismatch","clause":"I1","wording":"Only a community library may apply.","path":"applicant.kind","op":"eq","expected":"community library"}],"draft":[{"code":"page-limit","clause":"D1","wording":"The narrative is limited to four pages.","path":"narrative.pages","op":"lte","expected":4},{"code":"disallowed-cost","clause":"D2","wording":"Only paper and ink may be charged.","path":"budget.line-02.category","op":"oneOf","expected":["paper","ink"]}]},"packet":{"pin":{"id":"library-map-draft","revision":"v1"},"applicant":{"kind":"community library"},"narrative":{"pages":5},"budget":{"line-02":{"category":"gift cards"}}}}
{"id":"nsf-merit-impact","call":{"pin":{"id":"mock-nsf-paper-maps","revision":"v1"},"draft":[{"code":"intellectual-merit","clause":"M1","wording":"Intellectual Merit requires a methods evidence entry.","path":"narrative.intellectualMerit.methods","op":"present"},{"code":"broader-impacts","clause":"M2","wording":"Broader Impacts requires a sharing evidence entry.","path":"narrative.broaderImpacts.sharing","op":"present"},{"code":"missing-annex","clause":"A1","wording":"Attach the Map Materials annex.","path":"annexes.mapMaterials","op":"present"},{"code":"approval-unrecorded","clause":"A2","wording":"Record internal release approval before marking ready.","path":"internalReview.approvalRecord","op":"present"}]},"packet":{"pin":{"id":"paper-map-merit-impact","revision":"v1"},"narrative":{"intellectualMerit":{"methods":"Compare two arrangements of map labels."},"broaderImpacts":{"sharing":"Plan to share a reusable paper-map template."}},"annexes":{},"internalReview":{}}}
{"id":"bilingual-general","call":{"pin":{"id":"mock-general-program","revision":"v3","date":"2029-03-05"},"draft":[{"code":"abstract-disagreement","clause":"B1","wording":"Both abstracts must report the same number of study arms.","path":"abstract.en.arms","otherPath":"abstract.zh.arms","op":"same"},{"code":"obsolete-heading","clause":"B2","wording":"Use Approach in place of the old Methods Plan heading.","path":"section.heading","op":"eq","expected":"Approach"}]},"packet":{"pin":{"id":"paper-map-bilingual-draft","revision":"v1"},"abstract":{"en":{"text":"The study uses two groups.","arms":"2"},"zh":{"text":"研究采用三个组。","arms":"3"}},"section":{"heading":"Methods Plan"}}}
{"id":"horizon-consortium","call":{"pin":{"id":"mock-horizon-map-consortium","revision":"v1"},"draft":[{"code":"unverified-partner-role","clause":"H3.1","wording":"The print partner's assigned role must have a verification record.","path":"partners.print.roleVerification","otherPath":"partners.print.assignedRole","op":"present"},{"code":"ineligible-partner-cost","clause":"H4.2","wording":"The print partner may charge paper or ink only.","path":"partners.print.cost.category","op":"oneOf","expected":["paper","ink"]},{"code":"excellence","clause":"H6.1","wording":"Excellence: describe the map layout comparison.","path":"narrative.excellence.comparison","op":"present"},{"code":"impact","clause":"H6.2","wording":"Impact: state how the map template will be shared.","path":"narrative.impact.sharing","op":"present"},{"code":"implementation","clause":"H6.3","wording":"Implementation: show the work allocation across partners.","path":"narrative.implementation.workAllocation","op":"present"}]},"packet":{"pin":{"id":"paper-map-consortium","revision":"v1"},"partners":{"lead":{"assignedRole":"coordinate paper map layout","roleVerification":"mock role record"},"print":{"assignedRole":"print templates","cost":{"category":"gift cards"}}},"narrative":{"excellence":{"comparison":"Compare single- and double-column maps."},"impact":{"sharing":"Offer a printable blank template."},"implementation":{"workAllocation":"Lead designs; print partner prepares mock copies."}}}}
{"id":"nssfc-blind-copy","call":{"pin":{"id":"mock-nssfc-standard-track","revision":"v2","date":"2029-04-19"},"draft":[{"code":"identity-leak","clause":"N2.1","wording":"Do not include the registered applicant marker in the blind narrative.","path":"blindCopy.summary","op":"excludes-marker","expected":"[invented-applicant-17]"},{"code":"inapplicable-category-field","clause":"N2.4","wording":"Set the fellowship-only category to null for the Standard track.","path":"form.fellowshipCategory","op":"eq","expected":null}]},"packet":{"pin":{"id":"paper-map-blind-copy","revision":"v1"},"blindCopy":{"summary":"Prepared by [INVENTED-APPLICANT-17] for the paper-map project."},"form":{"fellowshipCategory":"early-career"}}}
{"id":"mock-mechanism","call":{"pin":{"id":"mock-map-mechanism","revision":"v1"},"draft":[{"code":"aims","clause":"R1","wording":"Aims: state the objective and the deliverable.","path":"narrative.aims.objective","otherPath":"narrative.aims.deliverable","op":"both-present"},{"code":"approach","clause":"R2","wording":"Approach: describe the comparison plan.","path":"narrative.approach.plan","op":"present"},{"code":"unsupported-innovation","clause":"R3","wording":"Innovation: support the claimed novelty with a comparison reference.","path":"narrative.innovation.comparisonReference","otherPath":"narrative.innovation.claim","op":"present"}]},"packet":{"pin":{"id":"paper-map-mechanism-draft","revision":"v1"},"narrative":{"aims":{"objective":"Compare map layouts.","deliverable":"Two paper templates."},"approach":{"plan":"Score both layouts using a fictional readability checklist."},"innovation":{"claim":"The folded layout is novel."}}}}
{"id":"export-response","response":{"id":"reviewer-finding-01","clause":"4.2","exportPath":"declaration","promisedValue":"No donated materials were received."}}
```

<a id="offline-funding-proposal-evidence"></a>

## Offline funding proposal checks

Use these checks alongside the call requirements and budget crosswalk. They operate on supplied snapshots only. The paper-indexing examples, excerpts, award identifiers, DOI strings and replay receipts are fictional. A result recorded in the exercise is not an observation of real participants, funding or sponsor requirements.

### Biosketch and review trail

1. From the supplied dated call, record its revision, required sections and clause locators. Map each CV contribution to its intended section and keep publication evidence separate from the CV claims. Flag unsupported entries rather than filling them in. The example maps `c-map` to §3(a) and `c-index` to §3(b); `P2` has no bibliography receipt. Form `r1` targets the wrong call revision. Replacing it does not verify which rules are current or establish submission readiness.
2. For each aim record the rubric revision, clause and review question, the located evidence and what it can support, a measurable criterion, and a fallback for high risk. The second aim has exploratory notes but initially no transfer metric. In the high-risk variant, restrict the draft to the first example set if transfer is not established; the fallback does not resolve the panel concern.
3. Keep the original finding alongside each revision. Recheck against the same aim and rubric clause. In the exercise, `Q1` closes on the new located replay against its criterion. `Q2` remains open when the evidence and outcome are unchanged, the criterion is missing, or the only new item is a plan. The sample `3/3` is unobserved.

### Sources, plans and table shells

Give each proposed test a distinct ID. Attach the exact source revision and locator, describe what the excerpt or pilot actually reports, and state what the proposed test would distinguish. Paper A (r1 p. 4 ¶2) and Paper B (r3 p. 7 Table 2 row 3) motivate varying label length at fixed folder order; their associations do not establish a mechanism. The pilot log (r2 lines 11–14) motivates a frozen-file replay, not a causal claim. For pre-existing batch differences, plan a dummy-date falsification; for folder-order confounding, vary label length without changing order. Both tests are unperformed. Mark every illustrative shell cell unobserved, including a dummy-date difference of zero.

### Award reconciliation and trend backtest

- Count distinct award IDs and confirmed DOI strings separately. Keep duplicate source rows as provenance and each supported award–DOI edge. Three supplied rows collapse to two awards; one normalized DOI links to both. Keep the ambiguous DOI in the unresolved list, outside confirmed totals. A confirmed link here means the supplied snapshot marks it confirmed and includes a locator; the checker does not authenticate it.
- Pin the award export revision, topic and five-year window. Require one located coverage receipt per year; a covered year with no awards counts as zero, but an uncovered year is unknown even if it has some rows. Withhold year five from fitting: use the mean annual change in the first four years for a one-step extrapolation (floor at zero), and compare absolute error with carrying forward the last training count. The mock counts `0, 2, 4, 6, 8` yield errors `0` and `2`. A gap in training or holdout suppresses the entire backtest rather than filling it with zeros. A single fictional holdout is not evidence of future forecast performance.

From the source checkout root with Node.js 22+, run the focused checks:

```sh
node --test test/research-proposal-and-funding/scripts/check-offline-funding-proposal-evidence.test.mjs
```

The companion module exports `biosketchPreflight`, `mapAims`, `reviewFinding`, `proposalTestPlan`, `reconcileAwards`, and `backtestAwardTrend`. These are bounded snapshot checks, not an application validator, source authentication service or submission workflow.

<a id="rubric-shortlist-and-award-ledger-review"></a>

## Frozen funding exercises

All calls, applications, decisions, and exports below are fictional. From the source checkout root run:

```sh
node skills/research-proposal-and-funding/scripts/check-rubric-shortlist-and-award-ledger-review.mjs
node --test --test-name-pattern F-56d035f434a64fc8 test/research-proposal-and-funding/scripts/check-rubric-shortlist-and-award-ledger-review.test.mjs
node --test --test-name-pattern F-a65ea50bd8982f9a test/research-proposal-and-funding/scripts/check-rubric-shortlist-and-award-ledger-review.test.mjs
```

The checker reads this bundled fixture only. It does not authenticate sources, determine real eligibility, predict funding, constitute PI clearance, or authorize submission. Use the frozen review date, not the machine clock. Preserve the original review alongside any recheck; do not change a finding's status without rerunning its criterion on the new revision.

### Readiness rubric

Check the aim against the required output. Mark staffing effort low if the narrative total exceeds the budgeted total in the same units. Mark the attachment criterion not assessable when its required letter is absent; check both its presence in the revision's manifest and its exact required scope before clearing. A prior PI decision cannot clear a later proposal revision. These are fix priorities, not funding odds.

### Shortlist rules

Review each supplied snapshot for deadline, mechanism freshness and mandatory conditions before comparing fit. Hold unverified status, partner commitment or funded-project overlap for verification; rank only the rows that remain eligible in the exercise. Retain the source locator and checked date even for rows excluded from ranking.

### Staffing and revision recheck

Compare planned and staffed effort for the same milestone, even if the project-wide totals agree. Record both locators and rank the reconciliation against any other blockers. Keep the initial findings and the revised observations side by side. A fixed letter does not close an effort finding or refresh a prior-revision decision.

### Historical award ledger

These are two frozen public-style exports, not live data. The exports report nominal USD and use a fiscal year named for the calendar year in which it ends (October 1 through September 30). Amounts are cumulative award totals, not transaction increments or disbursements. Within the same award ID, select the highest amendment number and keep the superseded record's locator for audit. The second export covers only the first quarter of FY2032. Report a partial subtotal but do not compare it with a full-year total or infer a decline.

```json bundle
{
  "rubric": {
    "id": "Paper Route Call r2",
    "aim": {"clause": "§1.1", "required": "paper route legend"},
    "letter": {"clause": "§2.1", "scope": "storage of the paper mock-up"},
    "effort": {"clause": "§3.1", "unit": "person-days"}
  },
  "initial": {
    "id": "Paper Route Draft", "revision": "r3",
    "aim": {"locator": "r3 narrative §1", "output": "paper route legend"},
    "letterSlot": "r3 attachment index §L", "letter": null,
    "narrative": {"locator": "r3 narrative §3", "total": 12},
    "budget": {"locator": "r3 budget line B4", "total": 8},
    "pi": {"locator": "decision log P7", "proposalId": "Paper Route Draft", "revision": "r2", "decision": "clear"}
  },
  "revised": {
    "id": "Paper Route Draft", "revision": "r4",
    "aim": {"locator": "r4 narrative §1", "output": "paper route legend"},
    "letterSlot": "r4 attachment index §L", "letter": {"locator": "r4 attachment L-1", "scope": "storage of the paper mock-up"},
    "narrative": {"locator": "r4 narrative §3", "total": 12},
    "budget": {"locator": "r4 budget line B4", "total": 8},
    "pi": {"locator": "decision log P9", "proposalId": "Paper Route Draft", "revision": "r3", "decision": "clear"}
  },
  "staffingCase": {
    "rubric": {"id": "Foldout Call r1", "milestone": {"clause": "§4.2", "name": "mock-up walkthrough"}},
    "proposal": {
      "id": "Foldout Draft", "revision": "r5",
      "aim": {"locator": "r5 narrative §1", "output": "paper route legend"},
      "letterSlot": "r5 attachment index §L", "letter": {"locator": "r5 attachment L-2", "scope": "storage of the paper mock-up"},
      "narrative": {"locator": "r5 narrative §3", "total": 10},
      "budget": {"locator": "r5 budget line B4", "total": 10},
      "planned": {"locator": "r5 narrative M2", "milestone": "mock-up walkthrough", "days": 6},
      "staffed": {"locator": "staff roster r5 row M2", "milestone": "mock-up walkthrough", "days": 4},
      "pi": null
    }
  },
  "awardExports": [
    {"id": "Fictional award export A r1", "retrieved": "2031-10-01", "currency": "USD",
     "fiscalDefinition": "October 1 to September 30; labeled by ending year",
     "coverage": [{"fiscalYear": 2031, "start": "2030-10-01", "through": "2031-09-30", "complete": true}],
     "rows": [
       {"id": "FA-01", "amendment": 0, "fiscalYear": 2031, "cumulative": 100, "locator": "row 1"},
       {"id": "FA-02", "amendment": 0, "fiscalYear": 2031, "cumulative": 70, "locator": "row 2"}
     ]},
    {"id": "Fictional award export B r1", "retrieved": "2032-01-02", "currency": "USD",
     "fiscalDefinition": "October 1 to September 30; labeled by ending year",
     "coverage": [{"fiscalYear": 2032, "start": "2031-10-01", "through": "2031-12-31", "complete": false}],
     "rows": [
       {"id": "FA-01", "amendment": 1, "fiscalYear": 2031, "cumulative": 130, "locator": "row 1"},
       {"id": "FA-03", "amendment": 0, "fiscalYear": 2032, "cumulative": 30, "locator": "row 2"}
     ]}
  ],
  "asOf": "2032-05-01",
  "postdoc": [
    {"id": "Map Ink", "deadline": "2032-04-20", "requirement": "portfolio", "mandatory": "pass", "fit": 95, "source": "Ink notice r1 §2", "checked": "2032-04-22"},
    {"id": "Folded Map", "deadline": "2032-06-15", "requirement": "completed doctorate", "mandatory": "pass", "fit": 82, "source": "Folded notice r2 §3", "checked": "2032-05-01"},
    {"id": "Pocket Map", "deadline": "2032-06-01", "requirement": "degree date within window", "mandatory": "unverified", "fit": 88, "source": "Pocket notice r4 §4", "checked": "2032-05-01"}
  ],
  "opportunities": [
    {"id": "Trail Label", "deadline": "2032-06-10", "requirement": "paper output", "mandatory": "pass", "fit": 76, "source": "Trail brief r1 §2", "checked": "2032-05-01"},
    {"id": "Museum Label", "deadline": "2032-06-10", "requirement": "paper output", "mandatory": "pass", "fit": 86, "source": "Museum brief r2 §3", "checked": "2032-05-01"},
    {"id": "Old Label", "deadline": "2032-06-10", "requirement": "paper output", "mandatory": "pass", "mechanism": "superseded", "fit": 93, "source": "Old Label amendment r3 §1", "checked": "2032-04-30"},
    {"id": "Twin Label", "deadline": "2032-06-10", "requirement": "paper output", "mandatory": "pass", "overlap": "unresolved", "overlapSource": "Fictional award register #FL-04, scope line 2", "fit": 91, "source": "Twin brief r1 §3", "checked": "2032-05-01"}
  ],
  "collaboration": [
    {"id": "Raised Sign", "deadline": "2032-06-25", "requirement": "lead must be a library", "mandatory": "fail", "fit": 99, "source": "Raised rules r1 §5", "checked": "2032-04-29"},
    {"id": "Shared Sign", "deadline": "2032-06-25", "requirement": "signed partner commitment", "mandatory": "pass", "partner": "unverified", "partnerSource": "Shared draft letter r1 (unsigned)", "fit": 94, "source": "Shared rules r2 §2", "checked": "2032-05-01"},
    {"id": "Desk Sign", "deadline": "2032-06-25", "requirement": "paper prototype", "mandatory": "pass", "fit": 62, "source": "Desk rules r1 §1", "checked": "2032-05-01"}
  ]
}
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Fictional proposal reviews](#doctoral-intake-and-funding-review-fixtures)
- [Fictional solicitation preflight](#fictional-solicitation-preflight-examples)
- [Frozen funding exercises](#rubric-shortlist-and-award-ledger-review)
- [Proposal review exercises](#budget-burn-intake-and-call-screening)
- [Fictional proposal preflight and planning checks](#amendment-funnel-and-award-reconciliation)
- [Offline funding proposal checks](#offline-funding-proposal-evidence)
- [Wayfinding project funding records](#wayfinding-award-variance-and-sponsor-closeout)

<a id="wayfinding-award-variance-and-sponsor-closeout"></a>

## Wayfinding project funding records

Use this fictional education project to review two post-award records: a two-month spending ledger and a three-item evaluation crosswalk. From the checkout root, run the shared acceptance fixture with Node.js 22+:

```sh
node --test test/research-proposal-and-funding/sponsor-closeout-evidence.test.mjs
```

### Budget variance ledger

Use the existing `forecastLedger` in `scripts/check-amendment-funnel-and-award-reconciliation.mjs`. Supply chronological months and non-overlapping amounts: paid, committed but unpaid, and forecast but not yet committed. Month 1 has 44 paid units (30 for setup and 14 for consumables), six unpaid and 50 forecast in total. Month 2 has eight paid, 22 unpaid and 26 still uncommitted, bringing the cumulative forecast to 106. Month 2 is the first breach of the 100-unit cap. It is incomplete: the lower paid total is not evidence of a spending improvement, and no observed variance is reported for that month.

### Sponsor closeout evidence crosswalk

`reviewSponsorCloseout` in `scripts/check-sponsor-closeout-evidence.mjs` matches each award clause to a figure or recorded deviation. Each link supplies the requirement ID, a source revision and locator, and the expected SHA-256 of a compact UTF-8 JSON source record. The snapshot map supplies the actual bytes keyed by source revision. The replay uses the supplied award revision; it does not discover or authenticate award terms. A metric link must match its pinned source for award, requirement, metric, unit and figure. A deviation must match the same award, requirement and metric, and explicitly record `approved-in-fixture` with a reason. A missing or nonmatching link cannot satisfy the award clause.

The delivered map and review-count records support eight routes and 12 reviews. No link is supplied for the session tally, so the three-item award remains pending. The fixture includes two independent alternatives for testing the missing link: the final tally, or a fictional recorded deviation. Neither is part of the baseline delivery. Even when every requirement is linked in the fixture, sponsor approval, document-format conformance and real closeout are not established.

```json funding-records
{
  "budget": {
    "cap": 100,
    "months": [
      {"month":"2031-01","complete":true,"planned":42,"lines":[
        {"kind":"setup","paid":30,"committedUnpaid":0,"uncommittedForecast":0},
        {"kind":"consumables","paidQuantity":7,"unitCost":2,"paid":14,"committedUnpaid":6,"uncommittedForecast":0}
      ]},
      {"month":"2031-02","complete":false,"planned":44,"lines":[
        {"kind":"consumables","paidQuantity":4,"unitCost":2,"paid":8,"committedUnpaid":22,"uncommittedForecast":26}
      ]}
    ]
  },
  "award": {
    "pin":"wayfinding-award@1",
    "requirements":[
      {"id":"routes","clause":"evaluation.1","metric":"routes-mapped","unit":"routes"},
      {"id":"reviews","clause":"evaluation.2","metric":"reviews-logged","unit":"reviews"},
      {"id":"sessions","clause":"evaluation.3","metric":"sessions-completed","unit":"sessions"}
    ]
  },
  "links":[
    {"id":"routes","source":"map-count@2","locator":"summary.1","kind":"metric","value":8,"sha256":"57e57c4bccde783304477577e7ecc6e68ce75d47862608151e22ff562db0ff1a"},
    {"id":"reviews","source":"review-count@1","locator":"summary.2","kind":"metric","value":12,"sha256":"357c5a7c91d61ce2108d5beb9e00c9779efde28b5bb203037a95afcd6a328281"}
  ],
  "snapshots":[
    {"award":"wayfinding-award@1","requirement":"routes","source":"map-count@2","locator":"summary.1","kind":"metric","metric":"routes-mapped","unit":"routes","value":8},
    {"award":"wayfinding-award@1","requirement":"reviews","source":"review-count@1","locator":"summary.2","kind":"metric","metric":"reviews-logged","unit":"reviews","value":12}
  ],
  "alternatives":{
    "tally":{
      "link":{"id":"sessions","source":"session-count@1","locator":"summary.1","kind":"metric","value":3,"sha256":"2ad1b33ef17619d2fae3913be31c03d15650bc49d5bbeb47d4dde4d231b87249"},
      "snapshot":{"award":"wayfinding-award@1","requirement":"sessions","source":"session-count@1","locator":"summary.1","kind":"metric","metric":"sessions-completed","unit":"sessions","value":3}
    },
    "deviation":{
      "link":{"id":"sessions","source":"deviation-register@1","locator":"entry.1","kind":"deviation","sha256":"4a2c3593e0acce5844bda02714c3e7969d8875d330c15bd0217678358166d2cd"},
      "snapshot":{"award":"wayfinding-award@1","requirement":"sessions","source":"deviation-register@1","locator":"entry.1","kind":"deviation","metric":"sessions-completed","decision":"approved-in-fixture","reason":"Third evaluation artifact explicitly waived in this fictional record."}
    }
  }
}
```
