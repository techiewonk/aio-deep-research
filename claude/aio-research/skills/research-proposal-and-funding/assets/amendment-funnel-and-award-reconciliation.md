# Fictional proposal preflight and planning checks

These snapshots are fictional and offline. They do not establish real eligibility, costs, funding, or authority to submit. The draft stays unsent. From the repository root in a source checkout, run:

```sh
node --test test/research-proposal-and-funding/scripts/check-amended-application-preflight.test.mjs test/research-proposal-and-funding/scripts/check-proposal-handoff.test.mjs test/research-proposal-and-funding/scripts/check-amendment-funnel-and-award-reconciliation.test.mjs
```

## Solicitation preflight

First check the existing [pinned amendment exercise](amended-application-preflight.md) independently: the cap changed from 8 to 6 pages (4.1) and a donation declaration was added (4.2). The same seven-page unsent draft lacks that declaration. The old `passed` receipt stays in the record but is stale against the amended call.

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

## Cost justification against scored criteria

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

## Economics proposal funnel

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

## Award export reconciliation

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

## Budget variance ledger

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
