# Synthetic checks for grids, units, and coverage tracks

Import the named functions below from [the bundled checker](../scripts/check-grid-unit-and-coverage.mjs). It uses Node.js built-ins and never reads files, invokes other tools, or contacts external services. Pass only small, synthetic records with opaque identifiers. These are metadata and arithmetic checks, not instructions to ingest or transform production data.

## Grid compatibility

Call `reviewGrid(expected, raster)` with two cached metadata records. A raster has `objectId`, a declared `crs` token, `shape` (two positive integer dimensions), `origin` (two finite coordinates), `resolution` (two positive cell sizes), and `hasNoDataMask` (explicitly `true` if the mask was retained). Use the same coordinate, axis order, and unit conventions for both inputs. Equal dimensions do not rule out a shifted origin or a missing mask. A `blocked` result lists the mismatches and holds the overlay.

For a catalog-to-raster check, call `reviewGrid(catalogRecord, raster, { catalog: true })`. The catalog record declares `objectId`, `crs`, and `resolution`; the check retains both object IDs and blocks an unreviewed transform when the declarations disagree. Record the reasons with the source IDs. `metadata-compatible` is not approval to transform: this checker does not interpret CRS definitions, verify actual mask pixels, assess rotation or skew, or perform reprojection.

### Raster selection and sampled controls

Use [grid compatibility](#grid-compatibility) for direct overlay. Even equal-looking center bounds can hide a frame and pixel-size mismatch. Record each candidate's date, cloud fraction, and selection reason against a pinned policy. For the selected layer, hold the overlay until a revisioned source-to-target translation and nearest-center resampling rule are recorded. Check both the coordinate residual against a prescribed tolerance and the sampled value at an independently known target control. The fictional CRS labels are tokens; translation and one sampled cell do not establish a general projection or certify a raster.

### Affine control point

Record the grid definitions, why the pair and sampling rule were chosen, and an independent expected control value. Do not overlay different coordinate systems or cells directly. `auditControlPoint` checks a declared axis-aligned affine map from a target cell center to the source coordinate space and samples the nearest source center on a regular, positive-resolution rectangular grid. The containing cell is the tie rule on an interior boundary. This verifies one control point, not a full overlay or a real-world coordinate conversion.

### Spatial adjacency controls

Pin axis order, per-axis scale, distance rule, and expected pairs before testing a neighborhood graph. The fixture uses unequal axis scales so switching input columns changes which pair is close. Withhold interpretation on a changed or unassessed control. A symmetric grid alone may not expose a swap.

## Unit-aware descriptive calculation

Call `auditBlockLoading(row)` with `system`, numeric `mass` and `height`, and explicit `massUnit` and `heightUnit`. Use `metric` (`kg`, `m`) or `imperial` (`lb`, `in`). The inert-block example converts to SI and returns mass divided by squared height with the formula and version. Mixed or undocumented units and invalid heights return a rejection reason without a derived value. The result is a toy mechanical descriptor, not a human measurement or a diagnosis.

## Reference and denominator lineage

Call `reviewCoverage(reference, counts, denominator)` using a trusted toy reference `{ axisId, binWidth, binCount }`. Its identity is the SHA-256 of the UTF-8 JSON tuple `["toy-reference/v1", axisId, binWidth, binCount]`, also available via `trackReferenceSha256(reference)`. The `{ objectId, referenceSha256, values }` count record must carry the reference digest from when those counts were produced; do not replace it to clear a mismatch. Use an independently identified denominator `{ objectId, value }`.

Use one slot per bin, `null` for unobserved and `0` for observed zero. A wrong digest blocks normalization and plotting. A valid result records the count digest, reference and denominator identity, numeric bin fractions, and their sum over observed bins. The sum can exceed 1 if a sample contributes to multiple bins. The terminal plot labels exact half-open bin intervals; `gap` means unobserved and `.` means observed zero. Read exact values from the bin records rather than from the rounded bar lengths. This checks invented counts on a toy coordinate axis, not file-format compatibility or biological data.

### Declared bin grid comparison

Compare the declared axis, bin size and bin count before comparing precomputed bin records. Different bin sizes can make rows incomparable even when axis and count match. On matching grids, an absent bin also makes its counterpart incomparable; a measured zero does not. Do not rebin or fill gaps. A declared comparison grid is not the reference tuple, an exact-byte pin, or denominator evidence. The [wrong-ruler replay](measurement-and-reconciliation-audit.md#reuse-existing-checks-for-matched-contracts) is a separate reference-binding control.
