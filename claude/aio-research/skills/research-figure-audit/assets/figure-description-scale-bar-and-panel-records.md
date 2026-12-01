# Audit synthetic figure descriptions, scale bars and panel records

Run from the checkout root:

```sh
node --test test/research-figure-audit/scripts/check-figure-description-scale-bar-and-panel-records.test.mjs
```

The checker accepts structured local records. The fixtures use fictional values, raw synthetic pixels and declared export bounds. They do not establish scientific support, accessibility conformance or release approval.

## Describe the sampled data without overstating it

`describeTwoSeries(ledger, draft)` checks a structured draft, not arbitrary prose. Supply ordered numeric sample positions (`x`), an `xUnit` and `yUnit`, two named `series` with one value per sample, and the source's explanation of the uncertainty display (`interval`). Compare the draft's `xUnit`, `yUnit`, `comparison`, ordered `trends` and `interval` to the ledger before translating them into publication prose. Keep units and the supported comparison in the description; include the uncertainty cue in the longer description. In the replay, A ends above B but dips between samples. The draft's steady-rise claim and omitted uncertainty cue are separate findings. Do not infer behavior between samples or significance from the endpoints.

## Measure the scale bar after export

`auditScaleBar({ source, calibration, crop, raster, bar })` checks an isolated horizontal white span on a black overlay row of an 8-bit grayscale raster. Bind the calibration to the exact source digest, verify the crop in source pixels, and calculate `bar length / units per source pixel × exported width / cropped width`. This replay accepts the explicit unit token `um` only, uniform scaling and an integer span; it fails closed outside those bounds. An offset crop changes the origin, not the pixel spacing. The raster is a row-major `Uint8Array` with a declared `[width, height]`; the bar record supplies the zero-based `row` and `start`. Compare the calculated span with the contiguous measured pixels and reject stray ink on the isolated row. The first geometry expects four pixels; the revised crop at twice the sampling density expects eight. A perfectly drawn bar does not override stale calibration or an unknown unit. Use a calibration record from the real instrument for empirical imagery; this fixture does not establish one.

## Keep panel findings and final-export review separate

`auditPanelRecords(ledger, panels)` expects exactly one panel per ledger ID. For each panel, check the source digest and declared `origin` against the independent ledger; an illustration also needs its own disclosure. Check `[x, y, width, height]` crop bounds against that panel's expected source dimensions. Preserve independent findings when repairing one panel: a repaired source assignment does not clear another panel's clipped range or change an unaffected panel's evidence.

For evidence panels, bind `title`, `unit`, `denominator` and `intervalMethod` in the legend to the same panel ID. `none shown` can be a known source-backed interval method description; a missing or unknown definition is not equivalent. `encodings` lists source marks that need an `errorBars` or `significance` definition. Leave a finding open if the underlying definition is missing, even if the draft supplies a plausible explanation.

Compare `extents.vector` and `extents.raster` to the expected values separately. `[0, 12]` excludes 15 even if a corresponding vector range includes it. These are **declared bounds**, not observed raster marks, measured label legibility, or an actual cross-format export comparison. The final-size gate must be rerun on the whole exact revised export at the required reading contexts, even if only the corrected panel was rebuilt. A machine finding can block review; an empty machine findings array cannot approve it. Reuse the existing receipt, scoped-composition and render checks instead of taking a second receipt or simulating a renderer:

```sh
node --test test/research-figure-audit/final-size-figure-review.test.mjs test/research-task-contracts/scripts/check-revision-bound-slice-evidence.test.mjs test/research-figure-audit/full-size-missing-mark-proof.test.mjs
```

Read the test skip diagnostics. The new fixture neither composes printable/screen exports nor tests a real multi-panel label or legend at a venue size. Keep those checks open when exact export evidence is absent.

## Keep media checks open without observations

A transcript and a caption track are separate evidence. Record timed caption gaps with segment start and end; record an unreachable control with its task and keyboard path on the delivered player. Record transcript availability independently. Use `not-tested` for audio-description review if the track or review setup is unavailable. This replay supplies no player playback or keyboard observation, so it closes no media finding.
