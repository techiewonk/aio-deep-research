# Dated measurement brief

## Typed cells

Pin each cell by ID, field and source. A numeric cell requires a finite value and unit; a missing cell takes a reason and no value; a text cell keeps the supplied string. Report mixed units within fields rather than ranking or silently converting them. Render from typed cells so zero cannot be conflated with missingness. See the [matrix replay](anchored-claims-measurements-and-coverage-receipts.md#record-what-can-be-combined-before-computing).

## Release date reference date and definition

Keep ISO release date and reference date separate. Each release has an ID, jurisdiction, series, reference date, coverage, unit, value, anchor and supersession link. Replacement requires a later release date and the same jurisdiction, series, reference date and definition; broader or narrower coverage is a different definition. Record rating IDs, jurisdictions, scales, values and anchors as separate cells; incompatible scales are not pooled. Compare to the declared expected jurisdiction slots without imputing missing releases. Keep the outlook separate: a revision to a measurement is not support for a forecast. See the [dated-measure replay](held-evidence-ledger-and-measurement-brief.md#compare-dated-measures-without-pooling).
