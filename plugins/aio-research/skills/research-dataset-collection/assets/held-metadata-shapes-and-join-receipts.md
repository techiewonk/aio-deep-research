# Check fictional dataset metadata

From the checkout root, run the offline fixture with Node.js:

```sh
node --test test/research-dataset-collection/scripts/check-held-metadata-shape-and-joins.test.mjs
```

The test imports `checkHeldMetadata` from `skills/research-dataset-collection/scripts/check-held-metadata-shape-and-joins.mjs`. It passes bounded in-memory objects of the form `{ schemaVersion: 1, kind, data }`. Invalid shapes throw before a receipt is returned. Each frozen criterion has separately named `original` and `consolidated` tests; identical consolidated criteria share an assertion helper but do not depend on the original tests.

| Fixture mode | What to inspect |
| --- | --- |
| `cohort` | A catalog and proxy use the same name, `Slot-X`, but different grid labels. The receipt keeps both source, release and license records. Grid mismatch and unknown license block different decisions. Matching grid labels don't establish equivalence, and recorded license metadata doesn't establish access or permission. `Tray-A` has 8 profiled of 12 eligible with zero observations; `Tray-B` has 0 profiled of 5 eligible with observations unset (`null`). |
| `annotations` | `Tag-A` carries two evidence codes and two channels. Source, release, score and evidence metadata remain separate. `Tag-Old` stays deprecated; neither synonymy nor validated interaction is inferred. |
| `offsets` | `Mock-19` exists in two fictional releases with different grid labels and integer offsets. Rows are retained even when the join is withheld. The join requires an explicit grid label and a unique row for that label; it does not translate offsets. |
| `crosswalk` | A mock batch distinguishes `matched`, `ambiguous`, `unmapped`, `out-of-scope`, `retired-with-replacement` and `unavailable`. Original labels and candidate provenance remain intact. An ambiguous item gets no selected match, a recorded replacement is not substituted, and a failed attempt doesn't discard independent matches. |

These are metadata-only unit fixtures, not provider integration tests. They contain fictional labels, counts, scores and offsets, with no underlying records about people or biological material. Source-specific parsing and lookups, authoritative identity or evidence verification, and independent access and license decisions remain unverified. The checker does not acquire data, transfer anything, or interpret the fixtures as scientific or clinical results.
