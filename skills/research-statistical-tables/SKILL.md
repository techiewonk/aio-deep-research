---
name: research-statistical-tables
description: Generate a reproducible numeric results table from a versioned analysis ledger; use when a research result needs a machine-readable tabular export.
---

# Generate a research results table

Use the verified ledger, not values copied from a draft or plot. Choose which metrics to show and preserve units, denominator and inference status. Record the exact ledger digest and distinguish missing values from zero. For real studies, retain the applicable interval, model and reporting requirements; this bundle's local renderer handles only the paired synthetic pilot format.

Run `node scripts/paired-table.mjs RESULTS-LEDGER > table.csv`. Record the command, validate the header and row values against the source ledger, and preserve both the ledger and export. A stale or internally inconsistent ledger returns to analysis instead of being fixed in the table.
