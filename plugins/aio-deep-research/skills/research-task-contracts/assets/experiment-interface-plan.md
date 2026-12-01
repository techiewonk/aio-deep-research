# Pre-coding experiment interface plan

Map the approved experiment inventory to proposed file/function signatures before asking for coding approval. Use the adaptation path for a reviewed local baseline (record its exact revision and the parts to change) and the new-code path where there is no accepted baseline. Both paths need explicit experiment-to-module mappings. Do not omit an experiment to make a plan pass: keep it in its affected slice with `modules: []` until it has a mapping.

## Check declarations without running them

Use `checkExperimentInterfacePlan(bytes, expectedSha256)` from [the local checker](../scripts/check-experiment-interface-plan.mjs) with a trusted preinstalled Node.js runtime. Pass a `Buffer` of compact UTF-8 `JSON.stringify` bytes (no trailing newline) and the independently recorded SHA-256 of the reviewed record. Do not compute the expected pin from a newly received record and accept it without review. A pin mismatch or malformed record throws; a valid but blocked plan returns findings.

```json
{
  "schemaVersion": 1,
  "slices": ["report", "docs"],
  "modules": [
    {"file": "score.mjs", "name": "score", "slice": "report", "parameter": "rows", "inputShape": ["n", 1], "returnShape": ["n", 2]},
    {"file": "report.mjs", "name": "consume", "slice": "report", "parameter": "scores", "inputShape": ["n", 3], "returnShape": ["n"]}
  ],
  "experiments": [
    {"id": "e-score", "kind": "new-code", "slice": "report", "modules": ["score.mjs#score", "report.mjs#consume"]},
    {"id": "e-control", "kind": "new-code", "slice": "report", "modules": []}
  ],
  "edges": [{"from": "score.mjs#score", "to": "report.mjs#consume"}],
  "environment": [{"id": "data-access", "slice": "report", "status": "pending"}]
}
```

The checker reports both signatures, an `unmapped-experiment` for `e-control`, a `shape-mismatch` from `score.mjs#score` to `report.mjs#consume` for `scores` (`["n", 2]` supplied vs `["n", 3]` expected), and `unapproved-environment` for `data-access`. `report` stays blocked until each finding is resolved; `docs` has no blocker in this declaration. For an adaptation feeding new code, declare `kind: "adaptation"` on the loader experiment and `kind: "new-code"` on the scorer experiment. An edge with `[2, 3]` from the loader feeding `[2, 4]` at the scorer blocks the scorer's slice. Fixing the dimensions does not approve a pending data-access check.

- Records are limited to 16 KiB and 32 entries per list. Use unique lowercase IDs, slash-separated lowercase relative `.mjs` paths, and `file#function` references. An experiment may only name modules in its own slice; edges can cross slices. A proposed signature has one named input and one return. Each shape has one to four dimensions, each a positive integer up to 1024 or the literal `"n"`. Shape comparison is exact by rank and axis; `"n"` is not a wildcard. Each destination parameter has at most one producer.
- List the required runtime, dependency, data-access, and run checks for the actual scope. Keep each check `pending` unless a reviewer has approved it for that exact environment and proposed revision. Keep authorization records separately: the checker does not discover missing checks or authenticate an `approved` label.
- Match the inventory and edge list to the approved experiment scope in review. The checker checks only supplied declarations; it does not resolve module paths, verify code against signatures, discover omitted experiments, or infer transitive dependencies. `clear-by-declaration` is not permission to start coding or a claim that an experiment ran.

## Reconcile evidence separately

Use the [revision-bound slice evidence check](revision-bound-slice-evidence.md) with separately pinned plan and receipt records. For example, two independent synthetic fixture slices can have current passes for `r-load` and `r-score`. A third requirement, `r-control`, still has no owner. A passing scorer receipt from an older revision is superseded; it cannot substitute for a missing current receipt. Passing an isolated fixture does not clear a blocked experiment interface or grant coding approval.

Use only bounded first-party synthetic fixtures and explicitly selected, trusted preinstalled tools. No browser is needed for these declarations. If a separate browser fixture is proposed, keep it opt-in and require a fresh disposable profile and enforced offline operation with synthetic URLs only; never use an existing session or a live page.
