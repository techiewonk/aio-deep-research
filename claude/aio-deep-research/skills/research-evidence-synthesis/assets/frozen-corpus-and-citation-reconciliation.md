# Frozen corpus and citation reconciliation

Set the boundary before summarizing: a dated snapshot, exact work identities and independently held revisions. The examples are fictional and neither corpus membership nor bibliometrics establishes support for a claim.

## Dated corpus bins and held citation counts

Record the capture date, inclusive year window and coverage status by year. Fold only matching metadata for the same ID, retaining both row indices; reject conflicting duplicates. Bin missing years and missing or ambiguous journals as unknown. In the [held-corpus replay](subquestion-trace-and-citation-snapshot.md#reconcile-a-dated-corpus-and-withhold-incompatible-comparisons), six works reconcile to six in each view, one unknown in each; unavailable 2021 and unqueried 2024 are not observed zeros. Coverage of references is separate from year coverage. The checkout replay also witnesses a sibling projection: C1 and C2 share R1 and R2; a repeat C1 → R1 keeps both locators but the co-citation weight is two distinct citing works. That witness is not a synthesis-only calculation.

For an h-index comparison, record capture date or unknown, provider, inclusion policy, declared coverage and nonnegative integer counts, deduplicated to one per included work. The journal-only h=3 and journal-plus-proceedings h=2 are not comparable across policies. Counts of 8, 4, 3 and 1 yield h=3, but the undated partial comparator is withheld. The replay requires the same provider and inclusion policy, complete coverage, and an equal known capture date for both snapshots. Withhold the comparison as `different-capture-dates` when two known dates differ. Matching declared scope does not establish data quality or authorize author ranking. The table and count checks do not verify the independent source pins.

## Cutoff-bound citation admission

Freeze the cutoff, held title catalog and indexed exports with exact work IDs, publication dates and revision pins. Hold post-cutoff records and revision disputes between indexes out of the pool. Exact and fuzzy title suggestions are import-local leads, never admissions. Verify each proposed citation against both the pool pin and that work’s revision; passage support is a separate judgment. See the [cutoff replay](frozen-corpus-adjudication-and-survey-appendix.md#freeze-the-corpus-and-the-rendered-evidence).

## Dated affiliations and citation coverage

Add anchored author–affiliation records with inclusive start and end years without rewriting earlier work under a later affiliation. Apply the duplicate rules above and record citation coverage (`complete`, `partial`, `unknown`) separately from whether works are accounted for. Use the held-count comparison gate rather than interpreting complete work rows as complete citations. See the [affiliation replay](anchored-claims-measurements-and-coverage-receipts.md#keep-provenance-separate-from-verification).
