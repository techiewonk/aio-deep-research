# Export recovery evidence

## Digest-pinned timeline

Use `reviewRecovery(plan, evidence)` to review a held export from fictional receipts. It builds on the [attempt retrospective](campaign-replay-and-attempt-retrospective.md#attempt-review): order incident receipts by timestamp, keep the cause a hypothesis, and track prevention separately. Pin the incident owner, the hold receipt, and distinct original and corrected revisions and digests.

1. **Classify impact.** Keep a roster of consumers and their old output digests. A consumer pinned to the stale export is verified impact within the supplied record and stays held. A consumer with an unknown input digest is suspected impact and stays under investigation.
2. **Check the corrected export.** Require a passing `export-qc` receipt after the last incident receipt, pinned to the corrected revision and digest. Checking the corrected export does not clear consumer holds.
3. **Check each rebuild.** Require the rebuild to follow export verification, consume the corrected input digest, and produce a different output digest from the original consumer's. Require a later passing `consumer-qc` receipt pinned to that rebuilt output digest and the corrected revision.
4. **Check prevention separately.** Require a passing receipt for the named preventive check, pinned to the corrected revision and digest and later than export verification. Reviewer tokens must differ from the accountable owner token (the prevention owner for the preventive check). This catches some misfiled receipts; it neither authenticates reviewers nor establishes organizational independence.

In the worksheet fixture, the interruption log at minute 2 precedes the hold note at minute 7, even when supplied in the opposite order. Checking the corrected export leaves the derived table and draft totals held and the scratch note suspected. A same-time or stale consumer check cannot clear a hold. Both checked rebuilds close the known impact in the fixture; only the separate preventive receipt verifies prevention in the fixture. None of these checks releases a real export or verifies a real recovery.

From the repository checkout, run `node --test test/research-experiment-execution/scripts/check-recovery-cost-and-simulation-replay.test.mjs` to replay these expected results.
