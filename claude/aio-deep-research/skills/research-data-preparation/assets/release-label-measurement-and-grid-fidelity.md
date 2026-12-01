# Held metadata replay: data preparation

From the checkout root, run:

```sh
node --test test/research-data-preparation/release-label-measurement-and-grid-fidelity.test.mjs
```

This replay uses only fixed fictional labels, numerical arrays and offsets. The original and consolidated criteria have separate test cases. An analogue does not satisfy a domain-specific original criterion.

| Unit | Local check | Boundary |
| --- | --- | --- |
| `S-b05451639b5bcd49` | [Release-label count reconciliation](release-label-measurement-and-grid-fidelity.md#release-label-count-reconciliation) | The original remains open: the fixture contains no plant reference counts, transcript mappings or gene totals. |
| `S-27570884fec824e4` | [Qualified measurements](projected-overlay-and-data-comparability.md#qualified-measurements) | The original remains open: no food-enzyme observations or pH metadata are used. |
| `S-193b70be0d6b941b` | [Projected point map binding](calibrated-coordinate-alignment.md#projected-point-map-binding) | The grid and scale are fixture definitions, not native CRS definitions. The neighborhood diagnostic is descriptive, not an independence test. |
| `S-f357fb09daabcbb4` | [Lossy JSON conversion](toy-periodic-grid-fidelity.md#lossy-json-conversion) | This is a one-site, unit-metric check, not native structure conversion, universal symmetry analysis or physical equivalence. |

The checks make no external calls and require no source data, provider access, or authorization claims. Digests identify the exact serialized fixture inputs or output bytes named by a receipt; they do not attest to provenance or approval.

## Release-label count reconciliation

Sum uniquely mapped label counts by column, retain both candidate labels and the unallocated counts, and reject a mismatched release in either input.

This generic table does not close a real reference criterion; original and consolidated criteria remain separately tested.
