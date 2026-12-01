# Synthetic slide-tile lineage audit

Use this R24 replay to account for every candidate window before preparing a slide-level handoff. The example contains two fictional pyramids made of character grids and invented integer scores. It does not load real images or use a native slide reader.

From the repository root, run `node --test test/research-data-preparation/scripts/check-toy-slide-pyramid-tile-lineage.test.mjs`.

1. **Bind the inputs.** Keep the pyramid catalog, candidate plan and submitted tile ledger in a JSON snapshot. Use `check-toy-slide-pyramid-tile-lineage.mjs` to audit the snapshot; the receipt reuses the skill's SHA-256 helper to bind the exact UTF-8 bytes. Join by candidate ID, never by row position. Reject missing or duplicate IDs. The plan identifies the expected slide, level and window independently of the submitted tile row.
2. **Map the window and check the mask.** A box is `[x, y, width, height]` in pixels from the top-left corner, with exclusive right and bottom edges. For these integer-ratio levels, multiply all four values by the level's downsample to get the level-zero box. Multiply the level-zero nanometres per pixel by the same ratio to get the expected scale at the submitted level. Bounds are checked before indexing the mask. A window with `A` is excluded as an artifact; otherwise it needs at least one `T` to pass, and an all-`.` window is recorded as blank. Keep observed and expected slide, level and scale alongside rejection reasons.
3. **Check split proposals before filtering mismatches.** Among tiles that pass lineage and mask checks, group submitted splits by slide and by fictional subject. Report the conflicting tile IDs and splits at each level. Require the catalog's split assignments to agree for all slides from the same subject. Exclude otherwise eligible tiles whose submitted split disagrees with the pinned assignment; do not silently relabel them.
4. **Aggregate only retained IDs.** Return each slide's contributing IDs, count, score sum and mean, with a null mean when none remain. This is a mean over tiles, not over distinct covered pixels: overlapping windows can be valid, and each retained ID contributes once. The existing non-overlapping grid reassembly check is not applicable to this aggregate.

The shared fixture reloads the JSON snapshot and checks fixed expected IDs, boxes, scales, exclusion reasons and aggregates. A variation isolates subject leakage across two slides even when neither slide has an internal split conflict. These checks exercise the declared toy mask, scale and split policy only. They do not establish that input labels are correct, that a split is approved, or that a real dataset is free of leakage.

## Numeric tile reassembly

Pin coordinates, axis order, channel order, scale, and selection before reassembly. Check coverage and compare the result against an independent synthetic mask and index grid. Matching dimensions alone cannot clear a transposed payload, swapped metadata, shifted tile, or incorrect scale.

This is a non-overlapping numeric-grid case. The synthetic pyramid audit above does not validate numeric channel payloads, and reassembly is not applicable to the retained-only aggregate over overlapping windows.

## Two-grid snapshot control

A separate serialized two-grid replay checks the tile IDs, level-zero boxes and pixel scales with the lineage and mask rules above. Reject wrong-grid or wrong-scale mask sidecars and recompute counts, sums and means only from retained records. Original and consolidated assertions stay separate from the pyramid split-leakage controls. No native slide format or clinical evidence is involved.
