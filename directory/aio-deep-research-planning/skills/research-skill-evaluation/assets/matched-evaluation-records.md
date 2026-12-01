# Matched evaluation records

Use this exercise to compare pre-recorded variants of fictional inventory notes. It checks record consistency, two editing scores and an estimated cost ledger. It does not run variants, approve exemplars, or select a revision for release.

From the checkout root, run the shared fixture:

```sh
node --test test/research-skill-evaluation/matched-evaluation-records.test.mjs
```

## Bind and reconcile the worklist

`variantWorklist(inputs, slots)` hashes four exact UTF-8 strings: `brief`, `fixture`, `baseline` and `rubric`. Each slot has a unique `id` and `workspaceId`; all three slots share the same input pins. Each receipt repeats the slot ID, its workspace ID, and all four pins, and supplies a local `evidence` reference. `reconcileVariantReceipts` reports mismatched fields instead of accepting stale results. A missing receipt is `pending`. Use `matched-record` results for scoring; that status confirms fields match the plan, not that the evidence reference has been verified. The workspace IDs are logical allocations only. Real workspace isolation, worker execution and permissions are not tested.

## Compare eligible candidates

Reuse `rankRevisions` for the selection receipt. Freeze the rubric, exact case/seed set and ordered secondary metrics. Supply one revision with its bytes, evidence reference and per-seed scores for each arm. Exclude a missing-seed or different-rubric arm before comparing pass counts and secondary metrics. The fixture has one decision in which equal pass counts favor lower cost, and one in which the remaining arms still tie and retain their evidence references and byte digests. Do not promote either tied revision. `checkSelection` checks the chosen revision's bytes before review; it is not approval.

## Keep editing scores separate

`compareEditingExemplars` takes two fixture-approved style IDs, frozen cases and both conditions' supplied output records. A case includes input text, an atomic claim allowlist and an exact heading for the toy register rubric. Each condition supplies one output per case with the correct input SHA-256, explicit claims, observed heading and evidence reference. Report unsupported claims out of claims checked, and register passes out of cases checked. A good heading cannot offset an invented claim, nor can supported claims offset a register miss. This checks structured fictional outputs only, not arbitrary prose, live editing, or human approval.

## Replay a phase cost cap

`workflowCostLedger` takes an ISO calendar date (`asOf`), dated local cards, one attempted phase and later planned phase IDs. Choose the latest card effective on or before `asOf` and pin its date and integer toy rates by digest. The existing `estimatePhase` prices disjoint uncached input, cached input and output counts at that card's rates for every attempt, including the retry. The fixture's estimates are 16 and 11 toy credits; the retry pushes the total above the cap of 25. Preserve each latency and their sum (155 ms of attempt latency, not wall-clock time). Record the subsequent review as `not-run` in the replay and keep unobserved latency and actual billing unknown (`null`). A cost estimate is not a bill, and the ledger does not enforce a live cap.
