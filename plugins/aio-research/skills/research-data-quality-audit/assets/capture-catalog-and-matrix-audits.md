# Audit toy captures and matrices before comparison

Use these checks on small, hand-built synthetic fixtures. They run in memory and do not contact a provider, read files, fit a model, map a query, or produce a prediction. The reports may echo synthetic values and IDs; do not use them with real records.

Import `auditMeasurements`, `auditVariations`, or `auditMatrix` from [the local Node module](../scripts/check-measurement-variation-and-matrix-audits.mjs). Each accepts a plain object and returns a report without modifying the input. Malformed fixture fields throw rather than returning an audit result.

## Recorded measurements and catalog relationships

For either page audit, give the independently declared `expectedPages` (1–32) and the captured `pages`, each with its one-based `page` number and up to 32 `rows`. A captured empty page is not a missing page. Coverage applies only to this declaration, not to an external catalog.

- **`auditMeasurements`**: Supply `requestedGrain` and on each page `grain` and `collectionDate`. Each row has `observationDate` and `fields`: entries with `id`, numeric `value`, and `kind` (`fact` or `estimate`). Estimates also require a `method` label. Dates are `YYYY-MM-DD`; the observation date cannot follow collection. The output keeps each field's source page, zero-based row index, grain, class, and dates. Missing pages or grain mismatches independently withhold comparison; passing these checks does not establish comparability on other dimensions.
- **`auditVariations`**: Supply a target `market`. Each row has `id`, `market`, and `kind` (`parent` or `child`); a child also has `parentId`. Valid children remain attached to captured parents even if their pages arrived first. Wrong-market rows and children whose parents were not captured are flagged and excluded from the observed valid count. The declared-capture child total is withheld if a page or relationship is unresolved or any wrong-market row appears.

## Read-only toy matrix checks

Call `auditMatrix` with the declared `layerKind`, query `columns`, `referenceColumns` in expected order, `referenceCategories`, and `query` rows with `category` and positional `values`. Query and observation arrays allow up to 32 rows each. The checker requires a `counts` declaration and nonnegative integer cells, exact ordered feature equality, and known categories. Plausible integer cells do not prove layer provenance. Do not silently sort the columns or coerce an unseen category. If an audit blocks, resolve column identity and reindex values explicitly, resolve category compatibility explicitly, and rerun; this utility does not perform those changes.

Supply paired `observations` with an opaque `group`, `split` (`train` or `holdout`), one of exactly two toy class `label` values, and scalar `before` and `after` coordinates on the same scale. The checker reports cross-split group reuse and compares the absolute difference between the two class means before and after. A smaller gap flags weaker separation by this toy measure. Neither a weaker gap nor passing the input checks establishes that a correction worked.

### Frozen matrix diagnostic adapter

Use the layer, ordered-feature and category checks above against frozen teaching fixtures and keep the original and consolidated receipts separate. The original rejects a mislabeled layer and includes a confounded control where batch and class coincide. The consolidated fixture plants fractional counts, permuted features, an unknown category, and group reuse across splits. Lost separation is not evidence of correction. For value and label fidelity through a reload or selection, use [ordered matrix layer fidelity](alignment-and-eligibility-audit.md#ordered-matrix-layer-fidelity) instead.
