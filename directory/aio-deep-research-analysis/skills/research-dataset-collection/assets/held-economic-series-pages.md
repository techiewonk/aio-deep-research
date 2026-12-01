# Held economic series pages

Check whether two held synthetic pages reconcile before interpreting which country-year periods are absent. The series, entity codes, dates, values, and declared fallback are invented; this example does not reproduce a provider's response format or authorize any provider access.

Use trusted, preinstalled Node.js 22 or newer. From this skill's directory, assign `page1` and `page2` the exact single lines below (excluding the fences and line endings). In a POSIX shell, run:

```sh
printf '%s\n' "$page1" "$page2" | node scripts/check-held-economic-series-pages.mjs \
  07f620bfb914dc5193a87d46d2d2a59f0e9772c085cfae587a3000b3c693be4d \
  9ec0e58898d6dcb11cf120b2b30372aeec38c54c5b1fa6ab08c1eddde73f86ce
```

Each SHA-256 binds one page's UTF-8 bytes, not the separator. Use LF framing, no BOM or CR, and compact `JSON.stringify` output without reformatting. Do not regenerate a pin just to make a changed page pass. The checker accepts at most 8 KiB and 32 rows per page. To replay incomplete pagination, pass only `page1`, with both original pin arguments unchanged.

### Page 1 (535 bytes)

```json
{"kind":"synthetic-economic-series-page","schemaVersion":1,"page":1,"pageCount":2,"totalRows":6,"request":{"series":"SYNTH-INDEX","country":"X-ELM","frequency":"annual","periods":["2021","2022","2023"],"asOf":["2024-01-15","2024-06-15"],"fallbackFrequency":"quarterly"},"rows":[{"entity":"X-ELM","aggregate":false,"period":"2021","asOf":"2024-01-15","value":10},{"entity":"X-ELM","aggregate":false,"period":"2022","asOf":"2024-01-15","value":null},{"entity":"X-REGION","aggregate":true,"period":"2023","asOf":"2024-01-15","value":80}]}
```

### Page 2 (530 bytes)

```json
{"kind":"synthetic-economic-series-page","schemaVersion":1,"page":2,"pageCount":2,"totalRows":6,"request":{"series":"SYNTH-INDEX","country":"X-ELM","frequency":"annual","periods":["2021","2022","2023"],"asOf":["2024-01-15","2024-06-15"],"fallbackFrequency":"quarterly"},"rows":[{"entity":"X-ELM","aggregate":false,"period":"2021","asOf":"2024-06-15","value":12},{"entity":"X-ELM","aggregate":false,"period":"2022","asOf":"2024-06-15","value":0},{"entity":"X-ELM","aggregate":false,"period":"2023","asOf":"2024-06-15","value":15}]}
```

### Read the receipt

- The two verified pages reconcile six rows. Each observation gives its page and JSON Pointer. Keep `X-REGION` flagged as aggregate and separate from country coverage or totals. In the January vintage, `X-ELM` for 2022 is present with literal `null`; the June vintage's `0` for that country-year is a distinct observation.
- The 2021 country observation changes from 10 to 12 across the two as-of dates; neither replaces the other. Only January lacks a 2023 country row. A present null is not an absent period.
- With page 2 missing, or if both verified pages do not reconcile to the declared row total, the checker returns an `incomplete` receipt and exits 1. The receipt preserves captured rows but uses `missingPeriods: null` for each vintage because unseen rows cannot establish absence. Wrong pins, misnumbered pages, and malformed input exit 1 without a receipt.
- The quarterly fallback is rejected for an annual request. This compares declared frequencies only; the checker never selects a fallback, resamples, fills gaps, or computes country totals. Exit 0 means pagination reconciled, not that missing periods were filled or the fallback was accepted.
