# Test boundary substitutions

Credit a test only for the behavior it exercised. A helper can verify export bytes without exercising the command, the filesystem, or the host’s save dialog. Record the acceptance criterion, test level, exact input and test revisions, observed assertion, and any bypassed or substituted boundary. Treat planned checks as unverified and unavailable runtimes as blocked, not as passing tests.

## Replay the local cases

From the package root with Node.js 22 or newer:

```sh
node skills/research-code-testing/scripts/check-test-boundary-substitution-coverage.mjs evaluate exclusion
node skills/research-code-testing/scripts/check-test-boundary-substitution-coverage.mjs evaluate shared-gate
```

The checker accepts only the case names below. Each case has its own pinned synthetic input bytes. The report gives `inputSha256` and `checkerSha256`; `planned-check` also gives the reused split checker's revision and seed digest. An `observed` row exposes a value for comparison with an independent expectation. Exit 0 means the replay completed, not that every criterion passed or that the work is ready to release.

| Case | Observed on the pinned fixture | Still needed |
|---|---|---|
| `exclusion` | Export unit returns the exact CSV for permitted values `2`, `4`. | A negative fixture with mixed permitted and withheld rows; assert that allowed rows are present and withheld rows are absent before release. |
| `merge-identity` | A seeded change joins by position instead of key. Cardinality passes at two rows; the separate membership diagnostic fails for both `a` and `b`. | Check per-key group membership through the production merge path. A count assertion cannot cover that gate. |
| `risk-map` | Fixture checks detect split overlap `b`, a missing measurement at index `1`, and duplicate ID `a`. | The high-risk join remains blocked pending cardinality and unmatched-key checks. |
| `dialog-tier` | Export unit returns the exact CSV for `-2`, `5`. | Native save dialog is blocked; observe it and its result on the intended host. |
| `cli-substitution` | A direct helper call produces exact CSV for `2`, `3` through an in-memory writer. | Invoke the real command and inspect the resulting file. Neither the command entry point nor file output ran. |
| `planned-check` | The reused split check passes with no overlap on its pinned fixture. | The planned missing-value policy unit check did not run; the retired overlap fixture has no replacement. |
| `storage-delivery` | Calculation returns `5`; storage and delivery were both replaced with callbacks. Only the calculation gets coverage credit. | Verify a durable write and readback and a real delivery handoff and receipt. |
| `missing-runtime` | Export unit returns the exact CSV for `6`, `1`. | The target-runtime export is blocked in the fixture; verify it in the required runtime. This replay does not probe that runtime. |

The repository regression test that asserted these outcomes had SHA-256 `c58bb1408ab22759446fe3b5718b04566bae37595dc480a9ddc9e30fb190a966`. The corresponding checker file had SHA-256 `7df1f4a822e7d10c9fb82e95fdbbd0b639738fee2bc216a1e529d9069411a8b3`. Rerun and record new revisions when either changes.

## Shared gate: retired evidence and scanner setup

Run `shared-gate` separately from the behavior cases. It reports two open blockers: a retired fixture with no replacement and an injected setup exception before any scanner assertion. `findings: null` is no result, not zero findings. To clear the real gate, run a suitable replacement fixture and obtain a completed scan in the intended environment. The replay did not launch a scanner, exercise a native dialog, or access real storage or delivery.
