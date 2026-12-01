# Offline data preparation receipts

Use these examples when a prepared-data handoff needs to show how values, axes, and exclusions survived a transformation. They extend the skill's raw-data, join-count, and digest checks without replacing them. The examples use fictional records and generated numbers only.

From the repository root, run `node --test test/research-data-preparation/codebook-matrix-and-semantic-round-trip.test.mjs`. The fixture uses local, in-memory data and Node's standard library. It is a replay of the checks below, not evidence about an external dataset or tool.

## Table and availability checks

- **Codebook and attrition.** [JSON and JSON Lines pins](keyed-codebook-export.md#json-and-json-lines-pins).
- **As-of availability.** [Reported date and side totals](filing-fact-comparability.md#reported-date-and-side-totals).
- **Import round trip.** [JSON semantic round trip](codebook-matrix-and-semantic-round-trip.md#json-semantic-round-trip).
- **Sample-to-matrix lineage.** [Classroom manifest control](sample-matrix-lineage.md#classroom-manifest-control).

## Axis and measurement checks

- **Normalization.** [Normalization axes](sample-matrix-lineage.md#normalization-axes).
- **Nested records.** [Nested record dispositions](sample-matrix-lineage.md#nested-record-dispositions).
- **Numeric traces.** [Calibrated trace window](numeric-measurement-fidelity.md#calibrated-trace-window) and [Generated peak controls](numeric-measurement-fidelity.md#generated-peak-controls).
- **Tile lineage.** [Numeric tile reassembly](toy-slide-pyramid-tile-lineage.md#numeric-tile-reassembly).

If a required reference, revision, or semantic declaration is missing, keep the affected finding open. A digest identifies the bytes replayed; it does not establish approval, origin, scientific support, or suitability for a real application.

## JSON semantic round trip

Keep distinct missing tags and category labels in the schema and values in the export. Refuse numeric comparisons involving a missing tag. Encode valid dates as integer days from the declared UTC date origin; record invalid dates as rejected, not coerced. Match the requested weight type to the declared type before export; a sampling weight is not a frequency weight. This is a JSON fixture, not proof of native format interoperability.
