# Offline reproduction handoff

Use these receipts before planning a rerun. They distinguish gaps in a reported method, failures in a numerical comparison, and conflicts in a proposed workspace layout. They consume declared records, not live state. For comparing two recorded runs and their identities, use the worklist in the [reproduction skill](../SKILL.md).

From the checkout root, replay the single fictional handoff fixture:

```sh
node --test test/research-result-reproduction/offline-reproduction-handoff.test.mjs
```

## Reconstruct the reported method

Give `reconstructMethod` a `paperRevision`, `reportedSteps` with distinct IDs and locators, and `ordering` edges (`before` and `after`). A `reported` edge needs a locator; an `inferred` edge needs a reason. Listing the steps does not establish their execution order. The candidate order is returned only if the edges give one unambiguous sequence. Inferred edges never become reported evidence.

For each required parameter, give its `name`, `step`, `checkedAt` locator, and either a located `reported` value or `null`. Supply any adaptation separately as `proposed` rows with `name`, `rule`, and `rationale`. The fictional shelf-inventory paper gives two located steps but no explicit order or stratification rule. A proposed grouping belongs to the adaptation and does not fill the paper's gap. The procedure remains `not-replication-ready`. Even `documentarily-specified` describes the supplied record only; no rerun was performed.

## Check resolution and quality separately

Give `meshReceipt` a plan with three increasing resolutions, distinct mesh digests, one pinned solver digest, a metric ID and unit, an absolute tolerance, and a minimum quality score on [0, 1]. Fix the plan before reading the observations. Observations must match the corresponding mesh, solver, and metric declarations. The receipt retains the expected and observed pins, both adjacent differences, and each resolution's quality flag. A known excessive difference is nonconvergence; a missing or unbound comparison cannot establish convergence. Quality is assessed independently.

The square-grid example exceeds the difference tolerance and also fails quality at the middle resolution. The finest row does not override either failure. An in-bounds receipt is limited to the declared toy measurements: no mesh generation, solver execution, or independent verification is implied.

## Review concurrent reruns and teardown

Give `rerunWorkspaceReceipt` each planned rerun's `id`, `workspace` ID, and `output`. Supply located workspace records with `id`, `site`, explicit boolean `dirty` and `unmerged` fields, and a recovery pointer if there is work to retain. The helper reuses the checkout's existing retention check for dirty and unmerged state. Unknown state also blocks teardown. Preserve a supplied pointer in the receipt; if none was supplied for retained work, report that gap instead of assuming it is recoverable.

The fixture treats outputs as virtual paths in one shared root. It compares slash variants, case, and dot segments, rejects traversal and out-of-format paths, and flags both direct and parent/child conflicts. Two runs also cannot share the same declared workspace concurrently. For the seeded pair, both reruns are blocked by the shared output, and the workspace with unmerged notes is retained with its pointer. Giving the runs distinct outputs does not clear the retention decision. No path is resolved on disk, no pointer is opened, and no scheduling or teardown is performed. `no-declared-conflict` and `no-retention-flag` are not permissions to act.
