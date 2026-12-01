# Wayfinding project funding records

Use this fictional education project to review two post-award records: a two-month spending ledger and a three-item evaluation crosswalk. From the checkout root, run the shared acceptance fixture with Node.js 22+:

```sh
node --test test/research-proposal-and-funding/sponsor-closeout-evidence.test.mjs
```

## Budget variance ledger

Use the existing `forecastLedger` in `scripts/check-amendment-funnel-and-award-reconciliation.mjs`. Supply chronological months and non-overlapping amounts: paid, committed but unpaid, and forecast but not yet committed. Month 1 has 44 paid units (30 for setup and 14 for consumables), six unpaid and 50 forecast in total. Month 2 has eight paid, 22 unpaid and 26 still uncommitted, bringing the cumulative forecast to 106. Month 2 is the first breach of the 100-unit cap. It is incomplete: the lower paid total is not evidence of a spending improvement, and no observed variance is reported for that month.

## Sponsor closeout evidence crosswalk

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
