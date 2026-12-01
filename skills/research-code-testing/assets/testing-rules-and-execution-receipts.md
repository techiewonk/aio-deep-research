# Research code testing: focused local replays

From the checkout root:

```sh
node --test test/research-code-testing/scripts/check-testing-rules-and-execution-receipts.test.mjs
```

These first-party fixtures are synthetic controls. A passing test is evidence only for its exercised assertion. Record the checkout revision, exact fixture and checker hashes, command, status, and skipped boundaries separately when accepting a result.

## Defensive rule fixtures

- Opt in by declaring the fixture grammar, not by matching a pathname. Each nonblank record yields a fixture ID, original line number, rule ID (or skip reason), and status. Author a matched positive and negative pair before proposing a rule. Expect an unseeded `sample` finding and a literal-seed control in each of the JavaScript and Python fixture grammars. Do not infer support for another language or a computed seed. These line grammars are not parsers for full source files.
- `table-unit-v1` separates `emitTable` from `formatTable`: only the emitted table missing its `unit` field is a finding. Unsupported call shapes are `unchecked`; the helper is `out-of-scope`. A present field is not evidence that the unit is scientifically appropriate.
- `unit-mixing-v1` distinguishes dimension from scale. The toy worksheet maps `s` and `ms` to time, `m/s` and `km/h` to speed. Expect `36 km/h` to convert to `10 m/s`, speed plus time and seconds plus milliseconds to be findings, and explicit normalization to yield `2.5 s` in the scale-mixing control. Keep unsupported formulas visible as `unchecked`, never valid.

## Reuse: core and adapter boundary

The existing `F2 pure core` fixture has the two independent seeded local adapters (inbound data loaders), a common pure calculation, and a negative direct-import check. Reuse it rather than creating new adapters:

```sh
node --test --test-name-pattern="F2 pure core" test/research-code-testing/property-mutant-and-worker-fault-checks.test.mjs
```

The expected common result is `5`. The core receives a value from the caller, not an adapter import. There is no outbound I/O contract in this example; the throwing I/O sentinels mark intentionally unsupported paths. This is not evidence of production dependency enforcement or general-purpose isolation.

## Interruption and publication

- For the in-process job, only `complete` can publish a final value. Cancellation exposes no result. The replacement has a fresh task ID and records the canceled task ID and exact content-hashed checkpoint link; altered state or a different link is rejected. The checkpoint is recovery state, not a result. This does not exercise a service, durable checkpoint store, external cancellation, or parallel workers.
- The export fixture invokes only the fixed local Node entrypoint in a disposable directory. A complete export should return `0` with valid success JSON on standard output and no staging artifact. Invalid input should return `2`, diagnostics on standard error, no standard output, and no artifact. Injected interruption after an actual staging write should return `3`, no standard output, and a quarantine diagnostic naming `toy-export.partial.ndjson`; a retry cannot silently reuse or overwrite it. The run exercises Node streams, exit statuses and a local staging write; no shell signal, process crash, signal handler, or crash durability is covered.

## Fault-detection, retry and configuration receipts

- Require a healthy baseline before classifying variants. The weak positive-only assertion should catch the flipped sign but miss both the wrong denominator and the constant count. Separately record the no-op as equivalent on this fixture, the setup error as invalid, and the unreachable change as inapplicable. Neither equality on one fixture nor an error is proof that a mutation is safe or caught.
- Keep every attempt with its revision, order and fixture: prior all-pass, current ordered fail then retry pass, current isolated pass. Preserve the model's variability budget; report the comparison as `unstable` with attribution `unconfirmed`. Fixture work counters are not elapsed time. A retry pass is not a fix.
- Resolve the declared synthetic CLI, file and environment maps by key presence in that order. An explicit empty value wins; an absent value falls through. Record the effective value and layer for the one known nonsecret key. An undeclared ambient candidate is flagged by key only and never used as input. There is no read from the actual process environment.
