# Participant folds and subgroup support

Group repeat records by participant before splitting. Audit arm support independently of participant leakage: passing either gate does not clear the other. Record both dispositions and withhold affected predictions, effects and uncertainty. These toy examples do not identify effects or confirm heterogeneity.

## Participant held-out predictions

Fit simple subgroup arm means and arm fractions using only participants in the other fold; average repeated measurements within participant first on the training side. Retain each held-out prediction with its fold and training IDs. The subgroup missing one arm receives no predictions. Without independent confirmation, label supported subgroup work exploratory; the fixture makes no causal effect or confirmed heterogeneity claim. See also [Overlap and leakage are independent](participant-fold-and-subgroup-support.md#overlap-and-leakage-are-independent) for the separate overlap/leakage acceptance controls.

## Overlap and leakage are independent

Demand minimum toy support of two rows per arm in each subgroup. Independently check that each known ID is held out once and is never used to train its own fold. The `south` subgroup is unsupported with or without leakage. Duplicating `A0` in the second holdout also makes it train/test overlap and blocks the otherwise supported `north` subgroup. Both affected effects and intervals are absent; passing these gates is not a fit or evidence of identification. The [result-handoff check](measurement-and-estimate-export-gates.md#comparison-support-and-result-handoff) uses the participant prediction logic above and reports missing overlap and cross-fold leakage together when both occur. A clean nuisance prediction is exploratory, not an effect estimate.
