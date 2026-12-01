# Local reproduction review

Keep target selection, replay readiness, and result comparison separate. A startup demo does not establish a metric result. A valid protocol does not mean a rerun happened. Matching numbers do not establish agreement when the sample changed.

From the checkout root, run the shared offline fixture:

```text
node --test test/research-result-reproduction/scripts/check-clean-replay-and-reproduction-target.test.mjs
```

The fixture calls `scripts/check-clean-replay-and-reproduction-target.mjs` with fictional records. It reuses the owner's seeded toy replay, target inventory, and population comparison rather than replacing the existing reproduction worklist.

## Review the target and bind the protocol

- `reviewReproductionTarget` classifies the documented entry points by purpose and selects the unique smallest evaluation scope for the named metric. If a paper passage and the selected config disagree, the receipt preserves the exact wording or setting, locator, and revision of each. Leave the discrepancy open. In the fixture, a substitution requires both a written decision bound to that conflict and a separate fictional grant bound to the decision. The receipt labels the result `modeled-authorized-substitution` and keeps the conflict visible. Fixture data cannot authorize a real substitution.
- `bindProtocol` records the claim, both measurement definitions, comparison rule, and controls before results are reviewed. An exact target requires matching code, inputs, procedure, environment, and evaluation identities, the same measurement, a pinned seed, and a fixed absolute tolerance. An unknown environment leaves the protocol open. A statistical target binds a same-measurement interval criterion, a predeclared method, and a distinct seed schedule. A conceptual target can change the measurement, but must explain the change and state the contrast and expected direction. `protocol-bound` is a plan status, not an outcome.

## Check replay readiness and compare records

- `cleanReplay` matches the declared clean kernel, lock digest, exact offline dependency digests, and seed tuple. A stale kernel or missing dependency blocks generation and comparison; there is no fallback. The prior output is hashed for traceability, never modified or used as a baseline. Only after all gates pass does the seeded JavaScript toy generate and compare fresh output digests.
- `compareImplementationReceipts` binds the named metric, definition revision, and unit. It treats unique sample IDs as an unordered set and reports missing and added IDs. A dropped ID is sample drift even when the estimates coincide. Only on the same sample does the receipt report whether the numeric difference is at or below the fixed absolute tolerance.

This fixture does not start a notebook, restore packages, inspect a live kernel, execute a second native implementation, authenticate an approval, or verify a real research result.
