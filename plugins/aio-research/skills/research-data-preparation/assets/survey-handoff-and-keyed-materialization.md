# Survey handoff and keyed materialization

From the repository root, run `node --test test/research-data-preparation/scripts/check-survey-handoff-and-keyed-materialization.test.mjs`. The fixture uses invented school and administrative records and generic numeric tables. The values below are expected outcomes, not a report of an acceptance run. None is evidence about real people, external tools, approvals, scientific claims, or production performance.

## Survey crosswalk and scoring handoff

- [Release-qualified item crosswalk](survey-scoring-handoff.md#release-qualified-item-crosswalk): descriptive rates only, not design-adjusted inference.
- Reuse the [fixed reverse-score and reliability example](../../research-instrument-design/assets/scoring-invariance-and-screener-routing.md). The handoff adds a distinct flag on `p7`, which the baseline can score but does not include in the complete-case reliability calculation. `p8` remains excluded for too few answered items. The sample table therefore reconciles 8 presented, 6 scored and 2 excluded; the reliability denominator independently contains 6. Bind the sample table and reliability receipt to the questionnaire definition, scoring rules, scored input and explicit exclusions. Reconstruct expected fields from the current input, and reject stale hashes or counts rather than patching a published table. A digest is not an approval or proof of response validity.

## Partition parity and the separate cap check

[Administrative parity control](partitioned-join-parity-and-rss.md#administrative-parity-control); see the separate [isolated opt-in replay](partitioned-join-parity-and-rss.md#offline-repository-check) for the larger-than-cap check. Neither is a production benchmark.

## Numeric reference and feature lineage

[Reference ranking and ambiguity](numeric-measurement-fidelity.md#reference-ranking-and-ambiguity) and [Keyed numeric feature export](evidence-revision-feature-and-cohort-ledger.md#keyed-numeric-feature-export). Neither validates instrumentation or experimental identity.

## Scope kept open

- `S-b05451639b5bcd49`: no plant reference reconciliation is shown; generic tables do not establish transcript/gene mapping or release compatibility.
- `S-b49cb70425bbcfc4` (`50267ca1`): the numeric ranking does not show paired predicted and experimental spectra for a metabolite.
- `S-f357fb09daabcbb4` (both criteria): no native crystal conversion, occupancy fidelity, or tolerance-sensitive symmetry evidence is supplied. Generic row equality is not proof of structural equivalence.

No upstream bodies were used.
