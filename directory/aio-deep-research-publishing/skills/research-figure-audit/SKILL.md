---
name: research-figure-audit
description: Check figure exports, source outputs, captions and recorded component rights before submission. Keep accessibility, semantic, and legal decisions separate from byte and provenance checks.
---

# Audit research figures

Use the declared export, underlying source output and caption, each pinned to a digest. Compare numbers, units, uncertainty, figure identity, labels and accessibility separately. Do not approve a new export using findings from an older one. For conceptual illustrations, check the provenance and disclosure; for empirical imagery, check the observation record.

For byte-level checks, run `node scripts/audit-figures.mjs WORKSPACE WORKLIST`. The JSON worklist contains `schemaVersion: 1` and `figures`; each entry has `id` and `export`, `source`, and `caption` objects containing `name` and `sha256`. Use only regular top-level workspace files. The result confirms file identity or reports mismatches. It explicitly leaves scientific interpretation, rendering and accessibility for review. Do not mistake `files-match` for approval to publish.

## Verify a manual final-size review receipt

Before reviewing, save a version 1 request naming one final export (`figure`, a regular top-level workspace file) and every required reading view. Each `views` entry has an `id` and a `context` with `placement` (the medium, page or panel, and relevant display conditions), positive `width` and `height` as canonical JSON numbers (for example, `85` or `85.5`, not `85.0`), and one explicit `unit` (`mm`, `cm`, `in`, `pt`, or `px`). See the [synthetic two-view request](assets/final-size-review/request.json). For the final placement in a document, review the placed proof and pin that file rather than a detached preview. Measure against the intended venue or delivery rules, not universal size thresholds.

Inspect the exact export at each requested size. Check for clipping and collisions, readable labels and units, and usable distinctions between series. Report separate findings with a locator (page, panel, or position), criterion, observation, and same-size retest instructions. Carry outstanding findings into each new review; never mark one resolved without rechecking the current export at the requested size.

Save a separate JSON receipt with `schemaVersion: 1`, `requestSha256` (SHA-256 of the raw request file), `figureSha256` (SHA-256 of the exact export reviewed), `reviewerId`, and `views`. Each receipt view repeats the requested `id` and `context` exactly and adds `status` (`pass`, `fail`, or `not-tested`), `observation` (nonblank text, or `null` only for `not-tested`), and a `findings` array. Each finding has a distinct `id` within its view, `status` (`open` or `resolved`), `locator`, `criterion`, `observation`, `retest`, and `resolution` (`null` for an open finding; nonblank current retest evidence for a resolved one). Use lowercase hex digests and lowercase view/finding IDs starting with a letter (letters, digits, and hyphens only).

Run `node scripts/check-final-size-review.mjs WORKSPACE REQUEST RECEIPT` (`-` reads the receipt from stdin). Exit `0` with `exact-pass` means the supplied receipt matches the current export bytes and the independently supplied reading contexts, every required view declares a pass, and no supplied finding remains open. A stale hash, different size or context, missing or extra view, untested or failed view, or open finding blocks with exit `1`. Invalid or unreadable inputs, including duplicate JSON keys, produce no receipt result and exit `2`. The result pins the request, receipt, and actual export hashes. Keep those files alongside it. The helper does not render, measure, authenticate a reviewer, discover omitted findings, prove accessibility, or approve submission.

Use the [synthetic grayscale series preview](references.md#grayscale-series-preview) to check whether line styles remain distinct when two inks render at the same luminance. The [placed synthetic proof](references.md#placed-grayscale-proof) measures both panels on the same PDF page at the declared placement size. Grayscale is not a color-vision-deficiency simulation, and a raster measurement is not a human review or publisher approval.

The [two-panel proof exercise](references.md#paired-panel-proof) traces intervals and a distribution to one ledger, then tests legend units and effective raster resolution separately at the declared placement.

The [clipping replay](references.md#clipped-two-panel-proof) shows why extracted PDF text is not proof of visibility: the seeded label remains extractable but part of it disappears in the raster. Unit and resolution checks stay separate.

- [Measure labels and contrast in a placed proof](references.md#sized-label-and-contrast-proof): locate an undersized label and clipped legend, then bind the corrected measurements to the new bytes.
- [Review the full-size export for missing marks](references.md#full-size-missing-mark-proof): match a missing mark and clipped label to source and export locators, and keep crop and effective-resolution evidence separate.

- [Check glyphs, fonts, and placement size](references.md#font-and-physical-size-proof): compare PDF and raster evidence at the intended dimensions, not just extracted text or page-export DPI.
- [Retest visual hierarchy at the same size](references.md#figure-hierarchy-retest): distinguish caption assignment and focal-point observations from pixel measurements.
- [Prioritize and reconcile figure findings](references.md#figure-finding-priority-and-coverage): retain multiple locators for one issue and keep coverage, overlap, and spacing distinct.

Use the [shared plot-population proof](references.md#shared-plot-population-proof) to compare contributing row IDs across views. Equal counts or identical rendered pixels can hide selection drift.

The [zero-versus-missing plot proof](references-2.md#zero-missing-plot-parity) checks the same ledger across distributions, time series, and a matrix. Observed zero stays visible; missing observations do not produce invented values, intervals, or continuous lines.

- [Check matrix and interval display parity](references.md#matrix-and-interval-display-parity): bind reordered annotations to row and column IDs, and verify supplied intervals, aggregation labels, and placement width.
- [Check plot thresholds and set totals](references.md#plot-threshold-and-set-accounting): keep raw and adjusted values distinct, anchor labels by ID, and verify exclusive set counts and parent shares without letting display filters change the source totals.

The [two-tone signal proof](references-2.md#two-tone-signal-proof) uses one sampled interval for both time and frequency panels. Identical trace geometry does not clear a stale interval label.

Use the [paired panel width proof](references.md#paired-panel-composition-width) to verify measured placement and effective resolution. A change to one panel stales its review and the composite review, without invalidating an unchanged panel’s evidence.

Use the [empty versus unavailable figure proof](references.md#empty-unavailable-display-parity) to check distinct rendered states and their keyboard recovery actions. Neither state represents an observed zero.

## Review an interactive figure

Pin the delivered HTML, scripts, styles, and data in a manifest. Record browser, platform, viewport, assistive technology, and the tasks a reader needs to complete. Test the delivered build, not just the design or screenshots.

- **Keyboard:** Reach the controls in a meaningful order, see focus, operate filters and inspect values without a pointer, and leave menus or dialogs without getting trapped.
- **Screen reader:** Check control names, roles and values, announce meaningful updates, and confirm that the caption or equivalent data view conveys the result and units.
- **Visual:** Check zoom and narrow screens, contrast, and whether the figure remains understandable without color or hover. Verify that the alternative view follows the same filters and uses the same values.

For each check, retain the task, criterion, observed result, and a reproduction note. Mark unperformed checks as `not-tested`; a valid file hash or automated scan is not a substitute. Retest fixes against the new build manifest, and keep unresolved blockers visible. See the [synthetic retest case](references.md#interactive-accessibility). Do not infer accessibility conformance from these checks alone.

## Check exact component rights records

Run `node scripts/check-figure-rights.mjs assets/rights-worklist.json` for a synthetic example. The version 1 `figure-rights-worklist` names a `releaseRevision` and `figures`; each figure supplies `id`, `figureSha256`, and `components`. Each component identifies its `id`, `origin` (`original`, `reused`, or `adapted`), `sourceRevision`, and `sourceSha256`.

Record the rights review in `rights`: `decision` (`cleared`, `denied`, or `unknown`), `reviewerId`, `evidenceRef`, and the exact `figureSha256`, `releaseRevision`, `origin`, `sourceRevision`, and `sourceSha256` reviewed. Reused or adapted components need a `creditLine`; if a reviewer determines credit is not required, record that decision and its rationale rather than inventing credit. A new export, source revision, adaptation, or release candidate makes the old record stale.

The checker does not interpret licenses, authenticate a reviewer or source, compare file bytes, or approve a release. Use actual rights evidence, the separate byte audit, and visual review before treating a figure as submission-ready.

## Additional local fixture replays

See the [synthetic fixture index](references.md#synthetic-fixture-index) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
