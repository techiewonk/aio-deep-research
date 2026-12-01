# Criterion closure coverage trace

Use this trace to distinguish a criterion with no declared case from a linked case with no observation. A matching output hash proves neither that a case ran nor that an observation still applies to the current criterion. An orphan case is visible but cannot cover any criterion.

## Inspect pinned evidence locally

Run `node --test test/research-task-contracts/scripts/check-criterion-closure-coverage-trace.test.mjs` from the repository root to replay the synthetic fixture. This runs assertions on records, not the cases described by those records.

The companion library [`traceCriterionCoverage`](../scripts/check-criterion-closure-coverage-trace.mjs) accepts `{ planBytes, planSha256, candidateBytes, candidateSha256, receiptBytes, receiptSha256 }`. Supply each record as a Node `Buffer` and obtain the expected SHA-256 pins independently of the bytes being checked. Each buffer must contain 1–16,384 bytes. Plan and receipt records use compact UTF-8 `JSON.stringify` encoding with `schemaVersion: 1`, no BOM, duplicate keys, or trailing newline. Candidate bytes are opaque and are hashed exactly, including any trailing newline. Each list accepts at most 32 rows.

- `plan.criteria` gives each criterion a unique `id` and a nonempty `definition` containing its expected behavior. The criterion digest hashes the exact UTF-8 bytes of the definition, with no trimming or normalization.
- `plan.cases` gives each case a unique `id` and a declared `criterionId`. Use `null` to record an orphan. An unknown criterion ID is an invalid link, not an orphan. Use a new case ID when the check itself materially changes; this library does not inspect case code.
- `receipts.receipts` contains at most one observation per declared `caseId`: `criterionId`, `criterionSha256`, `candidateSha256`, and `outcome` (`pass` or `fail`). Missing receipts are not assumed to pass. A receipt cannot create or replace a plan link.

A linked case is `unrun` if no receipt was supplied, `stale` if the receipt names a different criterion ID, definition digest, or candidate digest, and otherwise `evidenced` or `failed` according to the recorded outcome. A case with no criterion link stays `orphan`, even if a receipt exists. A criterion is `uncovered` with no cases, `open` with at least one linked case that lacks current passing evidence, and `evidenced` when all its linked cases have current passing receipts.

Review `openCriterionIds` and the individual case rows before any disposition. `refreshCaseIds` identifies stale linked receipts that need fresh independent evidence; the library does not request or run the checks. Pins verify byte integrity, not who wrote the receipt or whether the check is sufficient. An `evidenced` row is not closure, adoption, or release authorization.

## Two separate acceptance checks

| Check | Pinned fixture and expected trace |
| --- | --- |
| Original coverage | Three declared criteria: preserve zero, preserve missing values, and include a units label. The zero case has the only passing receipt. The linked missing-value case is `unrun`, the units-label criterion is `uncovered`, and the preview case is `orphan`. |
| Consolidated revision | Change only the zero criterion's tolerance from `0.10` to `0.05`; keep its ID, candidate bytes, and receipt bytes unchanged. The zero receipt becomes `stale` due to the changed definition digest and is the sole refresh candidate. The linked missing-value case stays `unrun`. |
