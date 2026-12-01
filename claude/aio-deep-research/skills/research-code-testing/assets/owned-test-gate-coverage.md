# Test gate coverage for a synthetic study

A passing unit test is not evidence that the input schema rejects malformed data or that an independent computation can reproduce a result. Record those checks separately and reject a plan that omits or skips either one. A passing gate also does not establish that requirements outside the gate are enforced.

## Run the example

From the skill directory, run these built-in Node commands. The checker accepts only its fixed seed and plan names; it takes no input paths or shell commands.

```sh
node scripts/check-owned-test-gate-coverage.mjs evaluate healthy
node scripts/check-owned-test-gate-coverage.mjs evaluate schema-violation
node scripts/check-owned-test-gate-coverage.mjs evaluate changed-result
node scripts/check-owned-test-gate-coverage.mjs evaluate healthy unit-only
```

The first command exits `0`. The next three exit `2` with structured failed-gate evidence. Exit `1` is a usage or execution error, not evidence that a check detected its intended defect.

## What the checks establish

| Seed or plan | Observed result |
| --- | --- |
| `healthy` | The unit check and input schema pass. A separate Node process recomputes the exact total `5` from the three pinned integer scores `2`, `-1`, `4`, without using the reported value or the unit test's sum helper. The gate passes. |
| `schema-violation` | The unit check passes, but the local schema rejects `rows[0].score` because it is a string. The rerun and split check are blocked rather than reported as failures. |
| `changed-result` | The unit check and schema pass, but the valid seed reports `6` and the rerun still computes `5`. This deliberately fails the reproduction gate. |
| `unit-only`, `without-schema`, `without-rerun` | The unit check passes, but each plan is rejected. Omitted gates are recorded as `not-configured`. |
| `skip-schema`, `skip-rerun` | Either required gate can be listed in the plan but not run. The plan is rejected and the check is recorded as `skipped`, not missing or failed. The optional second-runtime portability check is separately `skipped` even in successful runs. |
| `version-mismatch` | `version-alignment` checks exact equality with contract version `1.0.0`. Seed version `1.0.1` fails that check and blocks the gate (exit `2`); a successful rerun cannot override it. |
| `split-overlap` | `dataset-steward` owns the split rule in this toy example. The healthy seed passes and the regression seed fails on `p01` appearing in both train and holdout. |

The seeded required dependency boundary has no check: it is advisory-only and `unverified`. The required deletion policy is likewise `unverified`: both owner and check are missing. Neither rule is part of the executable gate. A passing synthetic gate leaves both open. No data is deleted.

## Evidence scope

Each seed's exact JSON bytes are pinned by a literal SHA-256 in the checker and independently asserted in the repository tests. The child process reads the same pinned input and reports its digest with the recomputed total. This is a second implementation of the arithmetic in a separate local process, not verification by a second person, CI provider, machine, or environment. The examples exercise a local fixture schema and toy plan records, not an external schema validator, a CI workflow parser, actual dependency or deletion controls, or release or service rollout.

Repository checkout verification (from the repository root): `node --test test/research-code-testing/scripts/check-owned-test-gate-coverage.test.mjs`. Observed on Node `v22.17.0`, Windows x64: eight tests passed, zero failed or skipped by the test runner. The `skipped` check results in the gate reports are separate from the test-runner count.

Evidence revisions (SHA-256 of file bytes):

- Checker: `db4a6b78833fe3fc8168838aff7f53c0ba3946e9859b4e8ed22252f8c7257dda`
- Repository tests: `b57d253e265ab6af4a48d8ceb2d250508fdbbc1a85f159e3cbf2b7b989b99a45`
