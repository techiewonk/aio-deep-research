---
name: research-statistical-tables
description: Generate a reproducible numeric results table from a versioned analysis ledger; use when a research result needs a machine-readable tabular export.
---

# Generate a research results table

Use the verified ledger, not values copied from a draft or plot. Choose which metrics to show and preserve units, denominator and inference status. Record the exact ledger digest and distinguish missing values from zero. For real studies, retain the applicable interval, model and reporting requirements; this bundle's local renderer handles only the paired synthetic pilot format.

Run `node scripts/paired-table.mjs RESULTS-LEDGER > table.csv`. Record the command, validate the header and row values against the source ledger, and preserve both the ledger and export. A stale or internally inconsistent ledger returns to analysis instead of being fixed in the table.

For the optional sharp-null demonstration, run `node scripts/randomization-table.mjs VERIFIED-LEDGER EXPECTED-SHA256 > inference-table.csv`. Supply the digest from fresh pilot verification. The CSV keeps the exact assignment multiplicities and tail fraction; it is the text companion to the null distribution plot.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Publishing is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
