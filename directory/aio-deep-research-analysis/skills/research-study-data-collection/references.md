# research-study-data-collection references

Worked examples and method guides for the research-study-data-collection skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="telemetry-intake-and-collection-gates"></a>

## Collection checks for fictional study records

This companion applies the owner skill’s approval and revision checks, raw-input freeze, deviation ledger, and scope restriction to five local collection cases. The fixture covers synthetic records only. It was prepared for acceptance replay; no execution, actual approval, elapsed-time measurement, native-tool validation, or participant contact is claimed.

### Event contract

Pin revision `event-r2` and its mock schema owner, `fixture-instrument-steward`. `start` fires on `open-form`; `complete` fires on `commit-form`. `begin` is obsolete and is never counted as `start`. The declared expected-emission list is independent of the observed rows. Compare observed trigger metadata to the pinned trigger rules before counting the affected keys.

Gate each event against the supplied consent tick before inspecting its key or accepting its ID. The receipt reports only an aggregate count for rejected authorization, not the event ID, key, payload, or a copy of the row. Then check revision and taxonomy, deduplicate authorized event IDs (block conflicting reuse), and process by occurrence tick rather than arrival order. Each cohort member is a unique fixture session with a declared consent tick. The denominator is the number of sessions with an eligible start, not the number of client firings. Count at most one completion strictly after that session’s first eligible start. An expected key not emitted is a missing emission, unless the fixture observed its obsolete predecessor or the trigger rule drifted. This is a check of mock declarations, not observation of an instrument running live.

The main scenario expects five cohort sessions, two starts, and one completion (1/2); the ungated legacy start metric counts three. The fixture distinguishes authorization rejection, obsolete taxonomy, a repeated start, and a completion before start. A separate one-session scenario expects one eligible event after authorization rejection and an identical retry. The trigger-drift scenario holds the schema revision fixed, blocks the changed completion rule, and counts the unchanged start once despite its duplicate ID.

### Other collection receipts

- **Mapping ledger:** Pin the mapping revision and identify source and target fields, the declared grains, and the controlled-term domains. Compare the crosswalk against the declared terms and target domain. A repeating visit cannot map to a visit-only target without losing repeat grain; block the affected entry rather than collapsing rows. Receipts contain mapping IDs and reason codes only, not fictional visit values or a standards verdict.
- **Image regions:** For each rectangular region, check that its image revision, source plane, and scale/unit match the supplied image metadata and that its pixel bounds fit. Return calibrated area only for a passing region (`width × height × scale²`). The fixture blocks a changed scale and a missing plane separately; correcting one region does not release the other. This is not a native image service or pixel-intensity measurement.
- **Batch intake:** Pin the schema revision, authorization scope, and consent field. Treat each synthetic batch atomically. SHA-256 chains the pinned contract and ordered accepted records; the caller supplies the accepted prefix again when resuming so its count and digest can be verified. Replaying the prefix rebuilds the in-memory row-ID set but does not count the prefix as newly accepted. Quarantine the first invalid batch by position and reason without emitting its rows; later batches remain unprocessed. A changed accepted prefix blocks resumption. This fixture does not implement durable storage, checkpoint signing, or recovery from a real process failure.
- **Collection scope:** Link an archival first-wave plan to the fixture record by approval reference, protocol revision, instrument revision, operation, and scope. Report the first wave as traceable; do not apply its record to a refresh. A refresh without a matching record remains blocked. The check evaluates record linkage only and has no contact or collection action.

### Acceptance replay

From the checkout root, replay the shared local fixture with `node --test test/research-study-data-collection/scripts/check-telemetry-intake-and-collection-gates.test.mjs`.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Collection checks for fictional study records](#telemetry-intake-and-collection-gates)
