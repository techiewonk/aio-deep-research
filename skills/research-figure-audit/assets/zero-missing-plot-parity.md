# Zero and missing plot parity

Use one synthetic ledger to check that three views agree about what was measured. `0` is a measurement; `NA` records an explicit missing value; an absent group-week has no ledger row. The ledger is ASCII with LF line endings and one final LF, and the checkout test pins its SHA-256 separately from the expected results.

```zero-missing-ledger
id,group,week,units
r01,A,1,0
r02,A,1,0
r03,A,2,NA
r04,A,3,4
r05,A,3,5
r06,A,4,2
r07,B,1,3
r08,B,2,0
r09,B,3,2
```

- **Distribution:** One dot per measured row, grouped by series. A has `0, 0, 2, 4, 5` (`n=5`); B has `0, 2, 3` (`n=3`). Stack duplicate values. Do not count the explicit `NA` or invent a row for the absent cell.
- **Time and matrix:** One cell per group and scheduled week. Use the arithmetic mean of measured rows; report contributor IDs and their count. A has `0, missing, 4.5, 2`; B has `3, 0, 2, missing`. A/week 2 has a ledger ID but no measurement, whereas B/week 4 has neither. The matrix prints the mean or draws an X for missing; lighter observed cells still have a numeric label, including zero. Time markers are observed cell summaries, not individual measurements. Segments connect adjacent observed weeks only; there is no segment through A/week 2 and no extension to B/week 4.
- **Uncertainty and provenance:** No interval bounds or interpolated values are supplied. Do not add intervals or label interpolation as observed. Test an ID substitution that leaves every displayed number and pixel unchanged: replacing one A/week 1 zero's ID with the other zero's ID loses a contributor despite preserving the mean and apparent count.

## Run from a source checkout

```powershell
node --test test/research-figure-audit/assets/zero-missing-plot-parity.test.mjs
```

The model and rejection checks always run. For raster and PDF-text checks, explicitly select reviewed, preinstalled Poppler executables by absolute path. Neither tool is discovered, installed, or downloaded by the test.

```powershell
$env:ZERO_MISSING_PDFTOPPM = 'C:\absolute\path\to\pdftoppm.exe'
$env:ZERO_MISSING_PDFTOTEXT = 'C:\absolute\path\to\pdftotext.exe'
node --test test/research-figure-audit/assets/zero-missing-plot-parity.test.mjs
```

If both variables are unset, the two render checks are skipped; partial or failing configuration fails them. Both programs receive only a generated, fixed-size synthetic PDF on stdin, with time and output bounds. The raster checks sample observed, missing and gap geometry; PDF text checks labels and the grain note. Neither substitutes for checks of exact values and contributing row IDs, or for review at a venue's intended placement.

## Observed local run

Poppler 24.04.0 rasterized the 520 × 414 pt PDF at 72 dpi and extracted its labels. A separate 96 dpi preview of the same PDF showed distinct group shapes, a visible line break, and numeric zeroes distinguishable from missing-cell X marks without relying on hue. The reviewed PDF SHA-256 was `064ea2f3ed17534150a1c0020817bb2b7adf62600f7251ff8bf60882952bffeb`.

This exercise does not validate a general renderer, support interval estimation, or establish venue-specific export quality, interactive accessibility or release readiness.
