# Synthetic economic-series acquisition receipt

Use this offline example to check whether two series can be compared as recorded, whether observations belong in country totals, and what to record when a fallback offers a different frequency. All entities, providers, series and values below are invented. The checker makes no provider requests and computes no totals or resampled values.

```json
{"series":[{"label":"Elm output","basis":"nominal","adjustment":"unadjusted","currency":"SYN-CREDIT","asOf":"2024-01-15"},{"label":"Elm output","basis":"real","adjustment":"seasonally-adjusted","currency":"SYN-CREDIT","asOf":"2024-06-15"}],"entities":[{"entity":"X-ELM","kind":"country"},{"entity":"X-REGION","kind":"aggregate"}],"observations":[{"entity":"X-ELM","period":"2022","asOf":"2024-01-15","value":null,"status":"suppressed"},{"entity":"X-ELM","period":"2023","asOf":"2024-01-15","value":0},{"entity":"X-REGION","period":"2023","asOf":"2024-01-15","value":80}],"request":{"frequency":"annual","primary":{"provider":"SYN-PRIMARY","status":"unavailable"},"fallback":{"provider":"SYN-LOCAL","status":"available-local","frequency":"quarterly","observations":[{"period":"2023-Q1","value":5}]}}}
```

With trusted, preinstalled Node.js, import `compareSeries`, `partitionObservations` and `recordProviderChoices` from [`scripts/check-economic-series-acquisition.mjs`](../scripts/check-economic-series-acquisition.mjs). Parse the JSON above as `example`; call `compareSeries(...example.series)`, `partitionObservations(example.observations, example.entities)` and `recordProviderChoices(example.request.frequency, example.request.primary, example.request.fallback)`.

- The shared label and currency do not make the two series comparable: basis, adjustment and as-of vintage differ. The receipt preserves both inputs, including their currency.
- Entity metadata, not the entity code, puts the aggregate in a separate list. The suppressed country-year remains null; the observed zero is the only input eligible for a country total. Eligible inputs do not establish that a total is complete.
- The receipt records the unavailable primary and the populated local response. Quarterly data are not selected for the annual request; no implicit resampling occurs.

Use the [held economic-series pages](held-economic-series-pages.md) to check pagination and distinguish missing periods from uncaptured rows. The same entity metadata can partition the checker’s captured observations; check pagination separately before interpreting country coverage or calculating totals.
