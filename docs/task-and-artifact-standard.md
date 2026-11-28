# Task and artifact standard

A [phase plan](../workflows/phase-routing.md) describes possible work. A task receipt names a particular revision and binds observed output files to their digests. Keep the receipt and study data in the authorized workspace; do not ship them with the toolkit. Approval, evidence quality and a byte match are separate facts.

## Local readiness check

The bundled [task schema](../schemas/task.schema.json) describes the receipt accepted by:

```sh
node scripts/check-task.mjs WORKSPACE TASK-RECORD
```

Include a stable task ID and positive revision, an R00–R44 phase, one of `create`, `review`, `revise`, or `resume`, an objective, and each required top-level output's name and independently recorded SHA-256. List unresolved findings in `openFindings`. The checker reads regular output files under the selected workspace only, up to 16 MiB each. No files are edited and no commands are run on behalf of the record.

- `bytes-match-no-open-findings` means the recorded bytes match and the supplied receipt declares no open findings.
- `not-ready` preserves missing, changed, or unreadable files and the recorded open findings.
- Neither status authenticates the actor, grants access, verifies scientific claims, or clears publication. Verify the exact content against the phase-specific rubric and record institutional or owner approval separately.

For edits, increment the task revision rather than reusing a receipt bound to different files. A previous disposition cannot clear a changed artifact; run the owning check again and record the outcome.
