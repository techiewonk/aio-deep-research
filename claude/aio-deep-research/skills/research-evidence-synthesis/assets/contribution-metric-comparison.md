# Contribution metric comparison

## Field-level contribution provenance

A repeated score name is not a valid comparison. For each contribution preserve its ID and each field (`metric`, `definition`, `unit`, `cohort`, `dataset`, `split`, `value`, `externalValidation`) with an individual source, revision and locator. Match exact reviewed dataset and split IDs. A shared split cannot demonstrate independent validation: record validation as `null` unless a separate held dataset ID and its anchor are supplied. Keep both records and withhold ranking or pooling for differences or shared lineage. No difference flagged is not a ranking decision. See the [field-level replay](bounded-evidence-handoffs.md#compare-metrics-investigate-heterogeneity-separately).

## Published benchmark access addendum

Keep the baseline register checks independent: pin task, metric/unit, version, split, result source and run conditions, including training label access. Then check two separately declared fields (`used` or `not-used`): test instances entering training (`trainingTestNodes`) and target labels entering validation (`targetValidationLabels`). For example, a test instance may be used unlabeled in training, while target labels may be used for selection even when fitting did not see them. A difference blocks direct comparison; incomplete access leaves it unresolved. A match here does not compare scores or replace baseline review. See the [benchmark access replay](anchored-claims-measurements-and-coverage-receipts.md#distinguish-disagreement-from-a-comparison-gap) for the optional checkout register pointer; this addendum does not require a sibling skill.
