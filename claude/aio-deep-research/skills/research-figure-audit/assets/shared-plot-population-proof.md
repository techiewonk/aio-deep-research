# Shared plot population proof

This R33.07 checkout exercise compares a dot-and-density distribution of channel X with an X–Y relationship plot. Both use base-10 log coordinates and the same paired-complete, positive population, even though the distribution only plots X. Each dot and each scatter mark represents one row. The bars show count divided by `n × bin width`, not percent or a smoothed density estimate.

## Synthetic inputs

The ledger and both inclusion masks are pinned separately by SHA-256 in the test. The blocks use ASCII, LF, and a final LF. `NA` is missing; `0` in a mask means excluded by the selection rule, not missing. The drift mask is only used for the relationship view in the negative case.

```population-ledger
id,category,x,y
s01,alpha,1,10
s02,alpha,10,100
s03,alpha,10,1000
s04,beta,100,10
s05,alpha,10000,100
s06,alpha,0,10
s07,beta,10,-1
s08,beta,NA,10
s09,alpha,100,NA
s10,beta,1000,1000
s11,alpha,10,100
```

```population-mask
id,include
s01,1
s02,1
s03,1
s04,1
s05,1
s06,1
s07,1
s08,1
s09,1
s10,0
s11,0
```

```population-drift-mask
id,include
s01,1
s02,0
s03,1
s04,1
s05,1
s06,1
s07,1
s08,1
s09,1
s10,0
s11,1
```

## Expected reference result

Of 11 ledger rows, 9 are selected. Before either transform, remove rows with a missing channel (`s08` X, `s09` Y), then rows outside the log domain (`s06` X is zero, `s07` Y is negative). Both panels annotate `n=5`, `Alpha=4`, `Beta=1`. The valid high-X observation `s05` is not trimmed.

| ID | Distribution dot (log10 X) | Scatter (log10 X, log10 Y) | Density bin |
| --- | ---: | --- | --- |
| `s01` | 0 | (0, 1) | [0, 1) |
| `s02` | 1 | (1, 2) | [1, 2) |
| `s03` | 1 | (1, 3) | [1, 2) |
| `s04` | 2 | (2, 1) | [2, 3) |
| `s05` | 4 | (4, 2) | [4, 5) |

The half-open, unit-width bins from `[0, 1)` to `[4, 5)` have counts `1, 2, 1, 0, 1` and densities `0.2, 0.4, 0.2, 0, 0.2`. Stack the two equal-X dots rather than drawing them on top of one another. A fully included row contributes exactly one dot, one scatter mark, and `1/5` density in its bin. The drift exchanges `s02` for `s11`: category, raw coordinates, transformed coordinates, annotation counts and plotted geometry stay the same. Only an exact-ID check distinguishes the populations. It reports missing `s02` and unexpected `s11` at both the selected-row and contributing-mark stages.

## Run from the source checkout

```powershell
node --test test/research-figure-audit/assets/shared-plot-population-proof.test.mjs
```

The model and mask-drift assertions always run. To exercise a real synthetic render, explicitly set both variables to absolute paths of reviewed, preinstalled Poppler programs. Check the resolved paths before selecting them; the test does not install or discover executables.

```powershell
Get-Command pdftoppm,pdftotext -CommandType Application | Select-Object Name,Source
$env:FIGURE_PROOF_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:FIGURE_PROOF_PDFTOTEXT = 'C:\absolute\path\to\pdftotext.exe'
node --test test/research-figure-audit/assets/shared-plot-population-proof.test.mjs
```

If neither variable is set, the render check is skipped; a partial or failing configuration fails the render test. Both programs only receive a generated, bounded synthetic PDF via stdin. The raster check verifies dot, scatter and density geometry, including the empty bin and the repeated-X dots. Text extraction separately checks the PDF annotations. The matching PDF bytes in the two variants are intentional; the source trace, not the rendered pixels, detects this mask drift.

## Observed local run

Poppler 24.04.0 rendered the pinned PDF (`b77a222b470b86391b69af349707d6fa0daa0c0669c307505383e6fecf0a57dd`) to a 620 × 294 PGM (`264dafae8c7e01b27428083b0fb8b659e52f5adcd6f5326dc2b0e66ee8ec2df2`). It matched five marks in each panel and four nonzero density bars. Text extraction matched both panel counts and the shared exclusion note. The run warned that `Symbol` and `ArialUnicode` display fonts were unavailable; the Helvetica labels were legible in a separate 930 × 441 preview of the same PDF.

This is a bounded local replay, not evidence for other plotting libraries, accessibility, print placement or a publisher-ready receipt. TAP output reports execution and hashes, not a human review or a release decision.
