# Independent work-order gates

Use this check when a workflow has separately reviewed work orders and local checks that do not depend on either order. A passing check is evidence, not a release decision. A pending decision on one order does not hold an unrelated check.

## Record the boundary

- **Plan:** `schemaVersion: 1` and `workflowSha256` pin the workflow revision. Each `workOrders` row names `orderId`, `revisionSha256`, `actionSha256`, and the complete set of `checkIds`. Pin the exact reviewed action scope (including any destination or payload that matters) before assembling the record. Change the action digest when that scope changes.
- **Checks and receipts:** Each `checks` row names `checkId`, its selected `toolId`, `revisionSha256` for the check specification and its inputs, `evidenceSha256` for the expected evidence, and `scope` (`work-order` or `independent`). Do not mark a check independent if it requires any order's output or decision. A receipt repeats the four check pins and records `status: pass` or `fail`. Only a matching passing receipt satisfies a requirement. An omitted receipt is `missing`, and a receipt with different pins is `stale`.
- **Declared decision:** A `releaseDecisions` row names its `decisionId`, `orderId`, `outcome` (`approved` or `denied`), `workflowSha256`, `orderRevisionSha256`, `actionSha256`, and the complete set of four-field check pins in `checks`. Compare sets, not their ordering. No other order or check can inherit the decision. Omit the row when no decision has been recorded.

Call `checkIndependentWorkOrderGates(plan, selectedNativeToolIds)` from `scripts/check-independent-work-order-gates.mjs`. Supply the selected existing local tool IDs separately from the plan; tool IDs are labels, never commands. The checker compares declared records, not the original artifacts or the identity or authority of the decision maker. It does not run checks, verify tool installation, dispatch work, or release anything. Shared order checks and dependency graphs are outside this slice.

## Read the result

`approval-bound` means an exact approval is on record and every required receipt passes. `awaiting-decision` remains possible even if every receipt passes. `stale-decision` means the recorded decision does not match the current workflow, order, action, or check pins. `checks-not-satisfied` means the approval matches but at least one receipt is missing, failed, or stale. An exact denial appears as `denial-recorded`. None of these states grants permission or records an actual release.

Independent checks are reported separately: a current pass is `pass-recorded`; otherwise they stay `eligible` for local checking. In the synthetic fixture, the inventory order has a bound approval, the manifest order has a passing receipt but still awaits a decision, and the labels check remains eligible without having been run.

Run the standalone synthetic test from the repository root with `node --test test/research-task-contracts/scripts/check-independent-work-order-gates.test.mjs`. It uses Node's built-in SHA-256 on fixed strings and no live tools beyond Node, external inputs, or transfers.
