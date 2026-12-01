# Adjustment and overlap replay

This companion to the causal identification memo uses a separate fictional service-desk example. It asks whether an express-timetable assignment (`A`, 1 versus 0) changes request wait time in minutes (`Y`). The target is the average total effect, `E[Y(1) − Y(0) | G = g]`, for each pre-assignment desk type (`G`), over the workload mix of requests of that type. A negative contrast would favor the express timetable. The overall target covers both desk types; an estimate for one type cannot stand in for both.

- Baseline workload `C` affects both timetable assignment and waiting time. Adjust for `C` within desk type `G` to block `A ← C → Y`.
- Review flag `R` is recorded afterward and is affected by both assignment and waiting time. Do not adjust, match, or filter on `R`: doing so opens `A → R ← Y`, a collider path that is otherwise closed.
- Interpret the contrast causally only under the toy graph's assumptions: a well-defined assignment with consistent outcome measurement, no interference, no omitted common causes within `G,C`, and both arms supported at each target workload level within desk type. In this fixture desk type 1 always receives the express timetable, so its missing control arm reflects the assignment rule, not just a small sample.

## Fixed record

Each row is one request, in column order `[id, G, C, A, Y, R]`. This is the complete synthetic record. The checker pins the JSON block (line endings normalized to LF); it does not validate the surrounding prose or infer a graph from data.

```adjustment-and-overlap-replay-v1
{
  "revision": "express-timetable-r1",
  "edges": [["G","A"],["C","A"],["C","Y"],["A","Y"],["A","R"],["Y","R"]],
  "rows": [
    ["r01",0,0,0,4,0], ["r02",0,0,0,4,0], ["r03",0,0,1,6,1],
    ["r04",0,1,0,8,1], ["r05",0,1,1,10,1], ["r06",0,1,1,10,1],
    ["r07",1,0,1,6,1], ["r08",1,1,1,10,1]
  ]
}
```

## Replay and handoff

From the repository root, with Node.js 20 or later:

```sh
node skills/research-study-design/scripts/check-adjustment-and-overlap-replay.mjs
node skills/research-study-design/scripts/check-adjustment-and-overlap-replay.mjs C R
```

The first command uses `C` by default. The second intentionally fails: adding a collider is not a more thorough adjustment. The replay retains observed counts and means before matching. It matches one request per arm without replacement within each exact `G,C` cell, using row order to break ties. It never borrows controls from a different desk type. The two workload cells in type 0 are equally common in the target, so the two cell contrasts receive equal weight.

| Desk type | Standard timetable | Express timetable | Exact pairs | Result |
|---|---|---|---:|---|
| 0 | 3 requests, mean 16/3 min | 3 requests, mean 26/3 min | 2 | Matched contrast: +2 min under the toy assumptions |
| 1 | 0 requests, mean unavailable | 2 requests, mean 8 min | 0 | Effect unidentified; report observed counts and the express mean only |

In type 0, the observed difference in mean `C` (express minus standard) is 1/3 before matching and 0 after matching. That shows balance on the matching variable in this replay, not proof of exchangeability. In type 1, neither matching nor regression adjustment supplies the missing counterfactual. Withhold the type 1 effect and the overall effect; do not substitute zero or extrapolate the type 0 result.
