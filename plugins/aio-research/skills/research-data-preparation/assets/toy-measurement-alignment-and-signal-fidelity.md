# Verify toy measurement alignment and signal fidelity

Use the data-preparation skill’s raw-data and versioned-transformation rules. This replay adds checks for alignment before comparison and for preserving uncertainty after scoring. All inputs are invented numeric records. From the repository root, run:

```text
node --test test/research-data-preparation/scripts/check-toy-signal-peak-fidelity.test.mjs
```

## Coordinate and time provenance

[Frame, epoch, and time basis](calibrated-coordinate-alignment.md#frame-epoch-and-time-basis) and [Linear WCS control](calibrated-coordinate-alignment.md#linear-wcs-control). Neither validates time-scale conversion or general FITS support.

## Profile scoring and peak fidelity

[Pinned profile score](numeric-measurement-fidelity.md#pinned-profile-score) and [Seeded peak and saturation](numeric-measurement-fidelity.md#seeded-peak-and-saturation). No real identity, instrument or spectrum is validated.

## Existing and open checks

See the [existing opt-in bounded-memory check](partitioned-join-parity-and-rss.md#offline-repository-check) for the checkout command and scratch requirements. Null-versus-NaN handling in the same measured run remains open.

Chemical structure equivalence, descriptors and depictions, and conversion fidelity remain open: molecular records and chemistry-specific tooling are outside this generic quantitative fixture's scope. No emulated molecular evidence is substituted.
