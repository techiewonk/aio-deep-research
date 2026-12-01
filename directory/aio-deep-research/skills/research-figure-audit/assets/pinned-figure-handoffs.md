# Check pinned figure handoffs

Use these offline checks alongside the figure identity, final-size and rights audits. The examples use fictional records. A structural match is not a render observation, an approval, or evidence of scientific support.

## Replay from the source checkout

```text
node --test test/research-figure-audit/scripts/check-pinned-figure-handoffs.test.mjs
```

The fixture uses only the Node standard library. `scripts/check-pinned-figure-handoffs.mjs` exports the in-memory checks below; each pinned input is `{ bytes: Buffer, sha256 }` and the expected pins must come from the intended handoff, not be regenerated from whatever files happen to be present. The helpers consume bounded, prepared records, not arbitrary external documents.

| Handoff | What to retain and what blocks |
| --- | --- |
| Extracted figure provenance | Pin the source page list, the intermediary receipt, and each extracted image. The receipt records the source digest and, for each extract, its 1-based page, slide ID and image digest. Match all three locators (in the fixture: pages 2, 4 and 5). A source edit stales the entire intermediary even if the extracted bytes did not change; re-extract from the new source and rebuild the receipt. The fixture extracts embedded SVG strings from a synthetic page list, not from a native presentation or TeX. |
| Label repair | Pin the exact block export and its authoritative label map. Match the stable block ID and exact garbled text before applying an unambiguous replacement. A repair log preserves the before/after text and the block ID; unmapped or ambiguous blocks remain unchanged and open. This prepares text blocks for repair, not a claim that the reconstructed text paints in a final SVG or PDF. |
| Plot estimates | Record the exact export, two positive tick values and their positions, the mark coordinates and visibility, plus the test tolerance set before recovery. Interpolate in log-value space and label every result `plot-estimate`; leave an obscured mark without a value. The fixture uses known coordinates from a synthetic SVG specimen, not a native rendering or recovery of original study data. |
| Shared component versions | Pin the expected component version map and each declared cross-figure inventory. Each inventory must identify its exact figure export digest. Report the conflicting figure, component, expected version and actual declared version. Do not infer the inventory from rights records or change their decisions. Use the existing rights worklist independently. |
| Manuscript insertion | Pin both candidate exports, the starting draft, the resulting draft and the selection handoff with both candidate dispositions. In the bounded fixture format, replace exactly one whole-line `@figure-slot(slot-id)` with `@figure(variant-id) [figure-label] Exact caption` on the same line. Reject a stale draft digest, a wrong placement, label or caption, and any `@figure(rejected-id)` reference, including in body text. No files are rewritten and no author approval is inferred. |

## Evidence to collect separately

- **Accessible schematic:** Record the editable source digest, exact delivered SVG digest, and target Markdown viewer and settings, including a scripts-disabled check. At a fixed viewport, locate each visible decision label and check for clipping or loss. Compare an ordered fallback against the source edges and their decision meanings, not just the node names; missing one transition leaves the check open. Existing placed-label proofs are not evidence for a new viewer or schematic.
- **Mixed-script output:** Reuse the existing font and physical-size proof for the missing-Han-glyph method. In the delivered mixed-script figure, also check the legend and the exact minus sign (`U+2212` when intended by the source). Record any font substitutions and locate missing glyphs after layout. A source string or extracted PDF text is not proof that the glyphs painted.
- **Slide staging:** Pin the entry document and all staged assets; inventory expected slides and exhibits by slide ID and element locator. In the local staged build, test figures, widget availability and internal destinations. Find orphan slides by walking internal navigation from the declared entry slide. Do not deploy as part of audit.
- **Interactive replay and export:** Reuse the existing interactive figure review. Pin both builds, the viewport, the input rows and the initial filter; reject a comparison if any starting context differs apart from the build revision. Record the keyboard task and both resulting selections, including exact tooltip and alternate-view values traced to source row IDs. Separately compare the static export with the declared default selection and its source rows. A successful load or matching screenshot does not prove the keyboard, alternate-view or export assertions.

The offline fixture does not make any of these separate observations. Leave them untested until evidence is collected against the relevant export and environment.
