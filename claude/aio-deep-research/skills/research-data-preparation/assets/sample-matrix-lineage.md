# Sample and matrix lineage

Bind matrix records by sample or row ID, not by position, and validate the study and platform versions against the pinned manifest. Keep orphans and mismatches separate from verified links. Preserve axis order where it is part of the schema, and use the denominator for the unit being summarized. These are local, fictional controls, not live identifier resolution, native matrix workflows, model inference or evidence about people.

## Sensor sample join

Match each matrix sample to the study export and check the study revision, platform ID and platform release. In a benchtop sensor fixture, two rows link, one is orphaned, and one cites an older meter release. Correcting the release and removing the orphan reconciles all three listed samples. This is not a provider adapter.

## Ordered annotation IDs

Retain the matrix digest and compare IDs in order, even when both sets of IDs match. Report the reversed positions. A contrast computed from the same toy grouping is exploratory; a different grouping ID alone does not establish independence. No native matrix workflow or independent inference is verified.

The offline metadata replay checks the original and consolidated assertions separately.

## Classroom manifest control

Reuse the [sensor join contract](sample-matrix-lineage.md#sensor-sample-join), not its fixture outputs. The separate classroom manifest tests an orphan and stale study revision; keep issue rows separate and do not resolve provider identifiers.

## Normalization axes

Declare the axis and method. This fixture divides rows by their sums and uses min–max scaling on columns. Retain paired raw and normalized summaries; keep a zero-sum row or constant column undefined, with a reason, instead of writing zeros.

Undefined results are distinct from filtering a raw record: keep the source and report the unavailable normalized summaries as null, not zero.

## Nested record dispositions

Preserve the raw matrix, ordered row/group bindings, and field IDs. Keep dispositions for rows and fields even when they are excluded. The retained records have deterministic toy memberships; an ambiguous label stays tentative. Check row-to-group bindings against the pinned list and reject a row-level denominator when the question is at group level. A count of retained groups is not an inference result.

## Keyed group denominators

For nested tabular data, keep original counts keyed by row ID, join metadata by that ID, and compare the resulting row-to-group links with the pinned metadata. Reordering metadata rows is not an error, but attaching those labels by position can corrupt the links. Report every filter disposition and count exclusions by batch. Retain the seed and thresholds used for grouping and compare assignment keyed by row ID across versions. Block row denominators for group-level summaries. The replay uses fictional classroom groups and a seeded toy grouping rule, not a single-cell analysis package.

The checkpoint keeps the exact raw values and flags sensitivity to the seeded threshold by row ID. This is a separate control from the nested matrix replay.

## Series-only and label controls

Record the term, series-only filter and fixture date. Reuse [the sample-matrix join contract](sample-matrix-lineage.md#sensor-sample-join) for keyed sample, series and platform revisions. Then validate the label; the replay rejects a cross-platform swap with a bad label and independently rejects a bad label on the correct platform.

The focused checkout selector reuses this same case; do not count it as additional evidence or a live lookup.

## Expected label coverage

Match distinct expected labels against supplied columns. The denominator is the number of expected labels; extra columns do not increase coverage. Below the declared floor, retain the original predictions for audit but release none. Equality with the floor does not trigger abstention.

This strictly-below-floor rule is a release gate on fictional recorded labels, not inference or performance evidence; original and consolidated assertions are separate.
