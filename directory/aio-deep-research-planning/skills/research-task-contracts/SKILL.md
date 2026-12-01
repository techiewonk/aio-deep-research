---
name: research-task-contracts
description: Define a checkable research task contract. Return a traceable artifact, not a completion claim without evidence.
---

# Define a checkable research task contract

## Required inputs

Objective, actor, authorized scope, exact inputs, dependencies and budget. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Identify required deliverables and acceptance checks.
2. distinguish an expected artifact from an observed artifact.
3. record stop and escalation conditions.
4. include accessible resume pointers.

## Handoff

Versioned task record with output contract. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

An independent check can locate all required artifacts and distinguish blocked from completed work. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Check a proposed delivery graph

Supply one UTF-8 JSON document on stdin to [`scripts/check-delivery-graph.mjs`](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-task-contracts/scripts/check-delivery-graph.mjs). For example, in a shell with input redirection, run `node skills/research-task-contracts/scripts/check-delivery-graph.mjs < graph.json` from the repository root.

```json
{
  "schemaVersion": 1,
  "requirements": [{"id": "R-count", "mandatory": true}],
  "tasks": [
    {"id": "prepare", "prerequisites": [], "acceptance": []},
    {"id": "summarize", "prerequisites": ["prepare"], "acceptance": [
      {"requirementId": "R-count", "observation": "Row count in the synthetic summary", "expected": "3"}
    ]}
  ]
}
```

Choose stable IDs and name what a reviewer can inspect and what result they should see. The checker requires both fields for each criterion but cannot judge whether the proposed observation actually verifies the requirement. A task with no requirement-linked criterion uses `acceptance: []` and does not count toward coverage.

The report hashes the exact received bytes with SHA-256. Missing mandatory coverage, unknown IDs and cycles block the suggested order (exit `1`); `cycleBlockedTaskIds` includes tasks downstream of a cycle as well as cycle members. Invalid input, including duplicate JSON keys, exits `2`. Exit `0` gives one dependency-respecting order, not a schedule, a completion claim or authorization to start work. The checker does not inspect artifacts or execute acceptance checks.

Use the [approved design-to-task check](references.md#approved-design-task-graph) to preserve approved requirement IDs and their unit checks. A waived collection step needs an explicit reason; cycle repair does not clear an unmapped requirement.

## Analyze estimates and write ownership (opt-in)

Run `node skills/research-task-contracts/scripts/check-delivery-graph.mjs --analyze < graph.json`. Keep the structure above, set `schemaVersion` to `2`, and add two required fields to every task, for example `"durationMinutes": 15, "writePaths": ["synthetic/method.txt"]`. Use `writePaths: []` only for a task that declares no writes. Input is limited to 256 KiB and 128 tasks; estimates must be integers from 1 to 1,000,000 minutes. Each task may declare up to 16 distinct paths of at most 240 characters. Use slash-separated repository-relative paths, with only ASCII letters, digits, dots, underscores and hyphens in each segment. Empty segments and segments ending in dots are rejected.

- **Critical path:** `criticalPath` is the dependency chain with the largest sum of declared estimates (`estimatedMinutes`). Ties use the lexicographically smallest sequence of task IDs. Cycles and unknown prerequisites withhold the path and ownership analysis. An empty graph has no critical path. Missing coverage or a write conflict can block waves without preventing a dependency-only estimate.
- **Ownership:** Tasks are independent if neither transitively depends on the other. Identical claims and ancestor/descendant path claims overlap, compared case-insensitively on slash boundaries. The report counts all conflicting independent pairs (`writeConflictCount`) and shows one path pair for each of the first 128 conflicts in task-ID order. This is a lexical check of declarations only; it does not inspect files, resolve aliases or detect undeclared writes.
- **Waves:** Only after coverage, references, acyclicity and ownership checks pass does the checker suggest dependency-depth waves with IDs sorted within each wave (exit `0`). A blocked report (exit `1`) provides no suggested waves or order; correct the plan and rerun. Neither the critical path nor the waves predict runtime, account for resources, dispatch work or grant write permission.

Use the [instrument revision replay](references.md#instrument-revision-dependencies) to reopen dependent collection and analysis after an instrument changes while preserving independent appraisal. An earlier approval does not authorize the replacement, and this check does not establish measure validity.

Use the [scoped task-plan handoff](references-2.md#scoped-task-plan-handoff) to keep deferrals and removed tasks traceable, require current prerequisite evidence, and distinguish local validation from permission to release.

Use the [revision-bound slice evidence check](references.md#revision-bound-slice-evidence) to keep superseded results out of current coverage and route outdated units, interface references, and commands back to the affected task.

Use the [experiment interface plan check](references.md#experiment-interface-plan) to map planned experiments to declared files and signatures. An unmapped experiment or incompatible return shape blocks its slice; matching declarations do not prove runtime compatibility.

Use the [held task lifecycle replay](references.md#held-task-lifecycle) to distinguish acknowledgement, reminders, attempts, and an actual reviewed result. An unapproved reschedule does not change the due date, and a matching artifact alone cannot close the task.

The [independent work-order gates](references.md#independent-work-order-gates) example keeps a pending decision from blocking an unrelated check, and prevents an earlier decision or byte match from releasing a changed batch.

- [Trace criterion coverage](references.md#criterion-closure-coverage-trace): distinguish an uncovered criterion, a linked test that did not run, and an orphan test.
- [Check readiness by work type](references-2.md#work-type-readiness-evidence): ask for reproduction evidence, a bounded investigation, or a plan with smaller tasks, depending on the work.

## Diagnose declared task readiness (opt-in)

Pass `--diagnose-readiness` with v1 input, or combine it with `--analyze` for v2 input. `readinessDiagnostic` is a read-only dependency and requirement-link check, not approval, ownership clearance, or evidence that an acceptance fixture passed. Name the fixture input, what to observe, and the expected outcome in each acceptance criterion. The checker does not load or run fixtures.

- `independently-startable-by-declaration` means the task has no declared prerequisites and has at least one known requirement link with no unknown links. `waiting-on-prerequisites` lists declared predecessors; the checker does not infer their completion.
- `blocked-by-declaration` reports a cycle or downstream reach, unknown prerequisite IDs, missing or unknown requirement links, or known direct prerequisites that carry a blocker. A task without a requirement link is blocked only under this opt-in. `unmappedMandatoryRequirementIds` lists graph-wide gaps; a requirement with no mapping cannot be assigned to a specific task by the checker.
- A blocked graph still exits `1` and withholds suggested order and waves, even if one task is independently startable by declaration. With this opt-in, a blocked v2 report also withholds the critical path. Correct the declarations and rerun weighted analysis to see the estimated path. The existing v1 and v2 modes are unchanged without this flag.

The synthetic tests exercise independently startable tasks, unknown blockers, unequal parallel paths, and a repaired cycle.

## Additional local fixture replays

Use [local planning preflight and handoff](references.md#local-planning-preflight-and-handoff) to prepare briefs, check action scope, or preview screening imports. Use [bounded research handoff replay](references.md#bounded-research-handoff-replay) to check independent returns against the current plan. See the [synthetic fixture index](references-2.md#verified-fragment-fixtures) for other scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
