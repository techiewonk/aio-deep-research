# Revision-bound test gate history

A green wrapper or an old assertion does not verify a required check for the current candidate. Record the criterion definition, its revision and digest, the candidate, and what actually happened to the check. Keep missing coverage distinct from a check that ran and failed.

## Inspect the held examples

From the skill directory:

```sh
node scripts/check-revision-bound-test-gate-history.mjs job-history
node scripts/check-revision-bound-test-gate-history.mjs changed-units
node scripts/check-revision-bound-test-gate-history.mjs consolidated-retired-and-scanner
```

The checker accepts one fixed case name from the tables below. Exit `0` means it interpreted the held input, not that a gate passed. Exit `1` means invalid usage or a pin mismatch. Each input has its own SHA-256 of its serialized JSON in the checker and in the repository tests. The example takes no input paths or executable commands.

## Original cases

| Case | Expected observation |
| --- | --- |
| `job-history` | Queue, setup, and run are separate durations in seconds. The warm-to-warm pair moves from `7/5/30` to `3/4/20`, so the claimed savings are `4/1/10`. The cold-to-warm pair is excluded; the two scheduled receipts with the same failure remain visible. |
| `retired-and-scanner` | The retired regression fixture has no replacement. The scanner setup failed, the scan did not run, and findings are unknown (`null`), not zero. Both rows stay open. |
| `path-omission` | The wrapper passes, but path selection omitted the required check. Its row is open with `coverage-missing`. |
| `runtime-filter` | The leakage check maps to the exact definition and candidate but was filtered during the run. A green receipt for the other candidate does not count. The current row is open with `not-run`. |
| `partial-checklist` | Five criteria have four mapped checks: three passed, one is `planned-only`, and the fifth criterion is `unmapped`. The gate stays open. |
| `changed-missingness` | The same criterion ID now permits 2 rather than 10 missing values per 100 rows. The v1 green receipt observed 8 per 100 and has a stale definition binding. It does not verify v2. |
| `changed-units` | The same criterion ID changes from seconds to milliseconds. The v1 green seconds assertion has a stale definition binding. The matching v2 check is only a proposal; neither verifies the current criterion. |

## Consolidated cases

| Case | Expected observation |
| --- | --- |
| `consolidated-unit-only` | Only the unit check has a passing receipt. The seeded schema-rejection and independent-rerun gates both stay open. |
| `consolidated-retired-and-scanner` | A separately pinned example leaves the fixture without a replacement and scanner setup failure open. No clean scan result is inferred. |

## Evidence scope

The checker reads held synthetic receipts only. It does not run a scanner, target, path selector, schema validator, independent rerun, or pipeline. The history figures apply only to the matched example pair. For a separate exercise that actually computes on a local toy fixture, see [Test gate coverage for a synthetic study](owned-test-gate-coverage.md).

Repository checkout verification: `node --test test/research-code-testing/scripts/check-revision-bound-test-gate-history.test.mjs`. Observed on Node `v22.17.0`, Windows x64: 10 passed, 0 failed, 0 skipped. SHA-256 of the verified file bytes:

- Checker: `63d962a5f09685b48169125c43c6f4a6bfbf7eb10041184cd2e3c904ad519b37`
- Repository tests: `f09a1857d06d2cc53498ab9e13fe14a7eb8a935ca0846846242afa704f10c059`
