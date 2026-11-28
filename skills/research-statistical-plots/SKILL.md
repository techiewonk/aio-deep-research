---
name: research-statistical-plots
description: Render a reproducible statistical plot from a versioned results ledger and check numeric encodings, scales, labels, units, and accessibility against the source.
---

# Plot verified research results

Choose the form based on what the reader must compare. Keep the source ledger, plot command and export together. Check data mappings, units and axis scales. Do not invent intervals or inferential claims; label descriptive output accordingly. Use a tabular companion so the values remain available without the graphic.

The bundled synthetic pilot renderer takes up to 32 paired differences and generates a monochrome one-axis SVG: `node scripts/paired-plot.mjs RESULTS-LEDGER > plot.svg`. Every point identifies the pair and its difference. Confirm the rendered axes and zero reference and check the export against the same ledger used for the table.
