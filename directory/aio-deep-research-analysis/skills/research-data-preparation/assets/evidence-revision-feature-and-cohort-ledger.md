# Offline evidence revision ledger

From the repository root, run `node --test test/research-data-preparation/scripts/check-evidence-revision-feature-and-cohort-ledger.test.mjs`. The [checker](../scripts/check-evidence-revision-feature-and-cohort-ledger.mjs) uses one invented snapshot. The tests check the original scenarios separately from the consolidated requirements. Accession-like labels, cohort labels, and measurements are fictional; the fixture contains no sequences or data about people.

## Revision conflicts

Preserve all conflicting revisions and their dispositions without selecting a consensus.

**Independent evidence ledger.** `revisionLedger(snapshotRevision, revisions)` retains each accession, submitter, revision, grade, caveat, and disposition. It lists the distinct submitted grades when they disagree for the same accession. It does not choose a grade. Missing score versions and unresolved assemblies get separate row-level flags, even when both occur in one row. Duplicate accession/submitter/revision keys are rejected. Recommendations and diagnostic classifications are not output fields. The input digest identifies the UTF-8 JSON serialization of `{ snapshotRevision, revisions }`, not the authority of its inputs.

**Separate offline metadata-integrity replay.** The original and consolidated tests keep the two mock revisions and their review statuses. A disagreement stays unresolved; missing score version and an assembly-pin mismatch are reported separately. Neither checker establishes consensus, provider or release authority, or actual assembly resolution.

## Feature evidence and cohort totals

- **Feature evidence.** `compareFeatureEvidence(expression, association)` keeps the numeric bins and curated association in distinct rows, even if their supplied feature IDs match. A missing or mismatched release blocks pairing. A matching release permits a pair without merging the records or inferring any relationship. Study, trait, and ancestry are copied as scope labels, not interpreted. A missing summary-statistics file yields `fullCoverage: false`; a supplied file label is not checked and leaves `fullCoverage: null`.
- **Cohort totals.** `compareCohorts(left, right)` does not pair a shared display label across different releases or build labels. In the fixture, the counts 3 of 12 and 4 of 32 stay in separate rows, alongside fractions 0.25 and 0.125. A zero denominator has no frequency. Counts must be nonnegative safe integers and cannot exceed their denominator.

This replay checks local metadata integrity only. It does not access a provider, verify publication or submitter authority, validate external files, translate builds or identifiers, or establish real-world coverage.

## Keyed numeric feature export

For already tabulated numerical features, check file/source-to-sample identities against a separate manifest. Collision and swapped-label examples both block export, but only the first repeats a sample ID. Use distinct source IDs and retain feature ID, sample ID, source digest, the mass-axis field and its toy unit, raw retention and unit, normalized seconds, and confidence label through JSON serialization. This is a check on in-memory toy source-file records and export metadata, not instrument acquisition, a native file-format reader, or chemical processing.

This control concerns keyed export, not the separate release-pairing contract above. The focused checkout selector reuses the same case.
