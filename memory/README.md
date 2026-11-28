# Explicit artifact checkpoints

`checkpoint.mjs` records or checks hashes for named top-level files in a workspace. It never runs the next task or grants permission. Use a new output filename when recording a checkpoint:

```sh
node memory/checkpoint.mjs record synthetic-output run.json results.json table.csv plot.svg claim.json > checkpoint.json
node memory/checkpoint.mjs check synthetic-output checkpoint.json
```

A changed or missing file makes the checkpoint stale. Review which upstream step owns the change before resuming. An unchanged receipt proves only a byte match to the supplied record; it does not prove authorship, approval, correctness or successful reproduction. Keep private checkpoints in the authorized project workspace, not the package or source repository.
