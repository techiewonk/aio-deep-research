# Synthetic image-series lineage

Use this offline check on a staged manifest of invented, nonmedical image series such as color swatches. It reports which series can be handed off **as recorded**, without allowing one series to inherit another's license, file identity, or annotation links.

## Run the check

Use a trusted, preinstalled Node.js and pass the exact retained UTF-8 JSON bytes on standard input. Run from the skill directory (shell example with stdin redirection):

```sh
node scripts/check-synthetic-image-series-lineage.mjs --synthetic RETAINED_SHA256 < swatches.json
```

Record the lowercase SHA-256 when retaining the manifest. At review time, use that pin rather than recomputing it from the candidate manifest. Keep the pinned manifest alongside the receipt so each JSON Pointer can be resolved. The checker reads at most 64 KiB and permits at most 128 entries in each array. Use lowercase letters, digits, and hyphens for identifiers and labels (1–64 characters, starting with a letter or digit).

```json
{
  "schemaVersion": 1,
  "kind": "synthetic-image-series-manifest",
  "revision": "swatches-v1",
  "approvedImageIds": ["image-blue"],
  "series": [{"id": "blue", "license": "toy-license-a", "citation": "swatch-card-blue"}],
  "images": [{"id": "image-blue", "seriesId": "blue", "fileId": "file-blue", "axes": ["x", "y"]}],
  "annotations": [{"id": "roi-blue", "seriesId": "blue", "imageId": "image-blue", "axis": "x"}]
}
```

## Interpret the receipt

- `handoffSeriesIds` is the allowlist, not the full `series` array. For each eligible series the receipt keeps its own citation and license, image/file IDs, scope pointers, and valid ROI-to-image links. Use the receipt's `inputSha256` and `revision` to trace the rows independently.
- An absent `license` is reported as missing; anything other than `toy-license-a` or `toy-license-b` is unknown. A duplicate file ID holds **every** series using it. An out-of-scope image or a series with no images also holds that series.
- An orphan annotation naming a known series holds that series. If the series itself is absent, the annotation is still reported and excluded but there is no identified series to hold. A link to another series' image, an axis absent from that image, or a link to an out-of-scope image holds the annotation's series. Bad links are not substituted for valid links. Valid links on held series remain visible for diagnosis, not handoff.
- Exit 0 means a receipt was produced, even if it reports held series or no eligible series. A malformed manifest (including ambiguous IDs or duplicate JSON keys), a stale pin, or missing opt-in exits 1 with no receipt.

The toy license labels and citations are fixture data, not legal rights or bibliographic sources. The checker evaluates declared metadata only; it does not read image bytes, infer ROI geometry, authenticate citations or rights, contact a provider, or authorize a real release.
