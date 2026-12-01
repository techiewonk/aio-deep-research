# Reconcile a declared return

Use `reconcileReturn(plan, snapshots, content)` to check whether a fictional job's latest report and supplied output text agree with its pinned plan. This is an offline review, not a check of a live job.

## Bind the latest snapshot to the plan

- **Plan:** Supply a nonempty `jobId`, a lowercase SHA-256 `imageDigest`, positive safe integers for `resources.slots` and `resources.memoryUnits`, and a nonempty list of distinct output names in `outputs`.
- **Snapshots:** Supply reports for the same `jobId` in oldest-to-newest order. A snapshot can declare `status`, `imageDigest`, `resources`, and `outputDigests` keyed by output name. The checker preserves the supplied observations in order, but only the last snapshot is authoritative for this comparison. An earlier snapshot never fills in a missing field.
- **Content:** Supply a `Map` from output names to inert strings. For each expected name, compare the SHA-256 of its exact UTF-8 text to the digest in the latest snapshot. Keep a missing or invalid digest, absent content, and a mismatch distinct; report presence separately from identity.

A `completed` report gives a `reviewable` return only if the image, resource counts and every expected output match. Otherwise it is `discrepant`. A `failed` report is `reported-failed`, not independent verification of failure. An unknown or other nonterminal status, or no snapshot, leaves the return `incomplete`.

## Keep declarations separate from observations

A usable `declaredCostReceipt.units` is a nonnegative safe integer. Zero is a declared amount; no usable receipt means unresolved cost, not zero. Without a teardown report (`reported-completed` or `reported-failed`) with a note, teardown remains unknown. A teardown report does not prove cleanup. Budget pass and fail can be reported as declarations; unchecked budget review is unverified. Even a reviewable return does not verify billing, deployment, execution, permissions or scientific closure.

## Verify in the checkout

From the checkout root with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/scripts/check-declared-job-return-and-failure-mitigation.test.mjs
```

The return and terminal-binding cases use fictional records and check local interpretation only.
