# Measured grayscale placement proof

The [synthetic grayscale preview](grayscale-series-preview.md) seeds a color-only conflict: A and B have different RGB inks, but the grayscale projection maps both to the same tone and both baseline strokes are solid. The revision leaves A solid and makes B dashed in both the plot and the legend. This PDF test checks that the conflict and the repair survive page placement.

From a source checkout, use Node.js 22 or later and explicitly select a trusted, already installed Poppler `pdftoppm`. No installation or network access is part of the test. For example, in PowerShell, inspect the path selected by `Get-Command` before setting it:

```powershell
Get-Command pdftoppm -CommandType Application | Select-Object Source
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
node --test test/research-figure-audit/scripts/check-grayscale-series-preview.test.mjs test/research-figure-audit/final-size-figure-review.test.mjs test/research-figure-audit/placed-grayscale-proof.test.mjs
```

If `FIGURE_PROOF_PDFTOPPM` is unset, the rendering test explicitly skips as `not-tested`; generating the PDF and validating its receipt still run. A selected renderer that cannot run or whose output fails the measurement is a test failure, not a skip. The test can use an existing temporary directory selected by `FIGURE_PROOF_SCRATCH`; it cleans up its scratch files.

## What was measured

The test embeds the two pinned **600 × 360 px** grayscale rasters as PDF image streams on one 4 × 4 in page (baseline above revised). Each image is placed at exactly **144 × 86.4 pt (2 × 1.2 in)**. `pdftoppm 24.04.0` rasterized page 1 at **300 dpi**. The test scans the rendered white margins against the gray page to find both panel footprints, then samples the actual plot and legend pixels. It checks the solid A trace, matching grayscale ink where both strokes are present, and each recurring gap in B in the revision. It also checks for ink in both legend label areas.

| Panel | Rendered footprint: x, y, width, height (px) | Plot columns with different ink/gap cores | Legend columns with different ink/gap cores |
| --- | --- | ---: | ---: |
| Baseline | 300, 119, 601, 361 | 0 | 0 |
| Revised | 300, 600, 601, 361 | 128 | 40 |

The footprint coordinates start at the top left of the page. The PDF transforms are exact; Poppler's painted edges fall within one pixel of each nominal 600 × 360 footprint edge. The measurements report the actual rendered pixels, not a forced rounding to the nominal box. The line counts exclude two samples at each trace end and on either side of each dash transition, where rendering can mix ink and white. They are not the full source-grid counts reported by the standalone preview.

The TAP diagnostics bind the measured values to the renderer version, arguments, exact PDF and exact rendered PGM. The measured run above produced PDF SHA-256 `6365ee1c6f4ddc2d1ccb3d740e3bb7e304332f9f4290b1ad8441113df007ec53` and rendered PGM SHA-256 `63be789fc03836c9248dbc7298d91dcb46a3b654453be2fac6e6193d317d9cbf`. The existing final-size receipt checker separately binds both panel contexts to that same PDF hash and reports both manual views as `not-tested`. A changed PDF is rejected against the old receipt in the test.

## What was not reviewed

This is **measured synthetic PDF evidence**, not a visually observed proof. Human line-to-label matching at final size, display calibration, physical printing, the publisher's layout and print settings, and simulations of specific color vision deficiencies were not tested. For a real figure, inspect the exact placed proof at its intended size and record what the reviewer observed in the final-size receipt; do not use a synthetic measurement to mark a manual view as passed.
