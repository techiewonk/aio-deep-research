# Poster trim and figure-credit proof

Before marking a poster ready, inspect both the editable master and the exact delivered PDF. A full credit in extracted text does not show that it is visible on the printed page.

1. Record the venue's required trim dimensions and units. Pin the editable master and delivered PDF separately with SHA-256. Reopen the actual master in its authoring tool before asserting editability outside this fixture. Verify that figure placement and credit text are represented as independently editable objects in the master, not baked into a page image.
2. Read the PDF's physical `TrimBox` for each page. Compare it with the requirement; do not infer trim from `MediaBox`, and do not fit the page to the viewport or rescale the proof. Render the trimmed area at a documented scale and record the renderer version and the raster digest.
3. Compare the figure and its entire credit with the source. Record the page, object or text, and bounding region for any discrepancy. Check the exported font against the intended font. Keep an export-font mismatch distinct from font embedding and viewer or printer fallback.
4. Report trim, credit, and font findings together with both file digests. Treat an uneditable master as a separate blocker even if the delivered PDF passes. If rendering is unavailable, mark visual placement and clipping **untested**, rather than passing them from text extraction or source inspection.

## Bounded A0 example

A synthetic, portrait A0 scene (841 × 1189 mm) uses one rectangle and `Credit: Synthetic Fixture` in Helvetica. At 36 dpi the figure occupies 110 × 50 pixels with its top-left at `(40, 1485)`. The seeded PDF keeps the A0 `MediaBox` but sets `TrimBox` to 830 × 1189 mm and applies a credit clip at PDF x = 178 pt. The retained prefix matches the control at the same placement; the suffix window `[90, 1541, 221, 1562)` is entirely white, even though the text extractor still returns the full credit. The rectangle remains fixed in the delivered render. The result blocks readiness for both page-1 findings.

| Variant | Expected blockers |
| --- | --- |
| Editable scene + clean PDF | None in this fixture; both gates pass |
| Wrong trim and clipped credit | Wrong `TrimBox` and partial figure credit on page 1, even though extracted text contains the full credit |
| Wrong trim only | Wrong `TrimBox`; report observed versus expected physical dimensions, not `MediaBox` |
| Clipped credit only | Partial figure credit; report the credit object and missing raster region at the intended placement |
| Courier substituted for Helvetica | Declared export font mismatch |
| Clean PDF + image-only flattened master | Editable-master gate only; retain the clean export result |

The seeded result binds source `9ba8855253d70b66766dfe9e475acb16fdb609dc37e05a0fe92fa1b656cc48ca`, PDF `0c7dbfd42936f508d81bcb095902724bbd4751ec05a365c59cb7882021ab3897`, and grayscale render `be831a39423d6499cae1e9cae62df261a91e263e9cb2f4bf17dcca37a2e9f890`. The render pin was verified with local Poppler 24.04.0 on Windows; other renderer and font environments can produce different pixels and were not verified.

The example checks an explicit change in the PDF's declared credit font, not embedded-font conformance or an actual print-time substitution. It is not a press proof: printer output, print-distance legibility, bleed, color, and venue acceptance were not tested.

## Shared local acceptance fixture

From the checkout root, set `AIO_POSTER_POPPLER_DIR` to the absolute path of a trusted, preinstalled Poppler tool directory, then run:

```sh
node --test test/research-figure-planning/poster-trim-and-credit-proof.test.mjs
```

Reuse the existing portrait A0 synthetic scene and its generated PDF variants. The scene contains independently modeled figure and credit objects; it is not a native deck. The proof uses the actual PDF bytes and compares a fixed-scale grayscale render against the control. Verify that the native PDF checks ran rather than skipped. Without Poppler only the byte pins and the modeled master gate run; trim, visibly clipped credits and declared-font substitution remain untested. Raster pins are environment-specific; a replay mismatch is not a pass.

## Scope of the result

This replay covers the shared consolidated preflight. It does not reopen a native poster master, validate its accessibility reading order or stale figure locators, compose a method and two result panels, link their evidence to pitch variants, or establish print legibility. The wrong-trim control is narrower than A0, not an A1 PDF. Credit clipping is tested; a different caption or footer needs its own observation on the delivered revision. Run those checks separately before making any corresponding claim about a real poster.

### Bind a printable proof to its source asset

Pass `posterPrintReceipt` the pinned asset and printable bytes, and a spec with `widthMm`, `heightMm`, `minLabelPt`, and the independently held `expectedAssetSha256`. For the exact export, supply an `observation` with `printableSha256`, `placedAssetSha256` and `scale: 1`. Inspect the placed asset against the held revision; echoing the expected digest is not an inspection. Supply separate `mediaBoxPt` and `trimBoxPt` in PDF points, plus the intended bounds and a clipping finding for the entire caption and footer (`{ boundsPt, clipped }`). Report `minObservedLabelPt` at actual size. This single-page check compares the media dimensions to the spec within 0.05 pt and tests the caption and footer against the trim, not the media edge. The venue's required trim dimensions, fonts, print legibility, and credit still need separate checks.

Missing or stale observations stay untested. A passing record retains both byte digests with `supplied-record-only` status. The local test exercises the gates using fictional receipt records, not PDF or printer observations. It cannot replace inspection of the exact exported page at physical size.
