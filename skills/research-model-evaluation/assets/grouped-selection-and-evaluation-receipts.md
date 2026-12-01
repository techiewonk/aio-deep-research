# Offline evaluation receipts

From the checkout root, run `node --test test/research-model-evaluation/grouped-selection-and-evaluation-receipts.test.mjs`. The shared fixture uses invented inputs and exercises both rejected and corrected receipts. It does not run a provider model, access external data, or authorize any external action.

## Grouped selection and preprocessing

Pin ordered sample IDs before pairing features and outcomes. Divide by whole groups: each outer group is held out, and each inner validation group is withheld from the scaling, category encoding, supervised ranking and coefficient fit for that inner fold. Reject a fit receipt with outer-fold membership, a global scaler, group overlap, a permuted label vector or a predictor derived from the outcome. Association alone does not establish leakage. Encode unseen categories as all zeros in the categorical block and count them separately.

Record the inner Brier error curve (mean squared probability error) and select feature count and penalty from that curve only. Use lower feature count and then lower penalty to break exact ties. Refit on outer training only; tie the ranking, coefficient table and held-out predictions to the same run ID and report selection stability as the outer runs selecting each feature. Leave the held-out Brier score separate from tuning. The fixed-step logistic exercise offers an L1 fit and a ridge-only fit; ridge coefficients are nonsparse by design, and truncating the ranking is a separate operation. This is not an SVM-RFE implementation, an optimizer convergence check or external validation.

## Other receipt checks

- **Model card–datasheet pair:** a mismatched revision belongs to the card field that points at the dataset; a missing reuse term belongs to the datasheet. Block the pair until both are addressed. A complete pair is not a license or an authorization check.
- **Activation intervention:** hash the frozen toy layer and reject a stale digest; pin the same layer and token for the patch and sham. Report raw proxy and downstream values and their deltas from the common baseline. A proxy shift with no downstream shift does not establish a general mechanism.
- **Simulation-only policy scoring:** reject action-scale drift before scoring frozen moves on a three-cell grid. Report successes and trials for each task separately. There is no hardware interface or actuation.
- **Spatial holdout:** check both duplicated locations and block overlap across split sides, and require exact predictor-cell coordinates. On aligned held-out cells, report toy accuracy and identify cells whose predicted class changes under an alternate scenario. Do not extrapolate from this example.
- **Ordering sensitivity:** verify ordered layer IDs, compute orderings from two roots on an invented line, and count the pairwise reversals. Do not interpret a root-sensitive order as direction or fate.
- **Cohort prediction:** reject a stale feature-cache revision, split entity overlap and predictors unavailable at the prediction cutoff before recomputing held-out Brier error and bin summaries. The fixture uses workshop records rather than clinical data and does not establish calibration in a population.

## Open conformance check

The benchmark-specific label schema and prescribed aggregate and denominator are not pinned here. Generic multilabel F1 is not a substitute for a benchmark scorer conformance check.
