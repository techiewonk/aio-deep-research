# Evidence-linked pilot transition

Use this gate to decide what happens next in a fictional staged pilot. A pass queues the next fixture for review; it does not authorize a live stage, eligibility decision or participant contact.

## Evidence-linked gate

The plan and each stage-1 result occupy one JSON line. Retain the result's exact line bytes (without Markdown fences or newline) in the transition receipt along with its SHA-256. The result ID includes the revision, and the field locator identifies the measurement used. Plan 1 applies to each result independently; stage 2 needs 1 additional compute-second in every example. This is fixture compute, not time observed in a live environment.

```json
{"id":"toy:gate-plan@1","coverage":{"unit":"percent","direction":"min","limit":90,"treatment":"veto","rationale":"A fixture missing more than one case in ten is too sparse for stage 2."},"error":{"unit":"ratio","direction":"max","limit":0.05,"treatment":"repair","rationale":"Above one wrong check in twenty, repair the fixture and rerun it."},"compute":{"unit":"compute-second","direction":"max","limit":12,"treatment":"veto","rationale":"Reserve enough of the fixed total allowance for the next fixture stage."}}
```

Coverage uses 0–100 percent points; error uses a 0–1 proportion. Do not auto-convert mislabeled values. The floor and ceilings are inclusive.

```json
{"id":"toy:floor@1","stage":1,"coverage":{"unit":"percent","value":89},"error":{"unit":"ratio","value":0.01},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:repair@1","stage":1,"coverage":{"unit":"percent","value":95},"error":{"unit":"ratio","value":0.06},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:missing@1","stage":1,"coverage":{"unit":"percent","value":95},"compute":{"unit":"compute-second","value":4}}
```

```json
{"id":"toy:edge@1","stage":1,"coverage":{"unit":"percent","value":90},"error":{"unit":"ratio","value":0.05},"compute":{"unit":"compute-second","value":11}}
```

```json
{"id":"toy:spent@1","stage":1,"coverage":{"unit":"percent","value":98},"error":{"unit":"ratio","value":0.02},"compute":{"unit":"compute-second","value":12}}
```

Original checks: floor failure blocks even with good error results; four seeds route to stop, repair/retest, collect missing evidence, and queue for review respectively. The separate spent result passes both quality checks, but the stage-2 request would take cumulative usage to 13/12; block on `compute` and retain `toy:spent@1` verbatim. The consolidated replay checks the four dispositions together and the cumulative overrun independently. If multiple checks block, retain all findings; the next action follows veto, repair, then insufficient evidence in that order.
