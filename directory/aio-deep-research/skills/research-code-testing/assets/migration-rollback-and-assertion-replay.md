# Migration and regression fixtures

From the repository checkout, use Node 22.13 or newer (with `node:sqlite` enabled) and run:

```sh
node --test test/research-code-testing/migration-rollback-and-assertion-replay.test.mjs
```

The test uses an in-memory SQLite database and small, self-contained JavaScript fixtures. It requires no real dataset, external dependency, or R runtime. The `node:sqlite` experimental warning on Node 22.17 does not imply a failed check. To replay the existing join-count check separately, run `node --test test/research-data-quality-audit/scripts/check-join-grain.test.mjs`; that check verifies declared key counts, not row contents or rollback.

## Fixture contracts

The IDs below are the criterion SHA-256 prefixes in bundle `B-c7ca0a86d348812d`. For a replayed unit, the test prints a stable SHA-256 of its JSON evidence with distinct `original` and `consolidated` fields. That hash binds the recorded output, not the truth of any claim outside this fixture.

| Criterion | Original witness | Consolidated witness |
| --- | --- | --- |
| `dd329407` | Compare ordered join rows and group totals before and after SQLite migration. Reject the injected duplicate with multiplicities `2,2,1`. Roll back the rejected transaction and check the pre-transition queries. | Also reject the injected orphan with multiplicities `1,1,0`. Verify one match per observation on forward migration, and exact restoration of rows and totals on reverse migration. |
| `c4613176` | **Not run.** The frozen R package was not installed, exported result was not observed, and help coverage was not assessed. | **Open.** Requires a separately authorized offline install into an empty local library, then independent observations of the known export result and missing required help. |
| `163f0e79` | On the old conversion rule, `2 s` yields `2` instead of `2000 ms`. The same assertion and the existing millisecond and zero cases pass on the candidate and refactor. | Replay all three revisions and reject a missing-dependency setup failure with no assertion executed. |
| `1aeafcf1` | The missing-dependency run has no checks. With setup complete, the old rule gives `2` for `2.5` instead of `3`; verify the candidate and record the passing refactor disposition. | Require exactly that red discrepancy, both greens, and a separate setup-error status. |
| `3e1418f6` | **Open.** The R toy package/testthat run and package-load failure were not observed. | The Node-only missing-value rule replay detects old count `3` instead of `2`, verifies candidate and refactor greens, and rejects synthetic setup failure. It is not an R package result. |
| `638586d3` | The old validator accepts `-1`; the candidate and refactor reject it with the same assertion while continuing to accept `0` and `3`. | Require that red/green pair, passing refactor, and no credit for a missing dependency. |
| `992aee79` | The frozen denominator check detects old denominator `3` where exclusion requires `2`; the candidate gives `2`. | Verify refactor green as well as candidate green, and reject setup failure as red. |
| `b19715be` | Check the literal fixture and revision pins before executing the same frozen assertion: the old code yields `3000` instead of `30`, the candidate yields `30`, and missing setup yields no assertion result. | Also check the pinned refactor is green with the same assertion. |

The migration exercises only the seeded schema and queries, not a production datastore or query plan. The regression revisions are local fixture functions, not external checkouts. A red result comes from the anticipated assertion discrepancy after successful setup; an unexpected execution error fails the test instead of serving as regression evidence.
