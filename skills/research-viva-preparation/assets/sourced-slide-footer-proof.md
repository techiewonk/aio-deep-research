# Six sourced slides: figure and footer proof

This is a synthetic archive example, not research evidence or a finished defense. The source register below is frozen for the exercise. The register has six current evidence rows and one superseded row kept solely to diagnose stale notes. Each slide must match the current source by row ID, revision, and locator; a nearby row or older revision is not interchangeable.

```json
{
  "current": [
    {"id":"S01","revision":"R2","locator":"Scope A1","text":"The mock archive has one shelf."},
    {"id":"S02","revision":"R2","locator":"Method A2","text":"The mock run uses six cards."},
    {"id":"S03","revision":"R2","locator":"Figure A3","text":"The placement marker contains no results."},
    {"id":"S04","revision":"R2","locator":"Checks A4","text":"The footer identifies the current source."},
    {"id":"S05","revision":"R2","locator":"Limits A5","text":"The run does not model waiting time."},
    {"id":"S06","revision":"R2","locator":"Next A6","text":"A second shelf remains outside this run."}
  ],
  "superseded": {"id":"S05","revision":"R1","locator":"Limits A5","text":"Waiting time remains to be inspected."}
}
```

## Review the exact deck revision

1. Reconcile the six ordered PDF pages against the register and check the slide IDs, source revisions, locators and checked text. Compare the placed figure bytes on `S03` with the approved revision. In the held deck, the old left-hand marker (`FIG-A3 R1`) is drawn instead of the approved right-hand marker (`FIG-A3 R2`). The figure is a placement control, not a chart.
2. Independently check the notes packet against the current source rows. The held notes for `S05` remain tied to `Limits A5` at `R1`. Current slide text does not make its notes current.
3. Rasterize the exact PDF at a known scale and inspect the footer on `S04`. The held deck moves that footer toward the right edge, leaving part of its glyphs outside the page. Compare the visible red footer ink against the clean control at the same scale. Text extraction is useful for the source census but is not proof that a footer is fully visible.
4. Hold readiness for the stale figure, stale note, or clipped footer independently. Missing raster evidence is also a hold. A clean receipt from another PDF or notes packet cannot clear the held revision. The clean control demonstrates only the scope of this synthetic check; it is not release approval.

The local proof uses fixed first-party PDF fixtures and two explicitly selected, preinstalled Poppler executables (`AIO_SOURCED_SLIDE_PDFTOTEXT` and `AIO_SOURCED_SLIDE_PDFTOPPM`, absolute local paths). Use an absolute local disposable scratch parent via `AIO_SOURCED_SLIDE_SCRATCH` and run offline. If the proof inputs are not selected, the renderer-dependent check is skipped, not passed. No other pages, arbitrary documents, or external sources are verified here.
