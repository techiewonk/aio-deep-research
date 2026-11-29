# Explicit artifact checkpoints

`checkpoint.mjs` records or checks hashes for named top-level files in a workspace. It never runs the next task or grants permission. Use a new output filename when recording a checkpoint:

```sh
node memory/checkpoint.mjs record synthetic-output run.json results.json table.csv plot.svg claim.json > checkpoint.json
node memory/checkpoint.mjs check synthetic-output checkpoint.json
```

A changed or missing file makes the checkpoint stale. Review which upstream step owns the change before resuming. An unchanged receipt proves only a byte match to the supplied record; it does not prove authorship, approval, correctness or successful reproduction. Keep private checkpoints in the authorized project workspace, not the package or source repository.

## Preview a research handoff on resume

```sh
node memory/checkpoint.mjs resume WORKSPACE CHECKPOINT WORKLIST
```

Use a version 1 `research-resume-worklist` with `checkpointSha256` and `tasks` in the order to consider them for review. Each task has `id`, an `owner` ID, `phase` (`R00`–`R44`), a `deliverable` ID, `state` (`pending` or `completed`), and `dependencies` with the exact checkpointed `name` and `sha256` for each artifact it uses.

Changes to a dependency or a stale checkpoint pointer reopen only the dependent tasks. Prior states remain visible. `next` is the first eligible pending handoff for review, not permission to perform it. If any task needs revalidation, the command exits nonzero even when it can identify a separate eligible handoff. The command does not change records or start work.
