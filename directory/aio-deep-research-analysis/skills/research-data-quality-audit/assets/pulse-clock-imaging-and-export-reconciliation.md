# Toy audit receipts: pulse clock, imaging metadata, and snapshots

Use these local checks for fictional records only. They exercise three distinct pre-inference gates from the data quality audit. They neither read source datasets nor establish clinical validity, instrument calibration, or the cause of a discrepancy.

## Pulse clock

Call `auditPulseClock` from `scripts/check-pulse-clock-imaging-and-export-reconciliation.mjs` with `tickMs` from the independent toy clock, `declaredHz` from the simulated header, ordered binary `samples` (`atMs`, `level`), and point `events` (`id`, `atMs`). Reject duplicate, backward, and off-grid sample times. A jump of more than one tick starts a new segment. Check the header against the clock only if an intact adjacent pair is observed. Events on segment endpoints belong to the segment; events strictly between segments are in a gap, and events beyond the recorded range are outside. The rate uses intervals between isolated impulses within each segment, in Hz; fewer than two pulses yields no estimate. This does not detect peaks in arbitrary analog data or correct timestamps.

### Timestamp and spectral controls

`waveformReceipt` reconciles the declared sampling rate against the annotated millisecond clock, checks time and amplitude at event ticks, and flags a gap before calculating features. Pulse rate uses elapsed time between verified events within each segment. A separate two-tone control checks amplitudes and frequencies in native DFT bins per segment. Do not bridge gaps, resample, filter, or infer timing from a live device.

## Imaging metadata

Call `auditImageMetadata` with a common `space`, a `preprocessingRevision`, a maximum inclusive `maxReferenceLagDays`, and toy scan rows. Each row has a distinct scan `id`, a `subject`, a `split`, an `acquisitionDay`, a `referenceDay`, and the derived output's space and revision. Group by subject before checking splits; a subject in multiple splits blocks validation. Measure reference lag from that scan's acquisition day, not a shared study date. Missing, premature, or late references also block validation. Keep exact provenance failures by scan and field: reject missing or incompatible space/revision for comparison, and do not infer a registration or replace a missing revision. These are gates for the submitted batch, not proof that the study has sufficient validation coverage. No images or identifying fields are needed.

## Reconcile two exports, then check aggregate coverage separately

### Pinned export discrepancies

`reconcileExports` takes two pinned UTF-8 JSON row arrays as `{ bytes, sha256 }`. Capture each hash at the time of the fixture export and compare it with the bytes held for review. Rows carry the same normalized opaque `id` convention and the fields `inScope`, `effectiveDay`, and `value`. Over the union of IDs, assign one disposition in this order: scope (either present row explicitly out of scope), missing (one side absent), unexplained (unequal values), timing (equal values, unequal effective days), matched (otherwise). A timing flag records a date difference, not evidence that timing caused a value difference. The receipt includes each ID's presence and independent input and union totals; duplicate IDs or invalid pins prevent a receipt.

For the on-time aggregate, see [the snapshot reconciliation rule](archive-recording-mask-and-snapshot-replays.md#snapshot-reconciliation). Keep the independently pinned expected IDs and cutoff, observations, and cohort membership/window records in this combined fixture. The discrepancy ledger itself is not an observation or a coverage attestation.

## Shared acceptance fixture

From the checkout root, run `node --test test/research-data-quality-audit/pulse-clock-imaging-and-export-reconciliation.test.mjs`. The fixture covers the four units of `F-4683e6c0d3f66daa` together; it uses toy impulses, scan metadata, and export rows. Replay is pending. This is a checkout-only fixture. See [pulse clock](#pulse-clock), [imaging metadata](#imaging-metadata), [pinned export discrepancies](#pinned-export-discrepancies), and [on-time aggregation](archive-recording-mask-and-snapshot-replays.md#snapshot-reconciliation).
