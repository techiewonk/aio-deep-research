# Matrix and interval display parity

This bounded synthetic print exercise puts an annotated matrix and two analyses on a single proof page. The two analyses are a between-group mean comparison with supplied intervals and a separate longitudinal mean analysis with no supplied intervals. They are independent fixtures; the weekly means do not produce the grouped intervals.

```matrix-interval-fixture
{"matrix":{"rows":["R1","R2","R3"],"columns":["C1","C2","C3"],"cells":[[1,0,2],[null,4,5],[6,7,8]],"rowTrack":[["R2","Clay"],["R3","Flint"],["R1","Sand"]],"columnTrack":[["C3","East"],["C1","North"],["C2","West"]],"rowOrder":["R3","R1","R2"],"columnOrder":["C2","C3","C1"]},"grouped":{"aggregation":"mean","unit":"ms","interval":"90 percent CI","rows":[["A",4,2,7],["B",8,6,9]]},"time":{"aggregation":"mean","unit":"ms","weeks":[1,2,3,4],"rows":[["A",0,null,6,8],["B",2,4,3,null]]},"placementMm":127}
```

## What to check

- **Matrix:** Join annotation tracks by ID before ordering. The displayed rows are R3/Flint, R1/Sand, R2/Clay, and the columns are C2/West, C3/East, C1/North. Reject separately a stale row vector and a stale column vector, each with the other axis correct. The first cell of R1 is measured zero; the last cell of R2 is missing. The matrix uses an ordered gray ramp, printed values, and an X for missing.
- **Grouped comparison:** Read the table below as the source of the marks, not as a statistical procedure. Draw a point for each mean and a whisker from its supplied lower to upper bound. Verify the aggregation and units both in the model and on the printed proof. Reject a median label even when every point and bound is correct.
- **Longitudinal analysis:** Draw measured points only, joining only adjacent measured weeks. A/week 1 is zero; A/week 2 and B/week 4 are missing. Do not draw a line through the interior gap, add bounds, or promote a filled-in value to an observation. Group A uses circles and a solid line; B uses squares and a dashed line. Both are directly labeled.
- **Placed proof:** Check the actual panel frame on the page, not the page width or a copied metadata field. At 72 dpi a 127 mm placement spans 360 pixels between stroke centers on the generated proof (tolerance: 1 pixel). The wrong-width control scales the same figure to 114.3 mm inside the unchanged page. Both files must render; only the width check should fail for that control.

| Group | Mean (ms) | Supplied 90% CI (ms) | Week 1 mean (ms) | Week 2 | Week 3 | Week 4 |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| A | 4 | 2–7 | 0 | missing | 6 | 8 |
| B | 8 | 6–9 | 2 | 4 | 3 | missing |

## Replay

Generate the proof locally from this skill directory with `node scripts/check-matrix-and-interval-display-parity.mjs` (binary PDF on stdout; capture it with a byte-preserving redirect). Inspect the exact proof at the intended placement size. For the automated render checks, set `ZERO_MISSING_PDFTOPPM` and `ZERO_MISSING_PDFTOTEXT` to the absolute paths of reviewed local Poppler executables. Without these, the model checks still run but do not establish the rendered placement or label checks. Use the existing [zero-versus-missing proof](zero-missing-plot-parity.md) for the additional distinction between an explicitly missing cell and an empty slot, and for row-level contributing IDs.

The exercise does not fit a model, compute intervals, do clustering, or check journal requirements. Raster placement checks and extracted labels do not certify type sizes, accessibility, or publisher acceptance. This is a static print exercise with a companion data table, not an interactive chart.
