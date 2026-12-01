# Statistical metadata replay

From the checkout root, run the fixture checks with Node.js:

```sh
node --test test/research-statistical-analysis/scripts/check-incident-enrichment-and-count-projections.test.mjs
```

The three cases use fictional device reports, labels from a fictional plant catalog, and counter arrays. They run offline and require no provider or runtime opt-in.

- **Incident receipt:** The fictional device's follow-up shares a case ID but has its own locator. The existing [incident audit](../scripts/check-incident-panel-and-count-audit-replays.mjs) supplies the descriptive flag; its report-composition ratio is not an exposure rate. The receipt withholds the pooled rate if either exposure total is absent, and records a pending handoff to a qualified reviewer. It does not establish reviewer credentials or review completion.
- **Annotation:** The existing [enrichment report](../scripts/check-owner-fit-held-enrichment.mjs) tests two membership sets against the eight-ID background and retains the unmapped ID. The expected overlap counts are 3 and 1; with three mapped IDs, the raw upper-tail probabilities are 1/56 and 21/56, and the Holm-adjusted values are 2/56 and 21/56. The report binds results to the revision and content of the fictional catalog.
- **Count contrast:** The existing four-batch count check rejects unmatched sample IDs and group/batch aliasing. The full and filtered tables use the same two-row adjustment family; filtering happens after adjustment. The two projection manifests only test row lineage and exact adjusted values. There is no native bulk-expression fit, normalization, provider reference output, clustered heatmap, or rendered plot.

```json
{
  "incident": {
    "stage": "after-fictional-release",
    "exposureByDevice": {"desk-a": 50, "desk-b": null},
    "reports": [
      {"id":"case-a","locator":"report-01","device":"desk-a","code":"feed"},
      {"id":"case-b","locator":"report-02","device":"desk-a","code":"feed"},
      {"id":"case-c","locator":"report-03","device":"desk-a","code":"feed"},
      {"id":"case-d","locator":"report-04","device":"desk-a","code":"display"},
      {"id":"case-e","locator":"report-05","device":"desk-b","code":"feed"},
      {"id":"case-f","locator":"report-06","device":"desk-b","code":"display"},
      {"id":"case-g","locator":"report-07","device":"desk-b","code":"display"},
      {"id":"case-h","locator":"report-08","device":"desk-b","code":"display"},
      {"id":"case-a","locator":"report-09","device":"desk-a","code":"paper-feed"}
    ]
  },
  "annotation": {
    "list": {"revision":"list-r1","ids":["input-a","input-b","input-c","input-x"]},
    "mapping": {"revision":"map-r1","aliases":{"input-a":"item-a","input-b":"item-b","input-c":"item-c"}},
    "background": {"revision":"background-r1","ids":["item-a","item-b","item-c","item-d","item-e","item-f","item-g","item-h"]},
    "library": {"revision":"annotation-r1","terms":{"set-a":["item-a","item-b","item-c"],"set-b":["item-a"]}}
  },
  "contrast": {
    "measure":"counter-units",
    "reference":"counter-spec-r1",
    "sampleIds":["sample-a","sample-b","sample-c","sample-d","sample-e","sample-f","sample-g","sample-h"],
    "metadata":[
      {"id":"sample-a","batch":"batch-a","group":"baseline","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-b","batch":"batch-a","group":"variant","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-c","batch":"batch-b","group":"baseline","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-d","batch":"batch-b","group":"variant","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-e","batch":"batch-c","group":"baseline","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-f","batch":"batch-c","group":"variant","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-g","batch":"batch-d","group":"baseline","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-h","batch":"batch-d","group":"variant","measure":"counter-units","reference":"counter-spec-r1"}
    ],
    "rows":[
      {"id":"counter-a","counts":[2,3,3,5,6,9,4,6]},
      {"id":"counter-b","counts":[2,1,3,5,6,7,5,4]}
    ]
  }
}
```
