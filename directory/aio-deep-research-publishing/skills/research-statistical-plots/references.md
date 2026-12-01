# research-statistical-plots references

Worked examples and method guides for the research-statistical-plots skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="group-captions-dendrogram-and-map-joins"></a>

## Caption, dendrogram, and map checks

Use these local checks on small fictional records before preparing a figure. Keep the source values and IDs with the figure or its table, as in the existing plotting route. The checks do not replace that route or its export review.

From the checkout root, replay the shared fixture with:

```sh
node --test test/research-statistical-plots/scripts/check-group-captions-dendrogram-and-map-joins.test.mjs
```

The fixture imports three pure functions from `skills/research-statistical-plots/scripts/check-group-captions-dendrogram-and-map-joins.mjs`.

- **Two-group caption.** Pass `describeTwoGroups` the reported unit, statistic and interval label, plus exactly two records with an ID, group label, plotted estimate, and lower and upper endpoints. Use the caption as a text companion to the figure. The example compares 12 and 14 minutes, names both groups, and gives the overlapping interval bounds. Whether the intervals overlap or not, the caption describes the comparison and does not claim that one group caused a change or that the difference was or was not statistically significant.
- **Dendrogram.** Pass `auditDendrogram` 2–32 one-dimensional samples (`id`, integer `position`), metadata (`id`, `label`) in any order, and displayed leaf records (`id`, `label`) in the order used in the figure. `matrixIds` labels both axes of the absolute-distance matrix. The dendrogram uses single linkage (minimum distance between leaves); ties use the first pair in the sorted order of the clusters' smallest IDs. Each merge records its left and right children and its height; the last merge is the root. Read it left to right for `leafIds`, then join labels by ID, not by input row order. A displayed label mismatch, a different leaf order, or missing or extra metadata flags the audit as failed. The fixture checks two tied merges at distance 2, a root at 7, an order different from the matrix, and a wrong label in an otherwise correctly ordered display.
- **Map.** Pass `reviewMapJoin` boundary features and observations with unique region IDs, plus a declared canonical CRS token for each set. Tokens must match exactly; the check does not validate geometry, infer CRS equivalence, or reproject. Join by ID and keep unmatched records from both sets. For each matched record, review a nonnegative integer count divided by a positive integer denominator in the same population or exposure basis. A missing or invalid denominator is not zero; the row has no rate. `normalized` may show valid matches for diagnosis, but do not use them as a complete map when `ok` is false. Incompatible CRS suppresses all normalized rows. The two fixture layouts cover a missing denominator on a matched region, valid rates alongside unmatched records, and a CRS mismatch that fails even when the ID join is complete.

These are checks of caption text and plot-ready records, not tests of a graphics renderer, reprojection, or human interpretation.

<a id="toy-trajectory-provenance"></a>

## Toy trajectory provenance review

Use this synthetic-only example to review whether an ordering and its plot describe the same run. The paired-difference and randomization renderers already demonstrate source-ledger checks, but their inputs do not declare a trajectory root or observation-level branches. This example follows their ledger-and-plot pattern without feeding trajectory rows to either renderer.

`reviewToyTrajectory({ runId, rootId, observations })` in `scripts/check-toy-trajectory-provenance.mjs` returns `{ ledger, digest, svg }` without reading or writing files. Save the UTF-8 ledger exactly as returned and keep it beside the SVG. The ledger is the exact-value companion: it records the declared root, ordering method, original vectors, branch labels, and computed offsets in plot order. The SVG records the ledger SHA-256 on its outer element and the run, observation, and branch IDs on each point. Use a new run ID when changing the root; the digest also changes when the ledger changes.

The input is 2–16 fictional observations with unique IDs and distinct first coordinates. Each has a declared `branchId` and a two-integer `vector` with values in [-100, 100]. IDs are 1–24 ASCII letters, digits, underscores or hyphens and start with a letter. The root must be an endpoint of the first-coordinate ordering. The method sorts by absolute first-coordinate offset from that endpoint; the second coordinate is retained for provenance but has no effect on rank. Switching endpoints reverses rank without reassigning branches. The horizontal axis displays offsets, not clock time. Branch labels are visible text, not color. This is a toy calculation with no inferred lineages or biological interpretation.

From the checkout root, replay the shared acceptance fixture:

```sh
node --test test/research-statistical-plots/scripts/check-toy-trajectory-provenance.test.mjs
```

The fixture compares both endpoint roots using the same scrambled input. It checks the exact rows, coordinates, run and branch IDs, the ledger digest, input-order independence, and rejection of ambiguous or malformed records. Acceptance replay and visual inspection are pending.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Caption, dendrogram, and map checks](#group-captions-dendrogram-and-map-joins)
- [Toy trajectory provenance review](#toy-trajectory-provenance)
