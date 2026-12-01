# Read-only experiment status snapshot

Use the bundled [status checker](../scripts/check-experiment-status-snapshot.mjs) to summarize captured run observations without starting, retrying, or changing a run. It does not connect to a scheduler or backend, discover files, or verify a scientific claim. Supply only trusted local records; the checker validates output recorded in the input, not the authenticity of the capture.

From the skill bundle, run `node scripts/check-experiment-status-snapshot.mjs SNAPSHOT.json` with Node.js 22 or later. The checker reads one local UTF-8 JSON file of up to 1 MiB and emits JSON on stdout. Example request:

```json
{
  "schemaVersion": 1,
  "asOf": 1000,
  "staleAfterMs": 200,
  "currentRevision": "rev-2",
  "runs": [
    {
      "id": "synthetic-run",
      "observations": [
        { "at": 800, "revision": "rev-2", "payload": "{\"status\":\"active\",\"progress\":0.5}" },
        { "at": 950, "revision": "rev-2", "payload": "{\"status\":\"completed\",\"output\":{\"evaluationRevision\":\"eval-1\",\"metric\":\"tiles\",\"unit\":\"count\",\"value\":4}}" }
      ]
    }
  ]
}
```

- Use integer milliseconds on the same clock for `asOf` and `at`. Keep observations in strictly increasing order within each run. A request supports up to 64 distinct runs and 64 observations per run. Invalid envelopes reject the request; preserve each captured payload as a string of up to 4096 characters so malformed contents can be reported as unreadable.
- Payload statuses are `active`, `blocked`, `completed`, `failed`, and `unreachable`. Optional `output` carries a finite metric as in the example, `budget` carries a nonnegative finite `{unit, value}`, and `progress` is a number from 0 to 1. An unreachable capture carries no fresh values. An active observation at or beyond the freshness threshold is stale, as is an active or completed observation from a different result revision.
- A latest completion on the current revision must have a readable output to qualify. The snapshot's `lastVerifiedResult` is the newest qualifying run, with ties broken by run ID. A scheduler-only completion is `unverified`. A malformed or unreachable latest payload means `unknown`; older metric and budget captures can still appear under `lastObserved` with their timestamps and revisions, never as current estimates.
- A delta compares the latest and immediately preceding observations of the same run only if both are qualifying completions on the current revision with the same evaluation revision, metric name, and unit. Otherwise it is `null`.
