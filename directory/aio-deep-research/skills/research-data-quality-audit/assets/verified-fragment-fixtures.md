# Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Audit toy captures and matrices before comparison](capture-catalog-and-matrix-audits.md)
- [Synthetic checks for grids, units, and coverage tracks](grid-unit-and-coverage-checks.md)
- [Cleaning decision replays: tray counts and frozen MAD](cleaning-decision-replays.md)
- [Synthetic data integrity replays](archive-recording-mask-and-snapshot-replays.md)
- [Local denominator and schema audit](denominator-schema-and-score-audit.md)
- [Local data-integrity fixture checks](workbook-image-and-jsonl-integrity.md)
- [Check a toy extract without printing rows](toy-extract-contract.md#check-a-toy-extract-without-printing-rows)
- [Audit alignment and eligibility on fictional records](alignment-and-eligibility-audit.md)
- [Audit dataset compatibility and fidelity](dataset-compatibility-and-fidelity-audit.md)
- [Audit compatibility before combining records](study-chunk-and-export-compatibility.md)
- [Audit held records before handoff: checkout replay and method index](data-quality-handoff-replay-index.md)
- [Audit fictional measurement and reconciliation records](measurement-and-reconciliation-audit.md)
- [Toy audit receipts: pulse clock, imaging metadata, and snapshots](pulse-clock-imaging-and-export-reconciliation.md)
- [Local checks for comparability and lineage](format-batch-and-occurrence-lineage.md)
- [Held metadata audit replay](field-card-index-and-versioned-export-replays.md)
- [Toy offset and track compatibility receipt](indexed-track-compatibility-replay.md)
- [Held metadata audit 4](metadata-adapter-replays.md)

## Shared methods

- **Archive, region and timing:** [typed field-loss and tree reconciliation](archive-recording-mask-and-snapshot-replays.md#archival-record-conversion), [JSONL conversion](workbook-image-and-jsonl-integrity.md#fictional-archival-conversion), [shape masks](archive-recording-mask-and-snapshot-replays.md#shape-mask-measurements), [clock and spectral controls](pulse-clock-imaging-and-export-reconciliation.md#timestamp-and-spectral-controls), [snapshot aggregation](archive-recording-mask-and-snapshot-replays.md#snapshot-reconciliation).
- **Grid, offsets and coverage:** [direct grid compatibility](grid-unit-and-coverage-checks.md#grid-compatibility), [reference and denominator](grid-unit-and-coverage-checks.md#reference-and-denominator-lineage), [interval convention and primitive](indexed-track-compatibility-replay.md#half-open-interval-primitive), [decoded offset snapshot comparison](matrix-label-and-offset-snapshot-replays.md#decoded-offset-snapshot-comparison).
- **Comparability and lineage:** [stage denominators](denominator-schema-and-score-audit.md#observation-and-schema-checks), [observed horizon retention](denominator-schema-and-score-audit.md#observed-horizon-retention), [fully observed versioned retention](denominator-schema-and-score-audit.md#fully-observed-versioned-retention), [score alignment](denominator-schema-and-score-audit.md#versioned-score-alignment), [study-label adapters](study-chunk-and-export-compatibility.md#declared-study-label-adapters), [credited intake](format-batch-and-occurrence-lineage.md#credited-occurrence-intake), [export reload](study-chunk-and-export-compatibility.md#disposition-aware-export-reload).
- **Matrices:** [ordered layer fidelity](alignment-and-eligibility-audit.md#ordered-matrix-layer-fidelity) and [read-only diagnostics](capture-catalog-and-matrix-audits.md#read-only-toy-matrix-checks) check different properties.
