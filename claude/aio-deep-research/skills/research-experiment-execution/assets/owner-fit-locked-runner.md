# Locked two-unit experiment fixture

From the repository checkout root, with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/scripts/check-owner-fit-locked-runner.test.mjs
```

The test uses a private temporary directory. It runs two small in-process calculations on fixed synthetic pairs; it does not spawn commands, install anything, or access a provider. Experiment execution owns this fixture because it freezes run inputs, executes the calculations, records each attempt, and hands off verified output bytes. Checkpoint inspection alone would stop at a resume plan.

1. **Lock and start.** `lockFixture` writes `lock.json`, binding the ordered units, fixed pairs, review stop, runner, and [existing gate checker](../../research-task-contracts/assets/independent-work-order-gates.md). The first `advanceFixture` computes paired differences, writes its attempt and an exact SHA-256 receipt, then stops. No second attempt exists yet.
2. **Review and resume.** A separate test step checks the first result and authors a fictional review decision. It binds the lock, next unit revision and action, and exact receipt bytes. The runner issues no review decision. An absent or stale receipt or gate stops the run without writing; an exact denial also stops it. Restore the original receipt rather than replacing it with a new assertion. With a matching review record, the runner summarizes the saved differences without repeating the first calculation.
3. **Inspect the inventory.** `inventory.json` lists byte digests for both attempts, the lock, the receipt, and the gate. The test independently hashes the files and checks that advancing a completed run creates no new attempt. A zero total is a completed output. Changing the second attempt after completion blocks verification.

Every result reports `authenticatedApproval: false`. The review is a fixture record written outside the runner, not evidence of a real human's identity, authority, or consent. This is not a generic workflow engine. Use a private directory and one writer at a time; the files persist across calls, but the fixture does not promise transactional recovery after interruption. A partial or inconsistent record must be inspected, not overwritten by the runner.
