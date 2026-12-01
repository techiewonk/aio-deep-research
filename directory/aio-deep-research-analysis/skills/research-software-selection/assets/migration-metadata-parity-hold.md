# Migration hold on metadata mismatch

Use this local replay when a replacement reproduces the headline numbers but might change what they mean. Declare the required statistics and metadata before reviewing the runs. Keep the original output bytes and active-study version pin separate from the candidate output. A failed check holds cutover; even complete parity only makes the candidate eligible for review.

## Pinned toy comparison

Both toy revisions use the UTF-8 input `[1,3,5]` with no trailing newline. The required statistics are the observation count and arithmetic mean, compared exactly (zero tolerance). Both runs must satisfy the declared metadata contract: `measure: elapsed-time`, `unit: seconds`, and `inputSha256` equal to the input digest below. Matching metadata values do not establish parity if both violate the contract. The replacement reports `minutes` without converting the values.

| Run | Version | Count | Mean | Unit |
|---|---|---:|---:|---|
| Original | `toy-old-v1` | 3 | 3 | `seconds` |
| Candidate | `toy-new-v2` | 3 | 3 | `minutes` |

| Evidence | SHA-256 |
|---|---|
| Input | `cfc87d00440d503b95b27223bdd7c42be2f142aba4da12e534f051c68b843b13` |
| Original output | `41fb772f357bab19b6b4e3b8c4d6057b448372290861616cdc283f2b183f5be5` |
| Candidate output | `d847f2333506d2d5a9020854ae1988e34336c40da217d2ddbccdaff22b425963` |

**Decision: hold.** The statistics match, but the unit fails the metadata contract. Keep `toy-study` on `toy-old-v1` with the original output digest above; retain the candidate separately for diagnosis. Neither output is overwritten.

**Rollback proposal (not executed).** The toy study maintainer owns the hold and the rollback. No rollback is needed while the study remains on its original pin. If a later authorized switch fails, restore the original version and output reference and verify the original output digest before resuming. To reconsider the hold, the maintainer must rerun the corrected candidate against the pinned input, verify both statistics and required metadata, and obtain separate cutover approval. This fixture assigns no real owner and moves no data.

## Replay locally

From the repository root, run `node --test test/research-software-selection/migration-metadata-parity-hold.test.mjs`. The test uses only built-in Node modules and in-memory synthetic outputs. It checks the unit mismatch, missing metadata, matching metadata without authorization, and altered original bytes. It does not exercise a live adapter, switch a study, or rehearse an actual rollback.

For what a review-only parity receipt can support after this check, see the separate [staged migration example](software-selection-readiness-and-reference-fixtures.md#staged-migration).
