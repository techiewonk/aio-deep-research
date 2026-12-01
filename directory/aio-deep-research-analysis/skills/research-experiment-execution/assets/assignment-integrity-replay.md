# Assignment integrity replay

This teaching fixture replays a frozen 1:1 randomized assignment ledger for eight invented units. It does not assign users, read production data, or establish a causal claim. From the skill bundle, run `node scripts/check-assignment-integrity-replay.mjs clean` with a trusted local Node.js 22+ executable. The script reads only this bundled asset and writes a JSON receipt to stdout.

| Case | Single change from clean | Expected receipt |
|---|---|---|
| `clean` | None | `completed` |
| `ratio-mismatch` | One unexposed control moves to treatment in the assignment ledger | `blocked`: `sample-ratio-mismatch` |
| `cross-arm-exposure` | One exposure label disagrees with the recorded assignment | `blocked`: `cross-arm-exposure` |
| `stale-metric` | The recorded metric revision is one revision behind the plan | `blocked`: `stale-metric-definition` |

Blocked cases exit 1 and omit all conversion, effect and uncertainty results. This fixture requires exactly 4:4 because the toy design fixes quotas; a live Bernoulli design would need a prespecified statistical sample-ratio check, not this exact-count rule.

Use every eligible assigned unit as the denominator. The event ledger is assumed complete for the frozen observation window: absence of a conversion event is coded as no conversion, even for a unit without exposure. Control converts 1 of 4, treatment converts 3 of 4, and the treatment-minus-control difference is +0.50 (50 percentage points). Each arm reports a 95% Wilson score interval; the difference reports the two-sided Newcombe interval based on those Wilson bounds. These intervals illustrate uncertainty in a small synthetic batch, not evidence of efficacy.

## Frozen records

Each fenced payload is one line of compact UTF-8 JSON. The checker pins the exact payload bytes separately, excluding the Markdown fence and line ending. The plan records the expected revisions; alternate teaching inputs get their own byte pins without changing the plan. A digest match authenticates the selected fixture bytes against the local pin, not the validity of its contents.

```replay-plan
{"schemaVersion":1,"protocolRevision":"protocol-r1","allocation":[4,4],"eligibilityRevision":"eligibility-r2","assignmentRevision":"assignment-r3","eventRevision":"events-r4","metricRevision":"conversion-r2","window":"pilot-window-r1"}
```

```replay-eligibility
{"revision":"eligibility-r2","eligible":["u01","u02","u03","u04","u05","u06","u07","u08"],"excluded":["u09"]}
```

```replay-assignment
{"revision":"assignment-r3","eligibilityRevision":"eligibility-r2","rows":[["u01","C"],["u02","T"],["u03","T"],["u04","C"],["u05","T"],["u06","C"],["u07","C"],["u08","T"]]}
```

```replay-ratio-assignment
{"revision":"assignment-r3","eligibilityRevision":"eligibility-r2","rows":[["u01","C"],["u02","T"],["u03","T"],["u04","C"],["u05","T"],["u06","C"],["u07","T"],["u08","T"]]}
```

```replay-events
{"revision":"events-r4","assignmentRevision":"assignment-r3","window":"pilot-window-r1","exposures":[["u04","C"],["u02","T"],["u05","T"]],"conversions":["u01","u02","u03","u05"]}
```

```replay-cross-events
{"revision":"events-r4","assignmentRevision":"assignment-r3","window":"pilot-window-r1","exposures":[["u04","T"],["u02","T"],["u05","T"]],"conversions":["u01","u02","u03","u05"]}
```

```replay-metric
{"revision":"conversion-r2","eventRevision":"events-r4","unit":"assigned-unit","event":"conversion","aggregation":"any","window":"pilot-window-r1"}
```

```replay-stale-definition
{"revision":"conversion-r1","eventRevision":"events-r4","unit":"assigned-unit","event":"conversion","aggregation":"any","window":"pilot-window-r1"}
```
