# Revision verification on fictional kite records

From the checkout root, run `node --test test/research-revision-verification/repair-patch-and-capture-replay.test.mjs`. This one test file uses in-memory fixtures. It makes no network requests and changes no source, permissions, or delivery state.

| Receipt | Local check | Boundary |
| --- | --- | --- |
| Table accessibility | [Packet table declaration retest](document-and-table-declaration-review.md#packet-table-declaration-retest) | Native observations remain open. |
| Matched captures | [Synthetic caption and legend pixels](matched-capture-region-comparison.md#synthetic-caption-and-legend-pixels) | No changed-build clipping observation. |
| Page-scoped PDF correction | [Page-scoped PDF correction](#page-scoped-pdf-correction) | Native opt-in observation remains open. |
| Shared-root matrix | [Compound report packet retest](shared-root-correction-evidence.md#compound-report-packet-retest) | Only observed root links clear. |
| Skill change records | [Competing proposals and exact check subjects](skill-obligation-change-review.md#competing-proposals-and-exact-check-subjects) · [Affected pack scope case](revision-dependency-invalidation.md#affected-pack-scope-case) · [Held snapshots and repair cap](bounded-repair-snapshot-replay.md#held-snapshots-and-repair-cap) | Distinct fixture verdicts, not approval. |
| Manuscript patch preview | [Preview one current selected edit](manuscript-patch-scope.md#preview-one-current-selected-edit) | Preview only; no file is edited. |

These helpers accept bounded fixture dialects, not general skill documents, document review evidence, accessibility trees, or screenshot formats. For a real observation, retain the exact original and revised artifact pins and record the tools, capture settings, environment and locations separately from these fixture results.

The packet criteria supply provenance only; this replay uses no upstream source bodies or executions.

## Page-scoped PDF correction

The optional native fixture uses `FIGURE_PROOF_PDFTOPPM` and `FIGURE_PROOF_PDFTOTEXT`, the existing local opt-ins. Use absolute paths to trusted preinstalled Poppler tools; no download or discovery. The test reads page 2's text and compares all three page rasters against the original under the same settings. It keeps original and revision digests and rejects a variant whose page 3 changed.

In that checkout-only test file, the witness is `native PDF: page 2 typo correction leaves page 3 intact only in the intended revision`. The intended candidate changes page 2 from `Red ktie` to `Red kite` and only its raster may differ. The other candidate has the same corrected page 2 but changes page 3 from `Blue kite` to `Green kite`; reject it and reject pairing its bytes with the intended candidate pin. Compare pinned 160 × 72 grayscale rasters at 72 DPI under the same settings.

**Open until the opt-in observation runs:** without both tools the test skips. This is not a PDF editing tool or a review of any actual manuscript.
