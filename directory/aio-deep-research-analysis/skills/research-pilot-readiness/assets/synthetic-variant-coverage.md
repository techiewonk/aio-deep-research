# Synthetic variant coverage

## Fixed items and null responses

`summarizeSyntheticVariants` reports coverage against the same item set for each simulated variant. Record unanswered items explicitly as `null`. Simulation adds zero to the participant sample and zero to evidence synthesis. Do not use it to replace a participant record or impute a missing response.

The fictional `card` and `list` variants use `location` and `session`: each reports `Room A` for location and `null` for session, so each answers 1/2. Reject a purported participant-provenance record in this synthetic comparison.
