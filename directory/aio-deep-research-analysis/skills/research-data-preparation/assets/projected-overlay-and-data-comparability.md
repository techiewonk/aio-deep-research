# Preparation checks for coordinates, comparisons, and identity

From the checkout root, run `node --test test/research-data-preparation/scripts/check-projected-overlay-and-data-comparability.test.mjs test/research-data-preparation/financial-series-comparability.test.mjs`. The second test already covers the split-day basis check and frozen-vintage selection; use it rather than recreating that logic. Both tests use invented records. They do not validate external sources or substantiate an empirical conclusion.

## Coordinates and time

[Projected overlay and dated slices](calibrated-coordinate-alignment.md#projected-overlay-and-dated-slices) and [Projected point map binding](calibrated-coordinate-alignment.md#projected-point-map-binding). The neighbor diagnostic is not an independence test or inferential result.

## Comparable values and explicit gaps

[Qualified measurements](projected-overlay-and-data-comparability.md#qualified-measurements) and [Price denominator and archive gaps](financial-series-comparability.md#price-denominator-and-archive-gaps).

## Nested counts and versioned annotations

[Keyed group denominators](sample-matrix-lineage.md#keyed-group-denominators) and [Versioned lesson aliases](annotation-alias-intervals.md#versioned-lesson-aliases). These classroom cases do not verify native tools or biological annotations.

## Qualified measurements

Store the original unit, value, qualifier and condition with the normalized value. Convert the numeric component but keep the qualifier: an exact 100 cm and a lower bound of 1 m do not become exact replicates. Only pool exact observations on the same declared measurement and condition; missing conditions leave the comparison unresolved. The replay tests classroom measurements, not assay measurements.

The separately tested held-width replay preserves two width readings, converts centimeters to meters, retains the lower-bound qualifier and refuses pooling under different conditions. Its original and consolidated checks remain separate; no domain-specific observations are verified.
