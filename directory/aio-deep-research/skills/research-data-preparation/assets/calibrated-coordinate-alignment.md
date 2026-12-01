# Calibrated coordinate alignment

Before comparison, bind each input revision to its original coordinate basis and units. A supported transformation must name its source and target bases; assigning a declaration is not a transformation. Preserve rejected records and do not compare equal-looking coordinates on incompatible bases. All points, grids, frames and observations here are fictional.

## Frame, epoch, and time basis

Keep the input revision, original frame, epoch, time-scale label, unit and per-axis units. If metadata is missing or inconsistent, hold the comparison. A correction must have its own revision and does not overwrite the source declaration. A raw UTC/TT mismatch is a hold, not an invitation to relabel either source.

Record both calibration and transformation against each source revision. Calibration identifies input and output units; transformation identifies its input and output bases. The fixture applies explicit scales and offsets for invented frames and epochs. It does not convert time scales or map real sky coordinates.

In the near-threshold image/survey fixture, `0.125` in the common unit is inside the inclusive tolerance `0.125` and outside `0.124`. Hold without the frame, time basis, tolerance or complete alignment receipt.

## Linear WCS control

The separate FITS control rereads an invented primary-image header from encoded bytes. Use one-based linear WCS control points with independently seeded world coordinates and check both directions at `1e-10`. This does not validate a general FITS reader or WCS implementation.

## Projected overlay and dated slices

Require a CRS on each input. Assign a CRS only from evidence about the existing coordinates; assigning metadata is not transforming coordinates. Pin an appropriate projected comparison CRS, transform mismatched inputs explicitly, retain the input and output CRS, and reject area calculations in angular coordinates. Validate geometry before the overlay and again after serialization and reimport. Check feature IDs and area against a declared absolute tolerance; never assume round-trip equality from row count alone.

Declare the predicate and preserve the full set of matches for each input ID. In the fictional classroom grid, `inside` matches `west`, `shared` matches neither rectangle under `within` and both under `intersects`, and `outside` matches neither. Keep the border disposition separate from an outside point even if neither has a `within` match. The replay rejects missing CRS, a mismatched input CRS, angular area, a self-crossing ring, and a tampered export. It uses a fixture-local linear transform and rectangular polygons only; this is not a general CRS, geometry, or file-format library.

For dated layers, pin grid identity, time unit and slice labels; reject dates not covered by the slices rather than silently dropping points. Retain point, grid cell and date IDs.

## Projected point map binding

Bind the map specification to the exact projected rows. Keep the declared neighborhood and the observed pairs as a descriptive check, not an independence test.

The classroom dated-layer check finds equal-sign residuals within both clusters without rendering a map. The held point-map replay separately checks interior, border and outside IDs against one rectangle, two same-sign neighboring pairs, and rejection of missing CRS and angular area. Its original and consolidated assertions are separate; grid and scale are fixture definitions, not native CRS definitions.

## Integer grid raster difference

Pin both scene revisions, the common grid, the per-scene origin and the original red, near-infrared and cloud values. Compare by aligned grid coordinate, never array position; mark non-overlap and clouds separately and leave their deltas null. The fixture includes invariant controls, a spurious cloud difference and one clear changed pixel. This is integer translation on a one-row grid, not reprojection or an imagery adapter.

## Incompatible coordinate metadata

Equal numeric coordinates are not enough. Reject a different frame or epoch when the alignment only supports the original basis. Reject incompatible time scales rather than assuming a conversion.

This false-agreement case remains separate from the [linear-WCS control](calibrated-coordinate-alignment.md#linear-wcs-control); it does not convert time scales.
