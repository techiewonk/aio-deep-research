# Fictional metadata integrity replay

From the checkout root, run `node --test test/research-statistical-analysis/scripts/check-catalog-score-and-regional-replays.test.mjs`. The test reads the single JSON block below and calls the owner’s local checker. It needs only Node.js, no external records or services.

- **Reference families:** Two toy label catalogs share a fictional plant-themed list, not a background. The combined plain-text figure labels each universe and shows a failed catalog without result marks or imputed zeros. The same background revision label with different contents must produce a different comparison family. The check reuses the owner's existing enrichment audit and its coverage and Holm rules.
- **Assigned scores:** The arithmetic mean of two fictional marker rows is a relative toy score, not a percentage or a native scoring implementation. Sample metadata controls display order, but scores are joined by ID. The contrast and text heatmap verify the same score and set pins. The heatmap includes exact values plus a glyph key; it carries method, relative scale and set version with each cell. Missing or mismatched labels block the affected output.
- **Regional offsets:** Peak offsets are reported separately. The delete-one peak offset range describes sensitivity to dropping one point; it is not a confidence interval. An interior maximum at least 10 above both immediate neighbors is flagged as isolated. Changed meaning codes and unequal windows each block a common cutoff.

These checks do not validate native enrichment or scoring packages, external catalog authority, actual observations, or production plotting and deployment.

```json
{
  "enrichment": {
    "list": { "revision": "plant-list-r1", "ids": ["fern-tag", "moss-tag", "reed-tag"] },
    "catalogs": [
      {
        "name": "catalog-one",
        "mapping": { "revision": "map-one-r1", "aliases": { "fern-tag": "tile-a", "moss-tag": "tile-b", "reed-tag": "tile-c" } },
        "library": { "revision": "terms-one-r1", "terms": { "shady": ["tile-a", "tile-b"], "sunny": ["tile-d"] } },
        "background": { "revision": "universe-one-r1", "ids": ["tile-a", "tile-b", "tile-c", "tile-d", "tile-e", "tile-f"] }
      },
      {
        "name": "catalog-two",
        "mapping": { "revision": "map-two-r1", "aliases": { "fern-tag": "card-a", "moss-tag": "card-outside" } },
        "library": { "revision": "terms-two-r1", "terms": { "dotted": ["card-a", "card-b"] } },
        "background": { "revision": "universe-two-r1", "ids": ["card-a", "card-b", "card-c", "card-d", "card-e"] }
      }
    ]
  },
  "scoring": {
    "matrix": {
      "revision": "matrix-r1",
      "columns": ["sample-b", "sample-d", "sample-a", "sample-c"],
      "rows": { "fern-mark": [3, 7, 1, 5], "reed-mark": [5, 9, 3, 7], "moss-mark": [9, 9, 9, 9] }
    },
    "set": { "revision": "marker-set-r1", "markers": ["fern-mark", "reed-mark"] },
    "labels": [
      { "id": "sample-c", "group": "second" },
      { "id": "sample-a", "group": "first" },
      { "id": "sample-d", "group": "second" },
      { "id": "sample-b", "group": "first" }
    ]
  },
  "regions": [
    { "region": "region-one", "term": "glimmer", "meaning": "code-one", "start": 10, "values": [1, 9, 2, 8, 3] },
    { "region": "region-two", "term": "gleam", "meaning": "code-two", "start": 20, "values": [5, 4, 19, 6] }
  ]
}
```
