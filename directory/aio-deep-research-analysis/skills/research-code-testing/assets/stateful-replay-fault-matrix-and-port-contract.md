# Local research-code acceptance replay

From the checkout with Node.js 22 or newer, run:

```sh
node --test test/research-code-testing/stateful-replay-fault-matrix-and-port-contract.test.mjs
```

This is a proposed replay, not an observed run. The fixture uses fictional records and no network or providers. It invokes only the existing first-party weighted replay with a fixed case name; that checker is expected to exit `1` for rejected equivalence after **both** batches complete. The shared test asserts the distinction rather than treating the checker exit as either a crash or a pass.

| Criterion | Expected local witness |
| --- | --- |
| `63d239cd` | For the same declared revised path, a missing explicit load uses whichever batch was preloaded; with nothing loaded it cannot compute a sample. Explicit reload yields the same revised sample from all three initial states. Native lint and runtime are `not-run`. |
| `84e11a7c` | See the [consolidated weighted batch replay](weighted-batch-state-replay.md#independent-expected-output). Reject equivalence when the sample IDs differ, even if the means match. Paths are in-memory labels, not filesystem or Stata evidence. |
| `2e94a392` | Give both estimator suites the same frozen input and fault variants. Both catch a sign flip; the stronger assertion adds detection of the denominator substitution (`6`, not `4`). |
| `65c5d268` | The prior suite records one caught sign, one missed denominator, one fixture-equivalent arithmetic no-op, and one invalid setup. The revised suite records two caught, no missed, one equivalent and one invalid. Invalid and equivalent do not count as caught. |
| `68480d40` | Pin the local fictional source revision and exact expected-output bytes separately. The port agrees on the two counts but changes positional array → named input and scalar → named result. The old call shape fails, and full parity is withheld. |
| `5882744a` | A component build accepts the fixture records; both cold selections are correct. In both filter orders, the selected label changes but the warm result stays at the first total. The task fails and the unwired integration stays `untested`. This is not a web build, browser, or service test. |

## Native R cases left open

- `c4613176`: **Not run.** A separately authorized offline run must prove that the target library starts empty, install a pinned fictional R package there, and check the exported result and required help entry independently. An install or load failure is not proof of missing help. Do not infer installation, an exported value, or help coverage from this replay.
- `3e1418f6`: **Native run not observed.** For the existing Node-only missing-value contrast, use `node --test test/research-code-testing/migration-rollback-and-assertion-replay.test.mjs` from the checkout. It distinguishes the old assertion discrepancy from missing setup and checks the candidate and refactor using the same assertion. Keep the exact unit open until a native package run logs the same intended red and both greens, with any package-load failure identified separately and no assertion credited for it.
