# Audit fictional measurement and reconciliation records

From the checkout root, replay the shared acceptance fixture with `node --test test/research-data-quality-audit/mask-tree-waveform-and-span-reconciliation.test.mjs`. It uses only invented records and does not run a provider, laboratory workflow, external index, or native scientific tool. These are proposed acceptance checks, not observed results. A pass on a fixture does not establish a quality finding on real data.

## Bind records before using measurements

- **Shape masks:** [Exact annotation pin and independent mask overlay](archive-recording-mask-and-snapshot-replays.md#shape-mask-measurements).
- **Archival tree:** [Original root and support-label controls](dataset-compatibility-and-fidelity-audit.md#archived-tree-lineage).
- **Cluster assignments:** See [declared cluster assignment evidence](#declared-cluster-assignment-evidence).
- **Paired manifests:** See [opaque pair manifests](#opaque-pair-manifests).

## Check differences without collapsing distinct failure modes

- **Stored counters:** See [stored counter change](#stored-counter-change).
- **Waveform controls:** [Timestamp, amplitude and separate two-tone controls](pulse-clock-imaging-and-export-reconciliation.md#timestamp-and-spectral-controls).
- **Indexed spans:** [Original-record pin and indexed spans](indexed-track-compatibility-replay.md#original-record-pin-and-indexed-spans). Relate the endpoint and overlapping-pair controls to the union receipt without treating normalization as new evidence.

## Reuse existing checks for matched contracts

- **Snapshot reconciliation:** [Snapshot reconciliation and aggregate gating](archive-recording-mask-and-snapshot-replays.md#snapshot-reconciliation). This replay has separate expected, observed and membership inputs; uncovered expected IDs are a seeded suppression case.
- **Corpus observations:** [Observation triage and override evidence](dataset-compatibility-and-fidelity-audit.md#observation-triage). The fixture retains an invented override and rationale; it is not an actual reviewer decision.
- **Coverage bins:** [Reference and denominator lineage](grid-unit-and-coverage-checks.md#reference-and-denominator-lineage). This replay plants a wrong-ruler pin and distinguishes a measured zero from an unobserved bin.

## Declared cluster assignment evidence

Supply batch, condition, marker values with source IDs, reference ID, and posterior probabilities. `auditLabelEvidence` flags a condition restricted to one of multiple batches. A label is supported in this fixture only if its supplied probability and lead over the next candidate satisfy the declared thresholds. Keep the source markers, probabilities, and alternatives even when no label is assigned. The receipt does not fit a model or certify harmonization.

## Opaque pair manifests

`reconcilePairReceipts` groups opaque entries by pair and verifies their sides, compares the classifier receipt to the declared reference ID, and reports adjacent and total losses from precomputed counts of the same grain. Reconciled counts do not clear manifest or reference findings. No sequence content is inspected.

## Stored counter change

`compareStoredSeries` aligns two retained series by their ordered period IDs. Check the sign of each change independently from the absolute difference in change sizes. Equal direction is not interchangeable magnitude. The tolerance is an absolute allowance in the supplied units; this assumes identical grain, units, and period definitions.
