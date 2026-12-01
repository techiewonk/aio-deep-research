# Blocked count contrast handoff

Match sample IDs exactly and preserve the approved order, reference and comparison direction. A group aliased with block has no adjusted contrast. Keep contrast identity separate from shrinkage and from the statistical adjustment family. These are fictional administrative counts, not native count-fit, normalization or render acceptance.

## Balanced Poisson and approximate shrinkage

Pin the reference and comparison levels, design columns, rank, and contrast ID; aliasing leaves the adjusted effect unavailable. In the toy equal-exposure success case, use a Poisson log-rate model with a balanced block effect; the declared contrast is new minus standard on the log scale. Check any adjusted and shrunken rows against the same contrast ID and ordered levels even when their signs happen to agree. Shrinkage changes the estimate, not the comparison. The toy shrinkage uses a zero-centered normal prior and a normal approximation to the log-rate likelihood, not a general count-model package.

## Paired count and projection

Require a common measurement and reference ID. Four complete variant–baseline batches support the narrow design; one arm per batch aliases the group with batch. The forward raw and shrunk point for forms are `2` and `1`. A two-sided sign test drops zero differences and tests fair signs under the toy null; Holm adjustment across both outcomes gives `0.25` for forms. The half-point shrinkage is illustrative, not a test adjustment or count-model fit. Reversing the contrast changes both point signs and the contrast ID, not the two-sided adjusted tests.

The separate [projection receipt](incident-enrichment-and-count-projections.md) adjusts the complete two-outcome family before filtering. The full and filtered projections must preserve row lineage and the same adjusted values; the manifests are not figures.
