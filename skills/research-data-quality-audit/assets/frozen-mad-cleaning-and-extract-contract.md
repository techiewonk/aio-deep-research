# Replay toy cleaning decisions and dataset contract checks

From the **repository checkout root**, run:

```sh
node --test test/research-data-quality-audit/scripts/check-frozen-mad-cleaning-and-extract-contract.test.mjs
```

The tests call the import-only helper `scripts/check-frozen-mad-cleaning-and-extract-contract.mjs` in this skill. It works on in-memory fictional records only. It does not access a pipeline, export files, validate genuine approvals, or certify a dataset for inference. Exact replay scope: frozen packet `B-84b670ff4f6f8795`, fragments `F-435fdf5291acf332` and `F-70c47206e707dd39`. Original and consolidated criteria have separate tests.

## Review before changing a row

See [Review before changing a row](cleaning-decision-replays.md#review-before-changing-a-row) for the frozen MAD rule, reviewed dispositions, observed projection checks, and denominator comparisons.

## Check a toy extract without printing rows

See [Check a toy extract without printing rows](toy-extract-contract.md#check-a-toy-extract-without-printing-rows) for independent schema and freshness findings and the aggregate-only inference gate.
