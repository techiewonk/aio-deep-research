# Coverage and gap audits

Define the universe before looking for gaps. Keep review scope, attempts, study fit, declared independence and connectivity separate. These checks neither run a search nor prove completeness or clinical applicability.

## Reviewed outcome grid

Use the positional `coverageMatrix(populations, outcomes, rows)` contract for one anchored row per population × outcome. Record eligibility, completed/unsearched search, comparable/incomparable/undetermined fit and reviewed study IDs and anchors. A possible gap requires an eligible, completed, comparable cell with no reviewed studies; distinguish all other states. Record representation, subgroup-result resolution and independent external validation separately: inclusion does not establish subgroup measurement, and measurement is not external validation. Keep unknowns in each field. The [reviewed-outcome replay](anchored-claims-measurements-and-coverage-receipts.md#report-apparent-coverage-gaps-without-treating-missing-information-as-a-null-result) leaves clinical recommendation scope open.

## Attempt-aware endpoint grid

The object-form `coverageMatrix({ populations, endpoints, cells, studies })` records a full crossed grid, scope and exclusion reasons, planned attempt IDs and statuses, and anchored study observations with coordinate and reviewed fit. Extract method and definition before assigning fit. Only completed eligible cells with no records are unsupported gap leads. Incompatible-only is incomparable; failed/partially run is incomplete; wholly unrun is unsearched. Excluded cells stay outside the eligible denominator and attempts remain visible in occupied cells. A zero list proves neither completion nor a null effect. See the [attempt replay](bounded-evidence-handoffs.md#map-scope-before-proposing-a-lead).

## Three-channel frontier hold

Keep survey, deep reading and implementation channels separate. A checked channel needs its own anchor; checked implementation also needs a pinned revision. A pinned but pending implementation does not fill the channel. Hold ecosystem-wide synthesis until checks are recorded; checklist completion still does not demonstrate completeness or efficacy. See the [frontier replay](bounded-evidence-handoffs.md#hand-off-a-pending-decision-or-a-held-synthesis).

## Independent minima

Declare strata and minimum independent collections before counting. Reconcile reports with existing dependency groups and unresolved paths. For each report retain ID, source pin, stratum, collection and a locator documenting a break in lineage. Count a shared collection once. Unresolved or conflicting groups contribute no credit; different report IDs and missing overlap declarations are not independence. Keep open minima on the worklist; meeting one does not prove completeness or fitness for another question. See the [independent coverage replay](independent-coverage-and-synthesis-decisions.md#count-independent-coverage-then-audit-missing-comparisons).

## Verified link gaps

Declare nodes, candidate cells, search status and priority first. Link IDs with verified status, lineage and locator; preserve pending links without counting them as verified. Sort gap follow-up by descending priority, then ID. Empty and unsearched is unknown, not a negative finding. Distinguish one verified lineage from pending links; a node with no verified incident edge is isolated in the verified network. See the [coverage audit replay](independent-coverage-and-synthesis-decisions.md#count-independent-coverage-then-audit-missing-comparisons).

## Modifier-aware bridge

For a proposed three-node bridge, retain distinct endpoints and edge IDs; verified legs require study, exact reference and reviewed modifiers. Compare relevant modifiers on both legs (e.g., introductory versus advanced participants). Missing or mismatched values block the indirect comparison despite connectivity. Report supported legs, components and unsupported comparisons separately. Agreement passes only a screen; it neither establishes transitivity nor authorizes an estimate. See the [bridge replay](independent-coverage-and-synthesis-decisions.md#count-independent-coverage-then-audit-missing-comparisons).

## Descriptive stop and population fit

Record incomplete channels and a stopping reason. Compare reviewed pairs descriptively: disconnected sets withhold a network conclusion; connectivity alone never allows pooling and is not validation beyond this comparison. Separately record the target and each anchored population’s actual scope and direct, mismatched or unreviewed fit. Hold rollup if any fit remains unreviewed or no direct entry exists; confirmed mismatches are separate indirect context. First-year and returning workshop leaders are not exchangeable just because they share a label. See the [descriptive replay](coverage-certainty-and-evidence-interpretation.md#coverage-comparison-connectivity-and-population-fit).
