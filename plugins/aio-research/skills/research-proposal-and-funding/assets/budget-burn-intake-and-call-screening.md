# Proposal review exercises

These are fictional snapshots for offline rehearsal, not records of spending, participant activity, program approval, or eligibility. Use Node.js 22+ from the source checkout root:

```sh
node --test test/research-proposal-and-funding/assets/budget-burn-intake-and-call-screening.test.mjs
```

## Quarterly reconciliation and runway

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

## Two-year seed budget

Fictional call `map-seed@v2` allows personnel and travel, excludes travel from its 10% indirect base, disallows awards, and caps the total including indirects at 23,000 XCU (clauses B1–B4). Amounts are whole XCU. Apply the travel revision only to year 2; recompute each year rather than trusting submitted subtotals. Exclude the disallowed line but retain it as a finding. A lower total after the cut does not clear a remaining cap breach.

### Justification notes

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

## Doctoral intake and draft reconciliation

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

## Fictional BİDEB-style call triage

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

## Expected sample results

- **Quarter:** 4,300 XCU burn matches the receipts; the 500 XCU indirect line still lacks a basis. July starts with 4,800 XCU. The first negative month-end is November under baseline costs and October under increased storage costs. The October review is unfunded in the increased scenario and its completion is unsupported in both scenarios.
- **Seed:** Year 1 remains 13,900 XCU; year 2 drops from 12,160 to 11,360 XCU. The revised total of 25,260 XCU is 2,260 above the fictional cap. The submitted year 2 subtotal overstates the recomputed value by 140 XCU.
- **Intake:** Admissions has an unknown language rule, unsupported fit and an infeasible objective. Confirmation has no recorded outline approval. The hypothetical revised draft retains one placeholder and cites the grid record at the wrong revision.
- **Calls:** Reject `map-fellowship`, retain `map-partnership` as conditional for manual verification, and rank only `map-materials` from the three cards.
