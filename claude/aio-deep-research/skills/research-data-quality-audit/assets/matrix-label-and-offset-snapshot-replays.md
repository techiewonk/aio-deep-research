# Fictional metadata integrity replay

From the checkout root, run the bounded replay with Node's built-in test runner:

```sh
node --test test/research-data-quality-audit/matrix-layer-and-offset-snapshot-comparisons.test.mjs
```

The replay uses only invented exercise-sheet labels, two numeric layers, and card IDs with zero-based offsets. It reads no upstream files and makes no network or provider calls.

- **Ordered matrix labels and layers.** [Ordered matrix layer fidelity](alignment-and-eligibility-audit.md#ordered-matrix-layer-fidelity). Original JSON and consolidated selection checks are separate; native H5AD and backed slicing remain open.

## Decoded offset snapshot comparison

`compareOffsetSnapshots` takes two decoded `{ width, rows }` snapshots with 1–32 rows and a shared width of 1–256 positions. Each row has a unique fictional `card-` ID and sorted, unique, in-range offsets. It compares by ID, not row order, and counts missing IDs, added IDs, and shared IDs whose offset lists differ (`shifted`). A replacement can hide a missing ID in the total. The original analogue checks the combined defect in two parsed JSON payloads; the separate consolidated check isolates each defect and includes a reorder-only control. The original two-file alignment load is not exercised and remains open. This checker does not parse alignment files or inspect content behind the metadata.
