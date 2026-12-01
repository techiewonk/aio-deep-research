# Numeric measurement fidelity

Pin the raw inputs, ordered axes and labels, revisions, operation, scales and units before transforming any array. Keep undefined or quarantined results, masks and exclusions explicit. For reference profiles, pin the same preprocessing (including sum normalization on the fixed bins) for each comparison and carry the original record IDs. These checks use invented arrays only; no acquisition, native decoding, identity, chemistry or clinical claim follows.

## Pinned profile score

The fixed three-bin score is `1 − L1 distance / 2`. Preserve profile ID, input revision, supplied predicted or observed status, and unusable bins; even an exact score leaves assignment unresolved.

## Reference ranking and ambiguity

For a separate near tie, retain both library accessions, versions and supplied provenance classes, plus the preprocessing and scoring versions. The lead is below the declared ambiguity margin: the assignment is null. The `observed` and `predicted` tags are fixture labels, not experimental evidence.

## Seeded peak and saturation

Subtract the pinned baseline only from interpretable positions. Mark saturated positions as explicit exclusions and return no peak when all are saturated. This is separate from the generated tied-band control.

## Ordered counter channels

Keep the two labeled counter channels and their raw events alongside the separately marked doubled values. Validate ordered channel labels and expected event cells. Reject swapped labels and swapped values; the method is a known-transform check, not a general permutation detector.

## Calibrated trace window

Record the precise index window, operation, calibration values, unit and raw digest. An uncalibrated trace is uncheckable, not a zero measurement.

## Generated peak controls

Preserve both raw and baseline-subtracted sequences; compare the reference peak index with its declared tolerance. Leave a tied band unassigned. This is separate from the trace window receipt.

## Pinned response and locators

Resolve the event by exact ID; keep its locator and each trace locator in both retained and quarantined rows. Apply the recorded toy scale and offset only on the trace with a pinned response revision. No instrument decoding or external catalog lookup is implied.

## Sample grid and mask

Report each rate or trigger mismatch independently and block features until both are corrected in a supplied revision. Report signed trigger error in samples and seconds on the declared grid. Keep a sample-index ledger for missing and artifact samples; retain window bounds and mask hits with the feature handoff. Only complete unmasked windows yield a toy mean. No clock observation, interpolation or clinical interpretation is implied.
