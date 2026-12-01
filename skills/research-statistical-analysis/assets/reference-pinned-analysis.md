# Reference-pinned analysis QA

Build both audits from explicit, revisioned inputs. The fixtures use only invented plant labels and fictitious measurements. No sequence, real pathway, clinical conversion, or reference interval is represented.

## Enrichment audit

1. Freeze the mapping table, each ontology's complete term catalog, and its eligible background separately. Report revisions and SHA-256 digests of the parsed records serialized as compact JSON in the supplied field and array order. Scope comparisons by library, background, mapping and test/adjustment method. Reconcile repeated submitted IDs before mapping, report unmapped and mapped-but-ineligible IDs separately, then collapse aliases to canonical IDs for inference.
2. For each eligible background, require at least 75% of distinct submitted IDs to map inside it (before alias collapse). Below that threshold, retain mapping provenance and losses, mark coverage failed, and emit no p-values. Do not pool ontologies or use library size in place of eligible background size.
3. For a passing background, count the overlap for every planned term, using only eligible term members. Compute the upper-tail hypergeometric probability under uniform sampling of the collapsed list size from that background, then apply Holm adjustment over all terms in that library/background family, even zero-overlap terms. Note that eligible IDs need not belong to a tested term. A changed background digest starts a new family even if its revision label and library are unchanged; retain the old results separately.

In the fixture, the first two baselines cover 4 of 5 distinct submitted IDs and yield three canonical hits each. The first term's raw and adjusted p-values are `1/56` and `3/56` for Canopy, versus `1/5` and `3/5` for Tile. The shortened Canopy background gives `1/35` and `3/35`; the low-coverage background covers 2 of 5 and tests nothing.

## Measurement conversion and uncertainty QA

Check the analyte, source and target units and dimensions before applying the revisioned factor. An interval must independently match the analyte, converted unit, and measurement basis (here, per-token versus pooled). Preserve measurement, factor and interval revisions, as well as the covariance and coverage convention. Here the interval is only kept as a validated reference record, not interpreted as a classification band for the difference.

Convert the difference as `y = f × (a − b)` with a fixed factor `f`. Propagate the supplied standard uncertainties and covariance using `variance = f² × (u_a² + u_b² − 2cov(a,b))`. Reject impossible covariance, rather than setting it to zero or substituting sample dispersion. The fixture gives `y = 8`, `variance = 0.52` and expanded uncertainty `2 × sqrt(0.52)`. The factor of two is a declared multiplier, not a claim of a particular confidence level. This replay does not model uncertainty of the factor itself.

## Synthetic input

```json
{
  "list": {"revision":"plant-list-r1","ids":["sprig-a","sprig-b","sprig-a","sprig-c","sprig-x","sprig-alias"]},
  "mapping": {"revision":"sprig-map-r1","aliases":{"sprig-a":"a","sprig-b":"b","sprig-c":"c","sprig-alias":"a"}},
  "libraries": {
    "canopy":{"revision":"canopy-r1","terms":{"crown":["a","b","c"],"stem":["a","d","e"],"edge":["f","g","h"]}},
    "tile":{"revision":"tile-r1","terms":{"corner":["a","b"],"groove":["c","d","e","f"],"rim":["e","f"]}}
  },
  "backgrounds": {
    "canopy":{"revision":"canopy-background-r1","ids":["a","b","c","d","e","f","g","h"]},
    "tile":{"revision":"tile-background-r1","ids":["a","b","c","d","e","f"]},
    "changed":{"revision":"canopy-background-r1","ids":["a","b","c","d","e","f","g"]},
    "failed":{"revision":"canopy-screen-r1","ids":["a","d","e","f","g","h"]}
  },
  "measurement":{"revision":"paired-readings-r3","analyte":"fictional-mica","basis":"per-token","unit":"scale-A","dimension":"toy-intensity","a":10,"b":6,"uA":0.3,"uB":0.4,"covariance":0.06,"coverageFactor":2},
  "factor":{"revision":"mica-scale-r2","analyte":"fictional-mica","sourceUnit":"scale-A","targetUnit":"scale-B","dimension":"toy-intensity","value":2},
  "target":{"unit":"scale-B","dimension":"toy-intensity"},
  "interval":{"revision":"mica-reference-r4","analyte":"fictional-mica","basis":"per-token","unit":"scale-B","dimension":"toy-intensity","range":[0,20]}
}
```

From the checkout root, run `node --test test/research-statistical-analysis/scripts/check-reference-pinned-analysis.test.mjs`. The shared test reads this fixture and checks numerical results, lineage changes, and refusal cases without external calls. It is a checkout replay, not a claim of parity with statistical, biological or clinical software.
