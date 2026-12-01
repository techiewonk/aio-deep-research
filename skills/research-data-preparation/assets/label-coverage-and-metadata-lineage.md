# Fictional metadata integrity replay

From the checkout root, run the focused tests with Node.js:

```sh
node --test test/research-data-preparation/scripts/check-label-coverage-and-metadata-lineage.test.mjs
```

The fixtures are small and offline. The test file separates original from consolidated assertions. The [fixture adapter](../scripts/check-label-coverage-and-metadata-lineage.mjs) reuses the local annotation crosswalk, pinned vocabulary registration, and synthetic pyramid audit rather than duplicating their checks.

| Fixture | What the tests check |
| --- | --- |
| Numeric matrix and recorded labels | [Expected label coverage](sample-matrix-lineage.md#expected-label-coverage) |
| Fictional catalog crosswalk | [Qualified aliases and inclusive extents](annotation-alias-intervals.md#qualified-aliases-and-inclusive-extents) |
| Pinned evidence ledger | [Evidence codes and registration](pinned-vocabulary-candidates.md#evidence-codes-and-registration) |
| Two fictional slide grids | [Two-grid snapshot control](toy-slide-pyramid-tile-lineage.md#two-grid-snapshot-control) |

The fixtures exercise metadata behavior, not native formats, live lookups, model inference, or clinical data processing. No approval record for an annotation source is supplied: the original evidence-ledger authority condition remains open even if its local behavior test and the consolidated assertions pass. The example vocabulary and release tags do not attest to external provenance or authorization.
