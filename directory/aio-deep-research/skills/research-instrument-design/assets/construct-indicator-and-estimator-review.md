# Synthetic instrument review fixture v1

This R16 companion to [research instrument design](../SKILL.md) uses fictional cards, not participants or real research decisions. From the repository root:

```sh
node --test test/research-instrument-design/scripts/check-construct-indicator-and-estimator-review.test.mjs
```

The bundle checker exports local review functions; it does not load providers, collect contact details, or execute any suggested action. Read the observed case results, not just the proposed rule.

## Construct and indicator review

- **Scoring (`06f44fe1`):** On the 1–3 scale, `lost` reverses via `4 − raw` (routine case: `1 → 3`). In `backup-only`, the unanswered `lost` item stays null. `color` has no facet and is not scored. Do not compare common totals: an applicable answer is missing and the fixture does not support a common retention/recovery scale. `stored` and `lost` proxy presence after reload, not access via backup. Check primary-path availability separately before interpreting either facet.
- **Axis review (`65538c64`):** The pairwise matrix compares shared and exclusive cases. `retention` and `persistence` coincide in the fixture. Folding the latter into the former preserves a separate `recovery` axis for `backup-only`; dropping recovery or folding it into retention fails the coverage check against `routine`.
- **Relationship (`78ac6d7b`):** The proposed outcome is retained cards (cards); the exposure is review duration (minutes). The exposure is recorded at hour 7 or 9 against an outcome at hour 8. Only hour 7 establishes fixture precedence. The proposed model includes a review-duration × queue-type interaction; no model was fitted. Exchangeability, consistency and positivity are separate, unassessed assumptions.
- **Facet boundaries (`c4e55ebd`):** Trace all items to the parent construct through named facets. `retention` and `persistence` describe presence after reload without requiring link reachability. The boundary case `backup-only` is not present after reload on the primary path but is reachable via backup, which distinguishes recovery. `color` remains an orphan.
- **Shared observation:** The scoring, missingness and orphan checks run alongside the aggregate blocker and the retained rare case. A permissible fixture merge is not evidence of dimensionality, validity or comparability.

## Estimator and assessment review

- **Area estimator (`ec12844a`):** Normalize m or cm to metres and multiply by the fixed 0.5 m width. Assume a rectangular strip with no gaps or overlap. The supported length is 0–10 m inclusive. Both 2 m and 200 cm give 1 m²; a negative value returns `not applicable` with a range reason and no estimate.
- **Unsupported routing (`0e38d47d`):** The draft would exclude cards at or above a score of two. Withhold exclusion: the threshold has no validation for that use. Use notes only in the revised fixture policy.
- **Distinct actions (`5fbf8cf9`):** A score is the number of passed checks among three Boolean answers. Score 1 gets a note about failed checks; score 2 gets a boundary note; score 3 gets an all-passed note. Each is a separate annotation, not a routing decision. Incomplete answers have no score, category or action.
- **Boundary rationale (`e1d1beed`):** Two of three was chosen to test the exact tie, not to select a real action. The test covers one below, exactly at, one above, and missing data. The action table exposes both the proposed exclusion and the revised annotation; missing data never enter a band.

No human evidence, instrument validity, causal conclusion, pilot authorization, clinical validity or native tool use is established here. Those observations are outside this fixture.

