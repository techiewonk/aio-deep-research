# Offline experiment record reconciliation

Use these checks when you already have local records and need to distinguish declared state from evidence tied to a specific attempt, job, result, or revision. The examples are fictional tile-sorting records. The helpers consume in-memory records only; they do not launch, poll, fetch, deploy, conduct an experiment, or authorize a next action.

## Review the records

| Check | What to supply | What the receipt holds or distinguishes |
| --- | --- | --- |
| `inspectBatch` | Frozen condition IDs, waves, predecessor IDs and seed lists; a total attempt cap; ordered attempt records; separate retry intents. Append any terminal observation with the original attempt ID, condition, seed and evidence locator. | Reuses the attempt ledger for terminal accounting. Resource failures consume capacity, unconfirmed attempts reserve it, and later waves wait for prior seeds to pass. A retry intent sharing an in-flight condition is ambiguous, not a second launch. Terminal observations resolve an attempt without overwriting or charging it twice. A recorded retry must point to its preceding resource failure and, if applicable, the terminal observation that established it. |
| `inspectReturn` | A pinned job ID, image digest, resources and required output names; ordered status records and named local UTF-8 outputs with their own job ID. | Reuses `reconcileReturn` for image, resource and content digest checks; separately rejects inconsistent job identity. A provider-style completion report with absent content or an invalid binding stays discrepant. A full match is locally reviewable, not proof of deployment. |
| `reviewRecovery` | A corrected export revision, incident and response-owner references, a temporary recovery check, affected consumers with export/rebuild revisions, and a preventive action with an owner, check and due day. | Separates temporary recovery, held consumers and preventive closure. Rebuild checks must match the corrected revision; prevention requires its own passing check on that revision even when recovery or rebuilding passed. Due days are supplied fixture ordinals. |
| `reviewAnalysis` | The frozen test specification, run and claim rows supported by `reconcileResults`; optional evidence via `reruns` and `figures` lists (empty when no corresponding records are supplied). | Keeps an omitted null, unrun plan slot and unplanned result as distinct rows. A numeric tolerance match does not upgrade an exploratory result or renew stale interpretation. The figure check compares the displayed count and analysis unit with independent N, and the caption's p value and adjustment label with the adjusted ledger value. It reports the exact offending field locators; it does not compute either statistic. |
| `reviewAmendment` | The existing held-out and iteration records, plus an exact proposal and revision, declared approval of its amendment, a checked ablation outcome, and their declared order around the change. | Missing, stale or late evidence keeps the proposal pending. Matching evidence records the next review decision (continue or exit), not actual approval or implementation. |
| `reconcileCost` | Unique run manifests with usable output counts, and charge rows in one declared integer unit. Tag a row to a run or supply exact amounts per run for a shared charge. | Requires shared parts to conserve their charge; keeps untagged lines outside allocated cost. A per-output rate uses allocated cost and usable outputs only, with `null` for zero usable outputs. |
| `coverGrid` | Unique labels on each planned axis and at most one receipt for each declared pair. | Lists all planned pairs as pass, failed, blocked or missing. Only a passing receipt can supply a finding; missing is not a null result. |
| `inspectStatus` | A current job and baseline job, metric and comparison pins, a capture cap, and ordered status records. The matching local result is JSON text bound by a digest, repeating the job, metric, comparison, step and value. | Preserves earlier matched observations even when the latest is unreconciled. Completion requires matching local evidence; a delta requires a matching baseline at the same step. Two consecutive matched running observations with no step advance are stalled; an unreadable latest source is unknown. Continuation stays blocked at the capture cap. |

## Replay in the checkout

From the repository root with Node.js 22 or later:

```sh
node --test test/research-experiment-execution/offline-experiment-record-reconciliation.test.mjs
```

The shared test covers both held and reviewable outcomes. Its records simulate declarations and local consistency only. A passing replay cannot establish who approved a real change, authenticate a receipt, measure live elapsed time, verify an external service, or independently validate a research claim.
