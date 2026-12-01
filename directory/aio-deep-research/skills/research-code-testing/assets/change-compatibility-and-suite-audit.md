# Local change acceptance checks

From the checkout root, use Node 22.13 or newer with `node:sqlite` enabled:

```sh
node --test test/research-code-testing/change-compatibility-and-suite-audit.test.mjs
```

The following are expected results, not observed acceptance. The replay uses only fictional records and an in-memory SQLite database. Diagnostic hashes bind the JSON results; record the checkout revision and the exact hashes of the files used when accepting a run.

| Fixture | What to verify |
| --- | --- |
| Rename reconciliation | Preview all three approved call changes and list the excluded quoted literal separately. A partial application leaves `c.js` unresolved; a complete application leaves no unresolved call. Both runs retain the excluded literal in `note.js` and bind the before/after snapshots. The one-token file grammar is not a source parser; no source is evaluated or edited. |
| Mixed-version records | The legacy reader still reads its original receipt and rejects v2; the new reader handles both versions but rejects v2 without units. A missing v1 unit appears as `unknown` in the read view, not in the original receipt. Migration preserves receipts and provenance; a broken reversal blocks the release and names `r-a` at revision `a-01` and the lost field. |
| Participant/visit migration | Preflight rejects duplicate participant IDs (join counts `2,2,1`), a dropped referenced column, and a text-valued rename that violates both consumer contracts. The safe rename uses explicit aliases for old and new consumer views. It preserves one join per visit, the per-participant counts `2,1`, the query rows, and foreign-key integrity; reversal reproduces the logical pre-migration digest. |
| Filter behavior | Flag the seeded fixed-wait and shared-state choices. Each probe starts with its own cache. Either fixture order exposes stale second-filter results despite a green shape check; keying the cache by filter returns the expected state in both orders. No real browser, timing measurement, build pipeline, or unwired integration is tested. |
| Suite audit | Replace the load-only and retry-only tests, keep the protected calculation and sole lineage assertion, and remove the response-shape duplicate only while the surviving same-path assertion catches the same fault. Preserve both retry attempts. The one-line marker shows that reaching a line does not assert its missing-input result: with unchanged scope the added assertion catches the seeded wrong outcome. Decline coverage comparisons across revisions. This marker does not measure native runner coverage. |

For the existing orphan and rollback case, reuse the targeted checkout command rather than duplicating that migration:

```sh
node --test --test-name-pattern="F1 migration: seeded joins" test/research-code-testing/migration-rollback-and-assertion-replay.test.mjs
```

Expect the duplicate and orphan candidates to be rejected and rolled back, with the original queries still returning their expected rows and totals. The valid forward and reverse case should preserve the intended multiplicities and restore those rows and totals. Neither SQLite fixture establishes production migration safety.
