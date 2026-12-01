---
name: research-statistical-plots
description: Render a reproducible statistical plot from a versioned results ledger and check numeric encodings, scales, labels, units, and accessibility against the source.
---

# Plot verified research results

Choose the form based on what the reader must compare. Keep the source ledger, plot command and export together. Check data mappings, units and axis scales. Do not invent intervals or inferential claims; label descriptive output accordingly. Use a tabular companion so the values remain available without the graphic.

The bundled synthetic pilot renderer takes up to 32 paired differences and generates a monochrome one-axis SVG: `node scripts/paired-plot.mjs RESULTS-LEDGER > plot.svg`. Every point identifies the pair and its difference. Confirm the rendered axes and zero reference and check the export against the same ledger used for the table.

For the optional sharp-null demonstration, run `node scripts/randomization-plot.mjs VERIFIED-LEDGER EXPECTED-SHA256 > inference-plot.svg`. Use the digest from fresh pilot verification, not from an unreviewed replacement file. The static SVG labels the inclusive tails with hatching and includes a text description. Keep the companion CSV for exact counts.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
