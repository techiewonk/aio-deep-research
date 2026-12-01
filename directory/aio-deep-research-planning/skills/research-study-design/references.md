# research-study-design references

Worked examples and method guides for the research-study-design skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="adjustment-and-overlap-replay"></a>

## Adjustment and overlap replay

This companion to the causal identification memo uses a separate fictional service-desk example. It asks whether an express-timetable assignment (`A`, 1 versus 0) changes request wait time in minutes (`Y`). The target is the average total effect, `E[Y(1) − Y(0) | G = g]`, for each pre-assignment desk type (`G`), over the workload mix of requests of that type. A negative contrast would favor the express timetable. The overall target covers both desk types; an estimate for one type cannot stand in for both.

- Baseline workload `C` affects both timetable assignment and waiting time. Adjust for `C` within desk type `G` to block `A ← C → Y`.
- Review flag `R` is recorded afterward and is affected by both assignment and waiting time. Do not adjust, match, or filter on `R`: doing so opens `A → R ← Y`, a collider path that is otherwise closed.
- Interpret the contrast causally only under the toy graph's assumptions: a well-defined assignment with consistent outcome measurement, no interference, no omitted common causes within `G,C`, and both arms supported at each target workload level within desk type. In this fixture desk type 1 always receives the express timetable, so its missing control arm reflects the assignment rule, not just a small sample.

### Fixed record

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

### Replay and handoff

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

<a id="clustered-assignment-and-assent"></a>

## School assignment, scoring and assent

Use this dry run to check three separate decisions: what was assigned, what the scoring check can show, and whether planned collection must be held. Every school, classroom, participant slot, and score below is invented. No recruitment, administration, or collection took place. The item scores were authored offline and are not study outcomes or records of assent.

### Assignment and observation

The fictional study asks whether a classroom activity changes the end-of-unit three-item score relative to usual instruction. The proposed allocation draws two of four schools uniformly for the activity; the other two continue usual instruction. The fixture shows one possible draw, not an executed randomization. Both classrooms inherit their school's arm. Student item responses are observations nested in classrooms nested in schools; neither the eight classrooms' student slots nor the 24 item cells are independent assignments.

### Scoring and the collection hold

`synthetic-three-item-r1` scores three items in common direction as 0 or 1 and sums them to 0–3. On the eight authored rows, Cronbach's alpha is 0.35. This is an internal-consistency calculation on this exact toy matrix, not evidence of validity, test–retest reliability, reliability in the intended population, or adequate precision. The small, nested mock sample cannot substantiate a general reliability claim. Alpha is neither a measure of school clustering nor an input to the assent decision.

The fixture assumes guardian permission is otherwise in place and requires affirmative assent for every planned student slot. The assent register has no entry for `toy-04-B`. Hold all planned collection in this exercise; do not replace the slot, recode it as a refusal, or use the authored scores as collected data. A designated reviewer would need to resolve the missing record against the approved process and review permission separately. The checker cannot authorize collection, even if a counterfactual register has no missing entries.

```clustered-assignment-and-assent-v1
{
  "designRevision": "synthetic-school-allocation-r1",
  "instrumentRevision": "synthetic-three-item-r1",
  "assentRevision": "synthetic-assent-register-r1",
  "schools": [
    { "id": "toy-01", "arm": "activity", "classrooms": { "A": [0, 0, 0], "B": [0, 0, 1] } },
    { "id": "toy-02", "arm": "usual",    "classrooms": { "A": [0, 1, 0], "B": [0, 1, 1] } },
    { "id": "toy-03", "arm": "activity", "classrooms": { "A": [1, 0, 1], "B": [1, 1, 0] } },
    { "id": "toy-04", "arm": "usual",    "classrooms": { "A": [1, 1, 1], "B": [1, 1, 1] } }
  ],
  "assent": {
    "toy-01-A": "recorded", "toy-01-B": "recorded",
    "toy-02-A": "recorded", "toy-02-B": "recorded",
    "toy-03-A": "recorded", "toy-03-B": "recorded",
    "toy-04-A": "recorded"
  }
}
```

### Planning-only analysis handoff

If separately authorized data were later available, average each student's total within their assigned school, then take the difference between the two equal-weight arm averages of school means (activity minus usual instruction). The target is a school-average assignment contrast for these eligible schools, not a student-weighted contrast. Check missing outcomes by school and arm and check for spillover between schools before interpreting it. If the intended balanced randomization was executed and documented, an exact test of the sharp no-effect null would permute school labels over the six possible allocations, not shuffle student rows. With four schools the resulting inference would be coarse and would not support strong or broad claims. No contrast, test, or effect estimate is released from this dry run.

### Check the fixture

From this skill directory, pass the independently recorded lowercase SHA-256 of the reviewed Markdown as the sole argument, and send the exact bytes on standard input:

```sh
node scripts/check-clustered-assignment-and-assent.mjs "$expected" < assets/clustered-assignment-and-assent.md
```

In PowerShell, use `cmd /c "node scripts\check-clustered-assignment-and-assent.mjs $expected < assets\clustered-assignment-and-assent.md"` for byte-preserving input. Do not rehash an unreviewed candidate to obtain its expected digest. A valid receipt reports the school assignment, toy scoring evidence, collection decision and scope of the handoff. Exit `0` means the fixture passed the structural check, not that collection is authorized. Unpinned, oversized, or invalid input exits `1` without a receipt. This checker only accepts the bounded synthetic format above; do not send real participant data.

<a id="clustered-survey-spillover-proof"></a>

## Clustered survey spillover proof

**Fictional, offline example.** Six invented villages were assigned as whole clusters, three to an invitation and three to comparison. The observed survey contrast is **+50 percentage points** at equal village weight. This is descriptive: a synthetic exposure record crosses arms, and outcomes are missing at different rates. Do not report a household-level effect, p-value, or confidence interval.

### Dataset and units

`village-followup-demo-v1` contains the entire fictional baseline roster and its follow-up. `survey.revision` pins the questionnaire, `survey.window` pins the observation window relative to assignment, and `survey.item` is the sole outcome. `1` and `0` are completed yes/no responses; `null` means the rostered household has no valid follow-up response, not a no. There are no replacements. Assignment and comparison units are villages; households are measurement units, not independent assignments. The hypothetical roster-level effect of an invitation versus comparison absent cross-village exposure is not identified by this exercise.

| Assigned arm | Villages | Rostered | Observed | Missing | Attrition | Mean of observed village proportions |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Invitation | 3 | 9 | 7 | 2 | 2/9 | 13/18 |
| Comparison | 3 | 9 | 6 | 3 | 3/9 | 2/9 |

First calculate the yes proportion among observed households within each village, then average those proportions within the originally assigned arm. The invitation mean is `(2/3 + 1 + 1/2)/3`; the comparison mean is `(2/3 + 0 + 0)/3`. Subtract comparison from invitation. This weights each village equally regardless of response count, and does not fill missing outcomes or measure a full-roster effect.

The contact log records an invitation from V02 reaching H13 in comparison village V05 during follow-up. Keep V05 in its assigned arm; the log is an interference diagnostic, not a reassignment or estimate of spillover size. The log does not establish that unlisted households had no exposure. Before reconsidering a causal claim, specify a design and exposure mapping that can identify the intended contrast, address missing outcomes, and plan inference at the assignment level. No real households or villages were surveyed.

### Reproduce offline

From the skill directory, run `node scripts/check-clustered-survey-spillover-proof.mjs <reviewed-sha256>`. Use the lowercase SHA-256 of the reviewed bytes of this asset, not a fresh digest of unreviewed input. The checker reads its sibling asset relative to the script, requires one bounded UTF-8 fixture block, derives attrition and the descriptive contrast from the roster, and reports explicit inferential limits. A successful receipt verifies the fixture, not a causal claim.

```clustered-survey-spillover-v1
{
  "datasetRevision": "village-followup-demo-v1",
  "survey": {
    "revision": "household-invitation-survey-v1",
    "window": "days 28-35 after assignment",
    "item": "Did your household use the fictional reading kit in the last seven days?"
  },
  "assignment": [
    ["V01", "invitation"], ["V02", "invitation"], ["V03", "invitation"],
    ["V04", "comparison"], ["V05", "comparison"], ["V06", "comparison"]
  ],
  "roster": [
    ["H01", "V01", 1], ["H02", "V01", 1], ["H03", "V01", 0],
    ["H04", "V02", 1], ["H05", "V02", 1], ["H06", "V02", null],
    ["H07", "V03", 0], ["H08", "V03", 1], ["H09", "V03", null],
    ["H10", "V04", 1], ["H11", "V04", 1], ["H12", "V04", 0],
    ["H13", "V05", 0], ["H14", "V05", 0], ["H15", "V05", null],
    ["H16", "V06", 0], ["H17", "V06", null], ["H18", "V06", null]
  ],
  "invitationContacts": [["V02", "H13"]]
}
```

Each roster row is `[household ID, assigned village ID, follow-up response]`. Each log row is `[inviting village ID, recipient household ID]` for the stated follow-up window. Recipient village and arm are derived from the roster and assignments, not supplied by the log.

<a id="cost-capped-pilot-choice"></a>

## Cost-capped pilot choice

This is a paper-only study-design and pilot-readiness example. The open question is whether a reminder improves the number of desks that close on time in one shift, compared with the current procedure. The independent unit is a desk assigned once to one arm; the toy design assumes separately staffed desks and no spillover. Logs from the same desk do not add independent units. Require two distinct desks per arm to check basic replication in both arms. This is a toy feasibility floor, not a power calculation or evidence of a real effect.

| Alternative | Assigned desks (control / reminder) | Maximum attempts / exposures | Worst-case cost | Decision |
| --- | --- | ---: | ---: | --- |
| `repeat-two` | `c1` / `r1` | 8 / 8 | 8 credits | Exclude: only one independent desk per arm, even with eight exposures. |
| `four-desks` | `c1`, `c2` / `r1`, `r2` | 8 / 4 | 16 credits | Select on paper: meets the replication floor and stays within all caps. |

Every attempt, even one aborted before exposure, uses one attempt and costs the declared rate. Exposure counts the start of a desk's assigned procedure whether or not the outcome is recorded. In `four-desks`, retry only an attempt that ended before exposure, at most once per desk. Stop before an attempt whose worst case would cross a per-desk or global ceiling; no borrowing, discretionary retries, or extra spend. An absent attempt or exposure cap is ineligible even if the expected cost looks affordable. Exclude plans whose finite worst case exceeds any global ceiling. Among eligible plans, choose the lowest worst-case cost; use ascending ID to break ties.

**Prespecified checkpoint for `four-desks`.** A cap breach or procedural violation takes precedence: stop and retain the deviation, not an outcome conclusion. When measurement is closed, stop as inconclusive if any of the four desks lacks a recorded result. Otherwise count on-time desks in each arm and subtract the control count from the reminder count. A difference of 2 stops with a feasibility signal for separate review; a difference of 1 means iterate the design on paper only; 0 or less stops for no signal. This does not support causal efficacy or scaling. Retain each attempt and its result (including failure and missingness) in any future, separately approved procedure; any revised pilot needs a new reviewed plan and separate authorization. Neither selection nor the checkpoint authorizes or starts a run.

```cost-capped-pilot-choice-v1
{
  "minDesksPerArm": 2,
  "limits": { "attempts": 8, "exposures": 8, "credits": 16 },
  "options": [
    { "id": "repeat-two", "control": ["c1"], "reminder": ["r1"], "attemptsPerDesk": 4, "exposuresPerDesk": 4, "creditsPerAttempt": 1 },
    { "id": "four-desks", "control": ["c1", "c2"], "reminder": ["r1", "r2"], "attemptsPerDesk": 2, "exposuresPerDesk": 1, "creditsPerAttempt": 2 }
  ]
}
```

The local checker exports `checkCostCappedPilotChoice(markdownBytes, expectedSha256, ledger?)`. Pass at most 8 KiB of exact Markdown bytes as a `Buffer` and a separately recorded SHA-256. In the structured block, `null` denotes an uncapped per-desk limit. For a closed synthetic checkpoint, supply at most 64 rows in attempt order as `[desk, exposed, onTime]`; use `null` for an unobserved outcome and `false` for an observed late closure. Omit the ledger to check the plan only. The checker does not verify independent staffing, actual costs, observations, provenance, approvals, or launch readiness.

<a id="eligible-comparison-and-uncertainty"></a>

## Eligible comparison and uncertainty

These invented library-branch panels rehearse a design decision. They contain no real observations and support no real-world causal claim.

### Design before estimation

- **Question and estimand.** Among adopting branches represented by the matched pairs, what is the equally weighted average effect on minutes to reshelve a fixed cart in the first relabeling week (week 0), versus not relabeling by that week? The branch is the adoption and observation unit; a matched pair is the unit for uncertainty.
- **Eligible comparison.** Within each prespecified pair, compare a branch first relabeling at week 0 to a branch still untreated at week 0. A branch relabeling in week 1 is eligible only under no anticipation. A branch relabeling in week 0 or earlier is not eligible, even if all its measurements are present. If there is no eligible comparison, keep the observed adopter changes descriptive. Do not fit an effect, attach a causal interval, or restore eligibility by using already-treated branches.
- **Estimator and assumptions.** Use paired difference-in-differences (DiD): for each pair subtract the comparator's week −1 to 0 change from the adopter's change, then average pair contrasts. This requires parallel untreated trends within the matched comparison in expectation, no anticipation or spillover, and a stable outcome definition and branch composition without differential concurrent changes. The toy cases stipulate these design conditions except where a diagnostic challenges them; in a real study, logs and measurement checks could challenge but not establish them. The untreated post-adoption trend for adopters cannot be observed.
- **Diagnostics and stop rules.** Check that branch IDs are unique, each pair has the same three measurement weeks (−2, −1, 0) on the same scale, and comparator timing is eligible. Use week −2 to −1 as a placebo window. A mean placebo DiD outside the prespecified ±1-minute tolerance blocks causal wording even when all pairs have eligible comparators. Passing does not prove parallel trends, rule out a later shock, or establish equivalence.
- **Compatible uncertainty.** For the clean toy branch, report a two-sided 95% paired t interval on the mean of four independent, identically distributed pair contrasts, assuming normal contrasts for the interval. With three degrees of freedom, use `mean ± 3.182446305284263 × SD(pair contrasts) / sqrt(4)`. Do not count branch-weeks as independent replicates. The interval quantifies sampling variation under the toy model, not possible design bias. A real study would need to justify the pair independence and distribution assumptions or choose different inference before handoff.

### Original case: eligibility is time-specific

The fixture rows are `[pair, adopter, comparator, held comparator first week, clean comparator first week, adopter minutes, comparator minutes]`. Outcome arrays follow weeks −2, −1, 0. `null` means never relabeled. Every adopter first relabels at week 0. The held and clean alternatives are separately invented designs using the same outcome values to isolate the timing rule.

```original-panel.json
{
  "revision": "library-timing-r1",
  "plan": {
    "estimand": "Week-0 average effect among represented adopting branches, versus no adoption by week 0, in reshelving minutes",
    "estimator": "Paired difference-in-differences on weeks -1 and 0",
    "assumptions": ["parallel untreated trends", "no anticipation", "no spillover", "stable measurement and composition", "no differential concurrent changes"],
    "diagnostics": ["unique branches and complete windows", "eligible comparator at week 0", "mean pre-period placebo DiD within tolerance"],
    "uncertainty": "95% paired t interval with independent, identically distributed normal pair contrasts"
  },
  "weeks": [-2, -1, 0],
  "placeboToleranceMinutes": 1,
  "pairs": [
    ["P1","A1","C1",0,null,[12,11,12],[10,9,8]],
    ["P2","A2","C2",-2,1,[13,12,11],[11,10,9]],
    ["P3","A3","C3",-1,null,[14,13,16],[12,11,10]],
    ["P4","A4","C4",0,1,[15,14,15],[13,12,11]]
  ]
}
```

In the held design, the eligible count is zero; the observed adopter mean change is +1 minute, not an effect. A new eligible comparison or a revised design is needed before reconsideration. In the clean design, two never-treated and two not-yet-treated branches qualify, the mean placebo DiD is 0, and the toy DiD is +2 minutes (95% paired t interval: −0.60 to +4.60 minutes).

### Consolidated case: a placebo can fail after eligibility passes

An independent panel adds a final array to each row: `[adopter minutes in the failed-placebo alternative]`. The failed-placebo alternative keeps the clean eligibility timing and the same target-week changes, but changes the prior trajectory.

```consolidated-panel.json
{
  "revision": "library-placebo-r2",
  "plan": {
    "estimand": "Week-0 average effect among represented adopting branches, versus no adoption by week 0, in reshelving minutes",
    "estimator": "Paired difference-in-differences on weeks -1 and 0",
    "assumptions": ["parallel untreated trends", "no anticipation", "no spillover", "stable measurement and composition", "no differential concurrent changes"],
    "diagnostics": ["unique branches and complete windows", "eligible comparator at week 0", "mean pre-period placebo DiD within tolerance"],
    "uncertainty": "95% paired t interval with independent, identically distributed normal pair contrasts"
  },
  "weeks": [-2, -1, 0],
  "placeboToleranceMinutes": 1,
  "pairs": [
    ["Q1","B1","D1",-2,1,[16,15,15],[12,11,10],[13,15,15]],
    ["Q2","B2","D2",0,null,[17,16,18],[13,12,11],[14,16,18]],
    ["Q3","B3","D3",0,1,[18,17,19],[14,13,12],[15,17,19]],
    ["Q4","B4","D4",-1,null,[19,18,22],[15,14,13],[16,18,22]]
  ]
}
```

- **Missing comparison:** zero eligible pairs; no placebo contrast, effect estimate, or interval.
- **Failed placebo:** all four pairs are eligible, but the mean placebo DiD is +3 minutes. Withhold the effect estimate and interval and keep causal wording blocked. Reassess differential pre-trends or redesign; do not drop the placebo window to clear the gate.
- **Clean toy branch:** all four pairs are eligible, the placebo is 0, and the toy paired DiD is +3 minutes (95% paired t interval: +0.40 to +5.60 minutes). The clean decision does not authorize causal wording about actual branches.

<a id="factorial-replication-and-visual-pilot-portfolio"></a>

## Synthetic study-design handoffs

These are offline records for a toy material-free chamber and toy display studies. Nothing here was executed; the records are not human evidence or authorization. Replay from the repository root with `node --test test/research-study-design/scripts/check-fractional-factorial-alias-map.test.mjs test/research-study-design/scripts/check-factorial-replication-and-visual-pilot-portfolio.test.mjs`.

The physical-level ledger extends the [existing coded fraction](#fractional-factorial-alias-map) without changing its runs or blocks. Low is a representative point; high is the upper boundary. The lower bounds are declared but not sampled. The spacing refers to the two sampled levels, not the whole allowable range. The existing alias gate still blocks a separate AB estimate.

The replication plans are pinned to a synthetic original revision and claim; the proposed success rule is not a result. The conceptual plan replaces the operational measure and does not qualify as exact. The portfolio keeps the highest fitness non-vetoed candidate per protected family (novelty breaks ties). Round two considers a new slate, not automatic carryover; keep an explicit loss flag even if a viable parent existed in round one.

The visual pilot records a prospective recognition task, two annotation-only alternatives and a later synthetic readout for each plan. All non-annotation content is identified by the same base revision within each plan. For the unit-label task, neither variant reaches 8 correct of 10. For the legend task, the permitted synthetic feedback theme motivates the comparison; both variants reach 8 of 10, leaving a null observed contrast. Engagement is descriptive and never breaks a tie. An incomplete readout leaves the decision open. The declared ordering is part of the toy record, not proof of a real preregistration event.

```json
{
  "factorial": {
    "factors": [
      {"id":"A","quantity":"temperature","unit":"degC","boundary":{"min":10,"max":30},"spacing":{"kind":"difference","step":10},"levels":{"-1":{"value":20,"role":"representative"},"1":{"value":30,"role":"boundary"}}},
      {"id":"B","quantity":"duration","unit":"min","boundary":{"min":5,"max":25},"spacing":{"kind":"difference","step":10},"levels":{"-1":{"value":15,"role":"representative"},"1":{"value":25,"role":"boundary"}}}
    ],
    "rows": [
      ["R1","B2",{"value":20,"role":"representative"},{"value":15,"role":"representative"}],
      ["R2","B1",{"value":30,"role":"boundary"},{"value":15,"role":"representative"}],
      ["R3","B2",{"value":20,"role":"representative"},{"value":25,"role":"boundary"}],
      ["R4","B1",{"value":30,"role":"boundary"},{"value":25,"role":"boundary"}],
      ["R5","B1",{"value":20,"role":"representative"},{"value":15,"role":"representative"}],
      ["R6","B2",{"value":30,"role":"boundary"},{"value":15,"role":"representative"}],
      ["R7","B1",{"value":20,"role":"representative"},{"value":25,"role":"boundary"}],
      ["R8","B2",{"value":30,"role":"boundary"},{"value":25,"role":"boundary"}]
    ]
  },
  "replication": {
    "original":{"id":"toy-score","revision":"toy-score-v1","team":"origin","claim":"Positive score contrast against the fixed reference","measure":"first-read-score","unit":"points","comparator":"fixed-reference"},
    "plans":[
      {"id":"direct","originalRevision":"toy-score-v1","team":"independent","measure":"first-read-score","unit":"points","comparator":"fixed-reference","precision":{"level":0.95,"halfWidth":2,"unit":"points","rationale":"Keep interval half-width within two points, the toy decision tolerance."},"successRule":"Interval above zero and half-width at most two points"},
      {"id":"conceptual","originalRevision":"toy-score-v1","team":"independent","measure":"delayed-read-score","unit":"points","comparator":"fixed-reference","precision":{"level":0.95,"halfWidth":2,"unit":"points","rationale":"Use the same point-scale tolerance for the alternative measure."},"successRule":"Interval above zero and half-width at most two points on the alternative measure"}
    ]
  },
  "portfolio": {
    "rules":{"families":["serial","parallel"],"comparator":"fixed-reference","maxRuns":8,"aggregationUnit":"points"},
    "rounds":[
      [
        {"id":"serial-1","family":"serial","parents":[],"edits":[],"fitness":7,"novelty":4,"seed":{"cadence":4,"unit":"points","layout":"single","comparator":"fixed-reference","runs":6}},
        {"id":"parallel-1","family":"parallel","parents":[],"edits":[],"fitness":8,"novelty":6,"seed":{"cadence":3,"unit":"points","layout":"paired","comparator":"fixed-reference","runs":8}},
        {"id":"over-cap","family":"serial","parents":[],"edits":[],"fitness":10,"novelty":9,"seed":{"cadence":4,"unit":"points","layout":"single","comparator":"fixed-reference","runs":9}}
      ],
      [
        {"id":"cadence-2","family":"serial","parents":["serial-1"],"edits":[{"operator":"set","component":"cadence","value":2}],"fitness":8,"novelty":5},
        {"id":"hybrid-2","family":"parallel","parents":["parallel-1","serial-1"],"edits":[{"operator":"inherit","component":"cadence","from":"serial-1"},{"operator":"set","component":"comparator","value":"swapped-reference"}],"fitness":10,"novelty":9},
        {"id":"unit-2","family":"parallel","parents":["parallel-1"],"edits":[{"operator":"set","component":"unit","value":"tokens"}],"fitness":9,"novelty":7}
      ]
    ]
  },
  "visual": {
    "plans": [
      {"revision":"unit-v1","stage":"preregistered-toy-plan","sequence":1,"base":"toy-display-v1","component":"unit-label","task":"Identify the unit used for the score","outcome":"correct comprehension answers","nPerVariant":10,"minCorrect":8,"variants":[{"id":"u1","annotation":"Score (points)"},{"id":"u2","annotation":"Score — measured in points"}]},
      {"revision":"legend-v1","stage":"preregistered-toy-plan","sequence":1,"base":"toy-display-v1","component":"legend","feedback":{"source":"synthetic-permitted-feedback","theme":"Confusing legends"},"task":"Identify which series is the fixed reference","outcome":"correct comprehension answers","nPerVariant":10,"minCorrect":8,"variants":[{"id":"l1","annotation":"Reference / Candidate"},{"id":"l2","annotation":"Fixed reference / Test candidate"}]}
    ],
    "readouts": [
      {"planRevision":"unit-v1","stage":"synthetic-readout","sequence":2,"rows":[{"id":"u1","n":10,"correct":6,"engaged":9},{"id":"u2","n":10,"correct":7,"engaged":4}]},
      {"planRevision":"legend-v1","stage":"synthetic-readout","sequence":2,"rows":[{"id":"l1","n":10,"correct":8,"engaged":4},{"id":"l2","n":10,"correct":8,"engaged":9}]}
    ]
  }
}
```

<a id="fractional-factorial-alias-map"></a>

## Eight-run fractional factorial alias map

Use this synthetic design-matrix handoff when four two-level factors would require 16 full-factorial runs but the plan permits only eight. The positive half-fraction uses `D = ABC`, so `I = ABCD` and the fraction is resolution IV. The budget does not make an aliased effect estimable.

The declared blocks use `AC`: block `B1` has `AC = -1`, and block `B2` has `AC = +1`. The block contrast is therefore confounded with `AC = BD`, not `AB = CD`. Run IDs identify treatment combinations, not execution order. A future execution could randomize order only within the declared blocks; this fixture does not draw an order, schedule runs, or collect responses.

```json
{
  "fixture": "synthetic-four-factor-fraction-v1",
  "boundaries": {
    "maxRuns": 8,
    "augmentationAllowed": false,
    "randomizationScope": "within-declared-blocks-only",
    "executionAuthorized": false
  },
  "fraction": { "generator": "D = ABC", "definingRelation": "I = ABCD" },
  "factors": [
    { "id": "A", "type": "two-level", "levels": [-1, 1] },
    { "id": "B", "type": "two-level", "levels": [-1, 1] },
    { "id": "C", "type": "two-level", "levels": [-1, 1] },
    { "id": "D", "type": "two-level", "levels": [-1, 1] }
  ],
  "blocks": [
    { "id": "B1", "contrast": -1, "runIds": ["R2", "R4", "R5", "R7"] },
    { "id": "B2", "contrast": 1, "runIds": ["R1", "R3", "R6", "R8"] }
  ],
  "runs": [
    { "id": "R1", "block": "B2", "levels": { "A": -1, "B": -1, "C": -1, "D": -1 } },
    { "id": "R2", "block": "B1", "levels": { "A": 1, "B": -1, "C": -1, "D": 1 } },
    { "id": "R3", "block": "B2", "levels": { "A": -1, "B": 1, "C": -1, "D": 1 } },
    { "id": "R4", "block": "B1", "levels": { "A": 1, "B": 1, "C": -1, "D": -1 } },
    { "id": "R5", "block": "B1", "levels": { "A": -1, "B": -1, "C": 1, "D": 1 } },
    { "id": "R6", "block": "B2", "levels": { "A": 1, "B": -1, "C": 1, "D": -1 } },
    { "id": "R7", "block": "B1", "levels": { "A": -1, "B": 1, "C": 1, "D": -1 } },
    { "id": "R8", "block": "B2", "levels": { "A": 1, "B": 1, "C": 1, "D": 1 } }
  ],
  "request": { "effect": "AB", "separateEstimateRequired": true }
}
```

**Decision: `not-separately-estimable`.** AB and CD produce the same column in all eight runs. In the model with an intercept, block contrast, AB and CD, changing the AB coefficient by any amount and the CD coefficient by the opposite amount leaves all fitted values unchanged. Only their sum is identifiable in that model. Do not report a separate AB estimate, mark it covered, or expand the fraction under this cap.

From the skill directory, run the [bundled checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-study-design/scripts/check-fractional-factorial-alias-map.mjs) with `node scripts/check-fractional-factorial-alias-map.mjs`. It reads only this fixture and emits the alias map, original design, and blocked request as JSON. Exit status zero means the check completed, not that the effect passed the gate. The checker does not fit a model or authorize execution.

<a id="identification-memo"></a>

## Synthetic causal identification memo

**Question:** Did a scheduling change at one fictional service desk reduce waiting time relative to what that same desk would have experienced without the change?

**Target estimand:** The effect of the scheduling change alone on mean request waiting time at the adopting desk in the first week under the new schedule, relative to leaving its schedule unchanged under the same staffing. The comparison desk supplies an observed benchmark, not the adopting desk's missing counterfactual.

| Assumption to review | Evidence or diagnostic | Recorded disposition |
|---|---|---|
| The comparison desk is informative about the adopting desk's untreated trend | Inspect prespecified pre-change periods; document uncertainty and why a trend test alone cannot establish the assumption | Uncertain; only one pre-change week is available |
| No other adoption-time change explains the result | Check dated staffing and policy records | Challenged; the synthetic staffing record shows that the adopting desk added staff in the adoption week |
| The waiting-time measure is comparable across desks and periods | Reconcile the timestamp definition and capture coverage | Checked for this synthetic example: both desks record minutes from request arrival to service start, with complete capture in both windows |

**Versioned design and validity register:** All observations and revision labels below are fictional. The four means are recorded observations, not estimates of an effect.

```identification-handoff-v1
design-revision: desk-schedule-design-r1
design: Compare Desk A (adopting) with Desk B (not adopting) before and after the schedule change at the start of synthetic week 2. Include all requests arriving in weeks 1 and 2; summarize request waiting time in minutes by desk and week.
limitation-revision: desk-schedule-limitations-r1
limitation: Desk A added staff in the same week that it changed scheduling. The observed comparison cannot separate scheduling from staffing, and a single pre-change week does not substantiate comparable untreated trends.
required-revision: Return to R14 and document a new design and validity-register revision with evidence or variation that separates scheduling from staffing before reconsidering attribution. Otherwise keep the claim descriptive.
staffing-rival: unresolved-at-adopting-desk-in-adoption-week
pre-change-evidence: limited
measurement-comparability: checked
adopting-before-minutes: 18
adopting-after-minutes: 12
comparison-before-minutes: 17
comparison-after-minutes: 16
```

**Handoff:** Carry the recorded means and exact design and limitation revisions into the analysis and manuscript handoffs. Report only the descriptive comparison; do not attribute the change to scheduling or pass it on for causal estimation. This is a desk-check example, not an estimator or inference run.

<a id="offline-study-design-review"></a>

## Offline study-design review

This worksheet uses fictional school, library and classroom planning records. It reports evidence references and holds; it does not authenticate references, confirm a researcher decision, grant clearance or issue device commands.

From the repository root in a checkout:

```sh
node skills/research-study-design/scripts/review-offline-study-design.mjs skills/research-study-design/assets/offline-study-design-review.md
node --test test/research-study-design/offline-study-design-review.test.mjs
```

### Identification and specification

Use assignment information to choose the comparison, not predictive accuracy: the [quasi-experimental identification and handoff replay](#quasi-experimental-identification-and-handoff) covers time-of-adoption DiD (pre-period placebo), cutoff RD (covariate and placebo checks) and randomized-encouragement IV (first-stage screen, not proof of exclusion). Its numerically equal naive comparison with ineligible controls is not a causal alternative. The new event-time receipt uses independent pairs and a last-pre-period reference. Every horizon has its own eligibility ledger and paired t interval; cohorts in treatment or anticipation at either endpoint cannot be controls. Wide placebo intervals are inconclusive, not affirmative evidence. These are marginal toy intervals, not simultaneous event-study bands or estimates for every staggered treatment cohort.

The two-period replay computes a paired contrast with a prespecified t interval. The separate conjugate normal sensitivity screen takes its standard error as fixed and checks whether the decision threshold changes across the declared priors; it is not production Bayesian uncertainty. A concurrent treated-cohort change blocks identification independently of the arithmetic. Neither fit success nor a clean diagnostic warrants causal wording.

The specification review retains the hypothesis and inspected-data summary separately, records what blocks each candidate strategy, and offers only a post-only summary or a bounded conceptual replication. Ask the researcher which feasible scope they want, document its deviations and bind any later confirmation to that scope and revision. No researcher confirmation or selection is in this fixture. Do not copy the original causal scope into a confirmation for a fallback.

### Feasibility and observation

Use inclusive calendar days and the lower of calendar throughput and site capacity. A delay is a scenario, not a probabilistic forecast. The enrollment funnel tracks the first source-linked input that pushes expected counts below target; neither site arithmetic nor the funnel can grant clearance. Match designs to the supplied checklist revisions and check registration and approval references independently. A missing reference stays open.

Review changes to instruments with their accountable owner. A changed item without a comparability bridge cannot be pooled across revisions. Preserve conflicting accounts and positionality separately from restrictions on collecting new evidence. The toy observing grid is pre-calibrated metadata for a classroom sky exercise, with a stable priority sort after mask and compatibility exclusions. Report requested time before exclusions; verify the proposed list separately against the sixty-minute budget. There is no camera, mount, live lookup or device output.

### Measurement and comparison

For matching, keep the original plan and use the pooled pre-match standard deviation as the fixed scale for both balance summaries. For classroom outcomes, give each classroom its own mean of aligned items. There is only one classroom per arm, so the outcome difference is descriptive and no effect interval is reported; fidelity counts remain separate. The thumbnail comparison holds the base revision and unit label fixed and changes placement only. Its declared ordering and scores are synthetic, not evidence that a preregistration or human pilot occurred. Count diary coverage independently of workload and leave absent participant-weeks unobserved. Do not compare unequally finished prototypes; repeat the same success tasks with matched polish and stimuli. Retain help, completion, and unaided completion as distinct observations.

```study-design-review-v1
{
  "revision": "classroom-library-design-r1",
  "eventTime": {
    "staggered": {
      "plan": {"estimand":"Focal library cohort mean outcome change relative to eligible libraries by event time","estimator":"Equally weighted matched-pair difference-in-differences","uncertainty":"Marginal 95% paired t interval","anticipation":1,"placeboTolerance":0.5},
      "adoption": 0, "periods": [-2,-1,0,1],
      "pairs": [
        {"id":"later-a","controlAt":1,"treated":[8,10,12,13],"control":[18,20,28,30]},
        {"id":"later-b","controlAt":3,"treated":[6,10,13,15],"control":[18,20,21,22]},
        {"id":"later-c","controlAt":4,"treated":[8,10,14,16],"control":[18,20,21,22]},
        {"id":"never-d","controlAt":null,"treated":[12,10,15,17],"control":[18,20,21,22]}
      ]
    }
  },
  "twoPeriod": {
    "confounded": {
      "plan": {"revision":"paired-plan-r1","estimand":"Mean change attributable to extending the toy library reminder among adopting branches","estimator":"Paired difference-in-differences","uncertainty":"Marginal 95% paired t interval, prespecified in toy plan","decisionThreshold":0,"priors":[{"id":"broad","mean":0,"sd":5},{"id":"skeptical","mean":-2,"sd":0.25}]},
      "pairs": [
        {"id":"a","treated":[10,12],"control":[20,21]}, {"id":"b","treated":[10,13],"control":[20,21]},
        {"id":"c","treated":[10,14],"control":[20,21]}, {"id":"d","treated":[10,15],"control":[20,21]}
      ],
      "concurrentChanges":[{"id":"weekend-hours-r2","cohort":"treated","period":"post","description":"Adopting branches also extended weekend hours"}]
    }
  },
  "reporting": {
    "checklists":[
      {"design":"observational","revision":"classroom-observation-r2","source":"toy reporting card O:2","registrationRequired":false,"approvalEvidenceRequired":true},
      {"design":"randomized","revision":"classroom-allocation-r3","source":"toy reporting card R:3","registrationRequired":true,"approvalEvidenceRequired":true}
    ],
    "designs":[{"id":"library-log","design":"observational","approval":"toy archive index A:1"},{"id":"lesson-order","design":"randomized"}]
  },
  "specification": {
    "revision":"desk-interview-draft-r2","expectation":"A reminder reduces average time to resume a worksheet.","contribution":"Clarify what can be learned from the available toy desk logs.",
    "panel":[{"desk":"toy-east","period":"post","cohort":"adopting","minutes":6},{"desk":"toy-west","period":"post","cohort":"adopting","minutes":9}],
    "strategies":[{"id":"timing","needsPre":true,"needsComparison":true,"needsAssignment":true},{"id":"cutoff","needsPre":false,"needsComparison":true,"needsAssignment":true}],
    "questions":[{"id":"effect","rank":1,"kind":"causal","text":"Does the reminder reduce time?","estimand":"Average effect on restart minutes in adopting desks","design":"timing"},{"id":"summary","rank":2,"kind":"descriptive","text":"What times did desks log?","estimand":"Mean logged post-rollout restart minutes","design":"post-only"}],
    "originalInputs":[{"id":"baseline-r1","available":false},{"id":"allocation-r1","available":false}],
    "alternatives":[
      {"id":"post-only","kind":"post-only","scope":"Summarize observed post-rollout desk times, without attributing differences","deviations":["No pre-period or comparison group"]},
      {"id":"conceptual","kind":"conceptual-replication","scope":"Review a bounded proposal to use days-to-resume in another fictional library setting","deviations":["Original inputs missing","Alternative measure and setting; not an exact replication"]}
    ]
  },
  "capacity": {
    "target":90,"deadline":"2030-01-10",
    "sites":[{"id":"east","start":"2030-01-01","capacity":60,"perDay":5,"delayDays":0,"source":"toy desk schedule East:1"},{"id":"west","start":"2030-01-05","capacity":60,"perDay":8,"delayDays":3,"source":"toy desk schedule West:2"}],
    "funnel":[{"id":"eligible","count":120,"source":"toy workshop roster forecast R:3"},{"id":"enrolled","fraction":0.7,"source":"toy conversion assumption E:4"}]
  },
  "fieldwork": {
    "cycles":[{"id":"listen","revision":"guide-r1"},{"id":"reflect","revision":"guide-r2"}],
    "change":{"item":"restart","from":"guide-r1","to":"guide-r2","requestedBy":"toy participant circle","requestReference":"circle note C:2","approvalOwner":"school project review lead"},
    "analyses":[{"id":"restart score trend","items":["restart"]},{"id":"unchanged access tally","items":["access"]}],
    "fieldwork":{
      "accounts":[{"id":"o1","kind":"observation","locator":"O:3","text":"The class resumed with the cue on display."},{"id":"i1","kind":"interview account","locator":"I:5","text":"The cue was not visible from my seat; I asked a peer."}],
      "conflicts":[["o1","i1"]],"positionality":"The toy observer was the designer of the cue and stood by the display.",
      "groups":[{"id":"after-school group"}]
    }
  },
  "observing": {
    "grid":{"width":3,"height":3,"modes":["paper-grid"]},
    "windowMinutes":60,"setupMinutes":2,
    "cases":[
      {"id":"budget","orientation":"north-up","gridRevision":"classroom-sky-mask-r1","flagged":[],"incompatible":"fictional-patch-c"},
      {"id":"masked","orientation":"north-up","gridRevision":"classroom-sky-mask-r2","flagged":[[1,2]]},
      {"id":"unknown","orientation":"unknown","gridRevision":"classroom-sky-mask-r2","flagged":[[1,2]]}
    ],
    "targets":[
      {"id":"fictional-patch-a","x":0,"y":0,"mode":"paper-grid","exposures":3,"minutes":8,"overhead":1,"priority":1},
      {"id":"fictional-patch-b","x":1,"y":2,"mode":"paper-grid","exposures":4,"minutes":7,"overhead":1,"priority":3},
      {"id":"fictional-patch-c","x":2,"y":1,"mode":"paper-grid","exposures":2,"minutes":10,"overhead":2,"priority":2}
    ]
  },
  "matching": {
    "plan":{"revision":"match-workshop-r1","estimand":"Effect for exposed fictional workshops under the declared match","matchOn":"baseline","covariates":["baseline","workload"],"limit":0.2,"caliper":0.25},
    "exposed":[{"id":"e1","baseline":1,"workload":8},{"id":"e2","baseline":2,"workload":9},{"id":"e3","baseline":3,"workload":10}],
    "unexposed":[{"id":"u1","baseline":1,"workload":1},{"id":"u2","baseline":2,"workload":2},{"id":"u3","baseline":3,"workload":3}]
  },
  "education": {
    "plan":{"assignmentUnit":"classroom","proposedIndependentUnit":"student","objectives":["identify patterns"],"items":[{"id":"patterns","objective":"identify patterns"},{"id":"colors","objective":"name colors"}]},
    "classrooms":[{"id":"oak","arm":"new","students":[{"patterns":2,"colors":0},{"patterns":4,"colors":0}],"delivered":2,"planned":4},{"id":"elm","arm":"reference","students":[{"patterns":1,"colors":8},{"patterns":3,"colors":8}],"delivered":4,"planned":4}]
  },
  "recognition": {
    "plan":{"revision":"recognition-r1","sequence":1,"thumbnailRevision":"fictional-library-score-thumbnail-r1","unitLabel":"points","task":"At thumbnail size identify the unit used for the score","n":10,"minCorrect":8,"variants":[{"id":"below","placement":"below title"},{"id":"beside","placement":"beside score"}]},
    "readout":{"planRevision":"recognition-r1","sequence":2,"rows":[{"id":"below","n":10,"correct":6},{"id":"beside","n":10,"correct":7}]}
  },
  "diary": {
    "revision":"reading-room-diary-r2","participants":["toy-a","toy-b"],"weeks":["w1","w2"],
    "entries":[{"id":"d1","participant":"toy-a","week":"w1","minutes":4},{"id":"d2","participant":"toy-a","week":"w1","minutes":3},{"id":"d3","participant":"toy-a","week":"w2","minutes":5},{"id":"d4","participant":"toy-b","week":"w1","minutes":6}]
  },
  "usability": {
    "prototypes":[{"id":"drawer","polish":"sketch","stimulusRevision":"toy-catalog-r1"},{"id":"tabs","polish":"finished mockup","stimulusRevision":"toy-catalog-r2"}],"matchedStimulus":"toy-catalog-r3",
    "tasks":[{"id":"find","successCriterion":"Open the exact worksheet specified on the task card"},{"id":"save","successCriterion":"Save the worksheet in the practice folder"}],
    "attempts":[{"id":"attempt1","prototype":"drawer","task":"find","completed":true,"help":"Moderator pointed to the search control"},{"id":"attempt2","prototype":"tabs","task":"save","completed":true,"help":null}]
  }
}
```

<a id="pilot-falsifier-and-stop-plan"></a>

## Pilot falsifier and stop plan

This example uses invented appointment scenarios, comparator revisions and artifact IDs. It screens a prospective plan for handoff; it does not run a pilot, grant permission, or verify that a planned artifact exists. Reserve at most two attempts, ten paired scenarios, and thirty minutes across the pilot and any successor, with an eighteen-minute ceiling per attempt. A handoff contains only the eligible primary row. The successor stays deferred even if its combined estimate fits.

For either runnable contrast, replay five fixed scenarios in both arms and count on-time completions in each. A no-show is not on time; an incomplete pair stops the attempt without an outcome. Compute intervention minus comparator, in counts. A difference of +3 to +5 supports the contrast hypothesis for this fixture, −5 to 0 falsifies its predicted advantage, and +1 to +2 is inconclusive. These are screening thresholds, not statistical inference. Stop at the time cap or once all five pairs are captured; do not add pairs after seeing a score.

### Competing explanations and conditional successor

Reminder content and slot timing are two competing explanations for on-time completion. The primary contrast changes the reminder while holding slots fixed. Only a complete, inconclusive primary result can trigger a separate review of the optional successor, which changes slot timing with the reminder held fixed; never run it after a decisive or invalid primary. The two contrasts test distinct predictions rather than treating one provisional difference as proof of a unique mechanism. Retain both planned artifact identities even if the successor never starts.

```json pilot-falsifier-and-stop-plan-v1
{
  "case": "rival-explanations",
  "permission": "pilot-only",
  "inputRevision": "synthetic-desk-pairs-r1",
  "comparators": [
    {
      "id": "paper-only",
      "revision": "timing-code-r2",
      "availability": "unavailable",
      "reason": "Referenced code revision is absent from the synthetic inventory."
    },
    {
      "id": "plain-reminder-fixed-slot",
      "revision": "plain-reminder-r1",
      "availability": "available",
      "reason": "Matches the intervention slots and changes only reminder content."
    },
    {
      "id": "same-reminder-usual-slot",
      "revision": "usual-slot-r1",
      "availability": "available",
      "reason": "Matches the intervention reminder and changes only slot timing."
    }
  ],
  "runs": [
    {
      "id": "reminder-pilot",
      "claim": "Reminder content improves on-time completion at fixed slots.",
      "intervention": "specific-reminder-fixed-slot",
      "role": "primary",
      "comparator": "plain-reminder-fixed-slot",
      "after": null,
      "pairs": 5,
      "minutes": 12,
      "falsifier": "At fixed slots, the specific reminder completes no more appointments on time than the plain reminder.",
      "stopReason": "Stop at five complete pairs or at twelve minutes; an incomplete pair invalidates the attempt. Do not seek a larger score.",
      "artifact": "reminder-pilot-readout-r1.json"
    },
    {
      "id": "slot-follow-up",
      "claim": "Earlier slots improve on-time completion with reminder content fixed.",
      "intervention": "same-reminder-earlier-slot",
      "role": "successor",
      "comparator": "same-reminder-usual-slot",
      "after": "reminder-pilot",
      "pairs": 5,
      "minutes": 14,
      "falsifier": "With reminder content fixed, earlier slots complete no more appointments on time than usual slots.",
      "stopReason": "Skip unless the complete primary was inconclusive and separately reviewed. Stop at five complete pairs or fourteen minutes; never add a third attempt.",
      "artifact": "slot-follow-up-readout-r1.json"
    }
  ]
}
```

### Proposal-to-pilot handoff

The proposal contains one claim that specifically needs the paper-only comparator and another that can use the plain reminder. The first claim stays out of handoff: substituting the plain reminder would change its contrast, and no result for the excluded code is available. The second claim can enter the handoff with its fixed sample, time cap, falsifier and stop reason. The full run remains blocked under pilot-only permission even when the handoff is feasible.

```json pilot-falsifier-and-stop-plan-v1
{
  "case": "proposal-handoff",
  "permission": "pilot-only",
  "inputRevision": "synthetic-desk-proposals-r1",
  "comparators": [
    {
      "id": "paper-only",
      "revision": "timing-code-r2",
      "availability": "unavailable",
      "reason": "Referenced code revision is absent from the synthetic inventory."
    },
    {
      "id": "plain-reminder-fixed-slot",
      "revision": "plain-reminder-r1",
      "availability": "available",
      "reason": "Matches the intervention slots and changes only reminder content."
    }
  ],
  "runs": [
    {
      "id": "paper-comparison",
      "claim": "A specific reminder outperforms the published timing strategy.",
      "intervention": "specific-reminder-fixed-slot",
      "role": "primary",
      "comparator": "paper-only",
      "after": null,
      "pairs": 5,
      "minutes": 12,
      "falsifier": "The specific reminder completes no more appointments on time than the published strategy.",
      "stopReason": "Do not start if the pinned comparator code is unavailable.",
      "artifact": "paper-comparison-readout-r1.json"
    },
    {
      "id": "feasible-reminder-pilot",
      "claim": "A specific reminder outperforms a plain reminder at fixed slots.",
      "intervention": "specific-reminder-fixed-slot",
      "role": "primary",
      "comparator": "plain-reminder-fixed-slot",
      "after": null,
      "pairs": 5,
      "minutes": 12,
      "falsifier": "At fixed slots, the specific reminder completes no more appointments on time than the plain reminder.",
      "stopReason": "Stop at five complete pairs or at twelve minutes; an incomplete pair invalidates the attempt and must not be replaced.",
      "artifact": "feasible-reminder-pilot-readout-r1.json"
    }
  ]
}
```

### Check a reviewed input

Pass one JSON block body (UTF-8 with LF line endings, excluding both fences and the delimiter newlines) on stdin to `node scripts/check-pilot-falsifier-and-stop-plan.mjs REVIEWED_SHA256` from the skill directory. Record each block's reviewed digest independently before checking it. The receipt retains plan identities and decisions, and marks each row unrun with a null outcome. The checker accepts no result fields and never reads, creates, or executes the named artifacts or comparators. Verify actual availability, resources, and permission separately before execution.

<a id="pilot-scope-and-outcome-plan"></a>

## Pilot scope and outcome plan

This worked example uses invented reading-desk studies and evidence labels. Freeze the outcome contract and name its required output before looking at results. Keep comparator feasibility, review of the design matrix, review of the implementation handoff, and permission for data use as separate decisions. A checked plan is not approval to execute it.

The pilot would check whether desk appointments end on time. Count completions against all five scheduled appointments, including no-shows as failures. The prospective rules below are for this toy pilot only: support at 4–5 completions, refute at 0–1, inconclusive at 2–3. Missing or changed planned inputs invalidate the check; they are not evidence that refutes the claim. The required output is a future deliverable, not a file produced by this check.

The paper-only comparator remains in the inventory but not in implementation; a runnable alternative and a secondary metric have separate reasons and evidence labels. Review the exact matrix and then the exact owner handoff before the proposed start. The pilot-only permission remains binding even after both reviews.

The durability question is separate: one observation per desk cannot answer whether the change persists across weeks. Keep that aim open. For the separate short-window comparison, many repeated rows from two desks do not meet the frozen minimum of four independent desks. Keep the reason for both designs, including the one not selected.

```pilot-scope-and-outcome-plan-v1
{
  "outcome": {
    "claim": "on-time-appointments",
    "success": "scheduled-appointment-completed-on-time",
    "denominator": "all-scheduled-appointments",
    "plannedN": 5,
    "requiredOutput": "pilot-outcome-summary.json",
    "plannedOutputs": ["pilot-outcome-summary.json", "pilot-measurement-notes.md"],
    "expected": { "numerator": 3, "denominator": 5 },
    "rules": { "supportAtLeast": 4, "refuteAtMost": 1, "otherwise": "inconclusive" }
  },
  "baselines": [
    { "id": "paper-only", "paperRevision": "desk-paper-r2", "codeRevision": "desk-code-r2", "codeStatus": "unavailable", "included": false, "evidence": "synthetic-code-inventory-r1", "reason": "Referenced revision is absent from the toy inventory." },
    { "id": "calendar-rule", "paperRevision": "calendar-paper-r1", "codeRevision": "calendar-code-r1", "codeStatus": "available", "included": true, "evidence": "synthetic-calendar-smoke-record-r1", "reason": "Runnable comparison using the same appointment unit." }
  ],
  "secondaryMetric": {
    "id": "late-start-minutes",
    "role": "supplementary-only",
    "evidence": "synthetic-timestamp-dictionary-r1",
    "reason": "Diagnoses timing delays without replacing the primary completion measure."
  },
  "review": {
    "matrixRevision": "desk-matrix-r1",
    "handoffRevision": "desk-handoff-r1",
    "owner": "pilot-coordinator",
    "implementationStep": 4,
    "matrixReview": { "revision": "desk-matrix-r1", "decision": "approved", "step": 1 },
    "ownerReview": { "revision": "desk-handoff-r1", "owner": "pilot-coordinator", "decision": "approved", "step": 2 }
  },
  "permission": "pilot-only",
  "durability": {
    "gap": "persistence-across-weeks-unknown",
    "aim": "measure-persistence-across-weeks",
    "requiredWaves": 2,
    "fallback": { "id": "single-visit", "waves": 1, "costUnits": 1, "reason": "Cheap single visit has no follow-up." },
    "followUpAvailable": false
  },
  "independence": {
    "aim": "compare-appointment-completion-across-desks",
    "unit": "desk",
    "minIndependentUnits": 4,
    "options": [
      { "id": "many-rows", "rawN": 80, "independentUnits": 2, "reason": "Repeated appointments come from only two desks." },
      { "id": "more-desks", "rawN": 12, "independentUnits": 6, "reason": "Appointments cover six independently assigned desks in this fixture." }
    ]
  }
}
```

### Check the example

Run `scripts/check-pilot-scope-and-outcome-plan.mjs` with an independently recorded lowercase SHA-256 of the reviewed Markdown as its sole argument and the exact Markdown bytes on standard input. Do not compute the expected digest from the candidate during validation. A valid receipt can still block implementation or the full run; a rejected input produces no receipt. The checker reads at most 16 KiB, verifies the digest and structured block, and computes a known answer on embedded synthetic appointments only after preflight checks. It neither accepts actual outcomes nor checks whether the planned files exist.

The result illustrates these decisions, not a complete experiment package. The synthetic records do not verify real source, code or data availability, field conventions, review signatures or licenses. The checklist does not produce a main/ablation/supplemental schedule, a post-design resource estimate, or a task-to-dependency and resource-cap handoff. The durability gap requires actual follow-up. The independent-unit cutoff is a fixture assumption, not a per-design power analysis or a finding that the selected design supports inference in practice.

<a id="pinned-study-design-handoff"></a>

## Study design handoff replay

This offline exercise uses fictional learning centers and administrative records. From the checkout root, replay the Markdown record with Node. For a reviewed handoff, use the digest fixed by the reviewer, not a freshly calculated digest of the candidate. To demonstrate locally in a POSIX shell:

```sh
fixture=skills/research-study-design/assets/pinned-study-design-handoff.md
expected=$(sha256sum "$fixture" | cut -d ' ' -f 1)
node skills/research-study-design/scripts/check-pinned-study-design-handoff.mjs "$expected" < "$fixture"
```

On PowerShell at the checkout root:

```powershell
$fixture = 'skills/research-study-design/assets/pinned-study-design-handoff.md'
$expected = (Get-FileHash -Algorithm SHA256 $fixture).Hash.ToLowerInvariant()
cmd /c "node skills/research-study-design/scripts/check-pinned-study-design-handoff.mjs $expected < $fixture"
```

The receipt separates protocol findings from arm arithmetic, design eligibility from selection, local comparisons from pooling, and observed values from missing ones. The case/interview comparison adds a pre-collection methods crosswalk to the owner's existing quote attribution check. `ordinal` is a zero-based index into the declared Cartesian product; the bound applies before filtering and unexamined tuples are neither accepted nor rejected. Pooling is a check against declared equivalence and minimum independent-unit counts, not a power or measurement-invariance analysis. The nested parent/subunit check applies equally to any repeated observations nested in their independent source (for example, ratings within classrooms); it does not prescribe data collection.

All refs, objections and measurements below are invented. A valid receipt can contain open and blocked findings. It does not verify source contents, assert real review, grant research approval, run statistical models or select a design for the owner.

```design-grouped-study-design-1
{
  "schema": "design-grouped-study-design-1",
  "trial": {
    "draftRevision": "study-r4",
    "concealment": {"status":"violation", "evidence":"fixture-log-r2#visible-assignment"},
    "arms": [
      {"id":"desk-card", "assigned":8, "analyzed":8, "exclusions":[]},
      {"id":"wall-card", "assigned":7, "analyzed":6, "exclusions":[{"id":"record-W4", "reason":"Duplicate outcome form under the declared analysis rule"}]},
      {"id":"standard", "assigned":9, "analyzed":9, "exclusions":[]}
    ]
  },
  "qualitative": {
    "questions": [
      {"id":"meaning", "aim":"interpretive", "question":"What does restarting a worksheet mean to adult learners?", "options":[
        {"id":"interviews", "method":"interview-study", "ontology":"Situated accounts", "epistemology":"Interpret reported meanings", "axiology":"Honor learner accounts", "alignment":"Treat interpretations as contextual rather than universal", "recruitment":"Offer invitations across morning and evening classes", "collection":"Open-ended individual interviews", "analysis":"Compare interpretations across accounts", "negativeCases":"Retain accounts that describe restarts as helpful", "accessConfirmed":true, "accessRationale":"Fixture records access to both class schedules", "fitRationale":"Learners can explain meanings that are not in policy documents"},
        {"id":"case", "method":"comparative-case", "ontology":"Situated practice", "epistemology":"Triangulate records and accounts", "axiology":"Retain differing accounts", "alignment":"Restrict interpretation to bounded sites", "recruitment":"Invite staff from both sites and learners from both schedules", "collection":"Site logs and accounts", "analysis":"Build a matrix within and across sites", "negativeCases":"Retain sites where the policy was not followed", "accessConfirmed":false, "accessRationale":"Only one site has a usable log in this fixture", "fitRationale":"Good for site practice but gives less direct access to individual meanings"},
        {"id":"co-analysis", "method":"participatory", "ontology":"Socially situated practice", "epistemology":"Co-interpret accounts", "axiology":"Share interpretation", "alignment":"Interpretation must include learners", "recruitment":"Invite across class schedules", "collection":"Reflection notes", "analysis":"Review tentative themes jointly", "negativeCases":"Preserve dissent separately", "accessConfirmed":true, "interpretationRole":false, "accessRationale":"Learners can be contacted but no interpretation role is recorded", "fitRationale":"Could include learner interpretations only after revising the design"}
      ]},
      {"id":"policy", "aim":"policy-comparison", "question":"How do two centers implement their worksheet return policies?", "options":[
        {"id":"case", "method":"comparative-case", "ontology":"Context-dependent implementation", "epistemology":"Compare bounded sites using two record types", "axiology":"Represent conflicting accounts", "alignment":"Limit comparison to these cases", "recruitment":"Invite staff by role at both sites", "collection":"Versioned policy manuals and staff accounts", "analysis":"Compare common and divergent steps across sites", "negativeCases":"Retain cases that bypass the written process", "accessConfirmed":true, "accessRationale":"Both manuals and staff are available in the fixture", "fitRationale":"Bounded case comparison links policy text to site implementation"},
        {"id":"co-analysis", "method":"participatory", "ontology":"Socially situated practice", "epistemology":"Co-interpret accounts", "axiology":"Share interpretation", "alignment":"Learners need hands-on access to the analysis", "recruitment":"Invite learner representatives at both centers", "collection":"Joint policy notes", "analysis":"Interpret with learner representatives", "negativeCases":"Log unresolved objections", "accessConfirmed":false, "interpretationRole":true, "accessRationale":"Fixture has no contact route for one center", "fitRationale":"Could surface learner priorities, but the required access is absent"}
      ]}
    ],
    "quotes": [
      {"id":"q1", "participant":"learner-A", "locator":"toy-notes#1", "stance":"supports", "text":"I looked back at the example."},
      {"id":"q2", "participant":"learner-A", "locator":"toy-notes#2", "stance":"supports", "text":"The last line helped."},
      {"id":"q3", "participant":"learner-A", "locator":"toy-notes#3", "stance":"supports", "text":"I kept the old sheet."},
      {"id":"q4", "participant":"learner-A", "locator":"toy-notes#4", "stance":"supports", "text":"I marked my place."},
      {"id":"q5", "participant":"learner-A", "locator":"toy-notes#5", "stance":"contrary", "text":"One day I started again without notes."}
    ]
  },
  "precedent": {
    "draftRevision":"study-r4", "comparators":[{"id":"desk-script"},{"id":"self-guided-kiosk"}],
    "precedents":[
      {"id":"desk-pilot", "comparator":"desk-script", "revision":"desk-note-r3", "locator":"toy-desk#method", "applicable":true, "rationale":"Same staff-led delivery and target task"},
      {"id":"old-kiosk", "comparator":"self-guided-kiosk", "revision":"kiosk-note-r1", "locator":"toy-kiosk#scope", "applicable":false, "rationale":"Records attendance only, not self-guided help"}
    ], "review":{"id":"handoff-2", "draftRevision":"study-r4", "status":"pending"}
  },
  "alternatives": {
    "factors":[{"id":"schedule", "levels":["continuous","sparse"]},{"id":"desk", "levels":["north","south","annex"]}],
    "constraints":[{"id":"no-annex-continuous", "forbidden":{"schedule":"continuous","desk":"annex"}, "rationale":"Annex has only intermittent staffing"}],
    "limit":6,
    "change":{"assumption":"schedule", "before":"continuous", "after":"sparse", "constraintId":"staff-minutes", "budget":30, "beforeCost":60, "afterCost":20, "fixed":{"measure":"worksheet restart", "site":"north"}, "outcome":{"measure":"Share of missed restart events", "check":"Compare sampled vs reference counts in a separately reviewed toy replay"}}
  },
  "pooling": {
    "claim":"Compare worksheet restart scores", "countries":[
      {"id":"Alderland", "instrumentRevision":"form-a2", "translationRevision":"translation-a3", "pilotRevision":"pilot-a2", "heterogeneityNote":"Evening schedules differ", "heterogeneityReviewed":true, "localMeasureSupported":true},
      {"id":"Bellshore", "instrumentRevision":"form-b2", "translationRevision":"translation-b5", "pilotRevision":"pilot-b3", "heterogeneityNote":"Evening results remain imprecise", "heterogeneityReviewed":true, "localMeasureSupported":true}
    ], "items":[
      {"id":"marked-page", "equivalence":{"Alderland":"pass","Bellshore":"pass"}, "evidence":"toy-pilot#marked-page"},
      {"id":"asked-for-help", "equivalence":{"Alderland":"pass","Bellshore":"fail"}, "evidence":"toy-pilot#help-wording"}
    ], "strata":[
      {"id":"a-evening", "country":"Alderland", "available":26, "minimum":24},
      {"id":"b-evening", "country":"Bellshore", "available":12, "minimum":24}
    ]
  },
  "reviews": {
    "lenses":[
      {"id":"operations", "position":"conditional-complete-records", "objection":"Incomplete logs may simply follow staffing gaps", "evidence":"toy-audit#missing-by-shift"},
      {"id":"measurement", "position":"hold", "objection":"People who are struggling may be less likely to submit forms", "evidence":"toy-audit#partial-form-sample"}
    ], "conditional":{"decision":"Hold causal comparison", "premise":"Missingness may track the recorded baseline score within shift", "check":"Tabulate missingness by baseline score band within shift", "reverseIf":"All absolute gaps are below 5 points in the declared sensitivity check", "revisedDecision":"Reopen review of the descriptive comparison"},
    "owner":"study-owner-role", "criteria":[{"id":"spillover","rule":"Compare likely cross-unit contact"},{"id":"imbalance","rule":"Compare balance of baseline worksheet volume"}],
    "designs":[
      {"id":"classes", "proposalRef":"toy-proposal-A-r2", "assignmentUnit":"classroom", "biasObjection":"Learners in adjacent rooms may share cards", "evidence":"toy-site-map#adjacency"},
      {"id":"centers", "proposalRef":"toy-proposal-B-r1", "assignmentUnit":"center", "biasObjection":"Few centers may leave baseline volume imbalanced", "evidence":"toy-register#baseline-volume"}
    ], "comparison":[
      {"criterion":"spillover", "byDesign":{"classes":"Shared break areas","centers":"No shared break areas in the fixture"}, "rationale":"Center boundaries address recorded contact better"},
      {"criterion":"imbalance", "byDesign":{"classes":"More same-volume clusters","centers":"Too few comparable centers"}, "rationale":"The volume criterion favors the classroom design in this fixture"}
    ]
  },
  "cycles": {
    "cycles":[
      {"id":"cycle-1", "plan":"Post one prompt at opening", "rights":[{"id":"learner-panel", "decisionRight":"Choose prompt timing and retain dissent"}],
       "observations":[{"id":"late-arrivals", "finding":"Evening arrivals miss the opening prompt", "locator":"toy-cycle1#attendance"}],
       "objections":[{"id":"crowding", "status":"open", "text":"Extra prompts could cause a queue"}],
       "handoff":{"observation":"late-arrivals", "next":"cycle-2", "nextPlan":"Repeat prompt at evening arrival", "rationale":"Address the missed arrivals without changing the wording"}},
      {"id":"cycle-2", "plan":"Repeat prompt at evening arrival", "rights":[{"id":"learner-panel", "decisionRight":"Retain or remove the repeated prompt"}],
       "observations":[{"id":"queues", "finding":"Queue length was not recorded", "locator":"toy-cycle2#unknowns"}], "objections":[]}
    ], "transfer":{"context":"Adult centers with staggered arrivals", "similarityToCheck":"Shift schedule and lobby layout", "rationale":"The timing problem may recur in a similar setting; check context locally first"}
  },
  "priorEvidence": {
    "target":{"outcome":"restart count", "unit":"restarts per class", "contrast":"prompt vs usual", "window":"one week", "population":"adult evening classes"},
    "results":[
      {"id":"prior-a", "revision":"toy-pilot-a-r1", "locator":"toy-pilot-a#result", "method":"Before-after comparison", "assumptions":"Comparable class change absent other shifts", "confound":"Instructor schedule changed", "effect":2, "outcome":"restart count", "unit":"restarts per class", "contrast":"prompt vs usual", "window":"one week", "population":"adult evening classes"},
      {"id":"prior-b", "revision":"toy-pilot-b-r2", "locator":"toy-pilot-b#result", "method":"Feedback form", "assumptions":"Comparable scoring within site", "effect":4, "outcome":"satisfaction", "unit":"score points", "contrast":"prompt vs usual", "window":"one week", "population":"adult evening classes"}
    ], "sensitivity":{"prior-a":{"rationale":"Instructor scheduling could explain the whole difference; include no effect", "scenarios":[0,1,2]}}
  },
  "observational":[
    {"id":"controls", "kind":"matched", "caseFrame":"evening-enrollment", "controlFrame":"day-enrollment", "recruitmentRule":"Match on level after recruiting controls from a different schedule"},
    {"id":"cohort", "kind":"timeline", "eligibility":5, "timeZero":5, "assignment":5, "followUp":5, "ascertainmentStart":3, "ascertainmentEnd":12, "exposureKnown":5, "observations":[{"id":"early-form","day":3,"ascertainable":true,"value":1},{"id":"lost-form","day":8,"ascertainable":false,"value":0},{"id":"present-form","day":9,"ascertainable":true,"value":0}]},
    {"id":"emulation", "kind":"timeline", "eligibility":5, "timeZero":5, "assignment":5, "followUp":5, "ascertainmentStart":5, "ascertainmentEnd":12, "exposureKnown":9, "observations":[{"id":"missing","day":8,"ascertainable":false}]},
    {"id":"nested", "kind":"nested", "independentUnit":"classroom", "analysisUnit":"worksheet", "subunit":"worksheet", "rows":[{"id":"w1","parent":"room-A","batch":"scan-one"},{"id":"w2","parent":"room-A","batch":"scan-one"},{"id":"w3","parent":"room-B","batch":"scan-two"},{"id":"w4","parent":"room-B","batch":"scan-two"}]}
  ]
}
```

<a id="proposal-method-revision-handoff"></a>

## Proposal method revision handoff

This synthetic example compares two measurement procedures for a toy checkout queue. It is a pre-experiment review, not a run plan or evidence of an effect.

### Keep the approved problem unchanged

Store the confirmed Part 1 as its own artifact. Record its reviewed SHA-256 separately from the proposal being submitted. Keep those exact bytes when drafting Part 2, including the question, outcome and non-goals. A change to Part 1 needs separate review; do not replace its pin as part of a method edit.

The following four compact JSON blocks represent separate held artifacts. For this example, the exact bytes of each are the single UTF-8 payload line, without the fences or line ending. Keep the reviewed pins outside the candidate records. A digest inside a record is a reference, not proof of approval.

```proposal-problem-v1
{"schemaVersion":1,"id":"queue-problem-v1","question":"Does a second toy checkout lane reduce median waiting time?","outcome":"Elapsed minutes from arrival to service","nonGoal":"Do not infer effects on purchase size."}
```

### Record the competing procedures

Each alternative references the same Part 1 pin and carries the same claim ID. Record a plain-language input, action and output for each alternative. A baseline must name the comparator that can test the claim under that exact method; do not borrow one from a sibling revision.

```proposal-method-a-v1
{"schemaVersion":1,"revision":"method-a","problemSha256":"273f1d7627eef41380001238d650ec998d19fc1e97171ce4bb2a6fafc3396c41","input":"Paper arrival and service timestamps from one-lane and two-lane toy queues.","action":"Pair arrivals with service starts and compare median waits across the two queue setups.","output":"Median wait difference in minutes for two lanes versus one lane.","claim":{"id":"wait-reduction","baseline":"one-lane-paper-timestamps"}}
```

```proposal-method-b-v1
{"schemaVersion":1,"revision":"method-b","problemSha256":"273f1d7627eef41380001238d650ec998d19fc1e97171ce4bb2a6fafc3396c41","input":"Synthetic service logs from the two-lane toy queue.","action":"Pair logged arrivals with service starts and calculate the median elapsed time.","output":"Median wait in minutes for the two-lane queue only.","claim":{"id":"wait-reduction","baseline":null}}
```

### Recheck approval and the claim independently

The held procedure review below applies only to the exact approved problem and method A bytes. Keep that record as history. Select method B for review without silently moving the approval or comparing against method A's paper baseline.

```proposal-procedure-approval-v1
{"schemaVersion":1,"decision":"approved","problemSha256":"273f1d7627eef41380001238d650ec998d19fc1e97171ce4bb2a6fafc3396c41","methodRevision":"method-a","methodSha256":"700ca108c6c32c4a28b8bd48771687e575552e254333c78a050ff2d0fb4116a0"}
```

For method B the procedure approval is **stale** and `wait-reduction` is **open** because there is no baseline. Withhold the experiment-design handoff. A current procedure approval by itself would not supply the missing comparison. Record an appropriate baseline and request review again for the resulting exact bytes. Even a complete handoff goes only to the next planning review; it is not authorization to run an experiment.

<a id="prospective-ablation-eligibility"></a>

## Prospective ablation eligibility

This is a synthetic, pre-run study plan. The incumbent uses priority routing and a fixed batching window. The claim is that priority routing reduces late requests; the rival is that the shorter batching window explains the improvement. Removing routing while holding the batch window fixed is the first diagnostic. Widening the window while retaining routing is the second. Disabling both cannot distinguish the explanations, and retaining both is not an ablation.

The split, seed, settings, cost estimates and decision thresholds below are frozen together. Costs are fictional planning units from a mock pilot estimate, not measurements or incurred spend. The cap counts the main run and each admitted comparison or repeat. Screen out invalid arms before pricing. In rank order, reserve 10 + 12 + 8 = 30 units for three eligible entries. Preserve the 18-unit repeat as a skipped row: it would require 48 units against a cap of 40, even though a fourth attempt fits. The legacy comparator is excluded before pricing because its implementation is unavailable; a substitute requires a new review and freeze.

A pilot-only review is not approval to tune, open the holdout, run the full study, or implement a change. Record separate decisions for tuning, held-out confirmation and implementation; no decision carries over to another stage. Keep the planned comparison cell pending and withhold the mechanism claim until there is admissible held-out evidence. The decision thresholds are prospective, not results.

The bundled checker accepts exact UTF-8 bytes and a separately recorded SHA-256, screens the structured record, and returns a planning receipt. It does not read split members, verify external code availability, authenticate approvals, measure costs, execute experiments, or interpret the prose as evidence.

```json prospective-ablation-v1
{
  "baseline": {
    "revision": "dispatch-r1",
    "routing": "priority",
    "batchWindow": 2
  },
  "split": {
    "revision": "dispatch-split-r1",
    "seed": 17,
    "tuning": [
      "synthetic-01",
      "synthetic-02"
    ],
    "holdout": [
      "synthetic-03",
      "synthetic-04"
    ]
  },
  "criteria": {
    "metric": "late-request-rate",
    "signalPoints": 5,
    "quietPoints": 2
  },
  "pilotEstimate": "mock-pilot-r1",
  "cap": {
    "attempts": 4,
    "cost": 40
  },
  "permissions": {
    "scope": "pilot-only",
    "tuning": "pending",
    "confirmation": "pending",
    "implementation": "pending"
  },
  "comparator": {
    "id": "legacy-dispatch",
    "availability": "unavailable",
    "reason": "No implementation is available at the frozen revision."
  },
  "runs": [
    {
      "id": "main",
      "rank": 0,
      "role": "main",
      "routing": "priority",
      "batchWindow": 2,
      "cost": 10
    },
    {
      "id": "remove-routing",
      "rank": 1,
      "role": "ablation",
      "routing": "fifo",
      "batchWindow": 2,
      "cost": 12
    },
    {
      "id": "widen-window",
      "rank": 2,
      "role": "ablation",
      "routing": "priority",
      "batchWindow": 5,
      "cost": 8
    },
    {
      "id": "remove-routing-repeat",
      "rank": 3,
      "role": "repeat",
      "routing": "fifo",
      "batchWindow": 2,
      "cost": 18
    },
    {
      "id": "change-both",
      "rank": 4,
      "role": "ablation",
      "routing": "fifo",
      "batchWindow": 5,
      "cost": 3
    },
    {
      "id": "keep-both",
      "rank": 5,
      "role": "ablation",
      "routing": "priority",
      "batchWindow": 2,
      "cost": 1
    }
  ],
  "cell": {
    "id": "planned-figure-A1",
    "run": "remove-routing"
  }
}
```

Outcome rules: compare each eligible single change to the same frozen main arm on the same split and metric. Use absolute percentage-point units (signed differences in rates). An increase of at least 5 points on routing removal with an absolute batch-window difference of at most 2 points favors routing. The converse favors the batching rival and challenges the routing claim. Any other pattern is unresolved. Until then, the display cell has no value and neither explanation is supported by this plan.

<a id="prospective-experiment-decision-gate"></a>

## Prospective experiment decision gate

This offline example uses invented counts for two versions of a toy puzzle hint. It demonstrates three separate decisions: **hold** a proximal win after a guardrail breach, **defer** a clean but imprecise result, and keep a changed follow-up **exploratory only**. No experiment was run and no result authorizes adoption.

### Freeze before seeing outcomes

Keep the original protocol immutable. Record its reviewed SHA-256 independently of the submitted bytes and record first access, including a partial look. The fixture test pins the exact UTF-8 contents of this block, including the final LF, before reading the outcome counts.

```experiment-plan-v1
{
  "id": "puzzle-hint-v1",
  "recordedAt": "2031-01-01T00:00:00Z",
  "arms": {"control": "plain hint", "variant": "worked-example hint"},
  "estimand": {
    "outcomeId": "solve",
    "measure": "Solved the assigned puzzle within one hour (yes/no, one record per assigned toy player).",
    "contrast": "variant-minus-control-risk-difference",
    "denominator": "all-assigned-per-arm"
  },
  "direction": "increase",
  "minimumDetectableEffect": 0.10,
  "uncertainty": {"method": "unpooled-wald-risk-difference", "confidence": 0.95, "z": 1.96},
  "looks": [
    {"id": "interim", "perArm": 50, "use": "guardrail-only"},
    {"id": "final", "perArm": 100, "use": "guardrail-and-proximal"}
  ],
  "guardrail": {
    "outcomeId": "repeat-help",
    "measure": "Requested more help on the next puzzle within seven days (yes/no, one record per assigned toy player).",
    "contrast": "variant-minus-control-risk-difference",
    "breachAtOrAboveBasisPoints": 500,
    "latchBreach": true
  }
}
```

Use cumulative looks at the scheduled counts, once the guardrail window is complete for those units. No efficacy decision at interim. At either look, a variant excess of 5 percentage points or more on repeat-help triggers a hold that a later clean look cannot erase. At the final look, compare the lower endpoint of the two-sided 95% unpooled Wald interval for the proximal risk difference with the prespecified 10-point MDE. Here the MDE doubles as the gate's minimum worthwhile effect; the fixture makes no power claim. If the interval straddles that threshold, defer for imprecision; if it lies entirely below, record no proximal win. A lower endpoint at or above the threshold with no guardrail breach is eligible only for human review. Guardrail clearance in this toy is not proof of downstream safety.

### Read the two alternative paths

The first declared outcome access in each path is the interim look on `2031-01-12T00:00:00Z`. Counts below are cumulative successes or events, in `[control, variant]` order, with each look's denominator taken from the plan. The paths are alternatives, not pooled results.

```experiment-outcomes-v1
{
  "outcomeAccessAt": "2031-01-12T00:00:00Z",
  "breached": {
    "interim": {"solve": [20, 37], "repeat-help": [3, 7]},
    "final": {"solve": [40, 75], "repeat-help": [10, 12]}
  },
  "cleanImprecise": {
    "interim": {"solve": [20, 29], "repeat-help": [3, 4]},
    "final": {"solve": [42, 56], "repeat-help": [8, 10]}
  }
}
```

- **Hold:** the final proximal difference is +35 points (95% interval roughly +22 to +48), but the interim guardrail excess was +8 points. The final +2-point excess does not clear the hold.
- **Defer:** the final proximal difference is +14 points (95% interval roughly 0 to +28). Neither look breached the guardrail, but the interval does not resolve whether the effect reaches +10 points.

### Keep the proposed follow-up separate

The proposed follow-up changes the variant and proximal outcome window after first access. Save it under its own revision and byte pin, leaving the original plan and both toy readouts untouched. Do not pool the variants or count the changed outcome as confirmatory. The follow-up has no outcomes and is not authorized to run.

```experiment-follow-up-v1
{
  "id": "puzzle-hint-v2",
  "supersedesNothing": true,
  "basedOn": "puzzle-hint-v1",
  "recordedAt": "2031-01-22T00:00:00Z",
  "reason": "After viewing the toy interim counts, propose a shorter worked example and allow next-day solving.",
  "variant": "short worked-example hint",
  "proximalOutcome": {
    "id": "solve",
    "measure": "Solved the assigned puzzle within 24 hours (yes/no, one record per assigned toy player)."
  }
}
```

From the repository root in a checkout, run `node --test test/research-study-design/assets/prospective-experiment-decision-gate.test.mjs`. The test checks both byte pins, evaluates only the fixed toy paths, and uses the existing [preregistration chronology checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-preregistration/scripts/check-chronology.mjs) for the declared outcome change. That checker does not authenticate the bytes or timestamps itself or establish the scientific validity of either revision.

<a id="qualitative-design-and-causal-adjustment-review"></a>

## Synthetic study design checks

These records describe imaginary workshops and task desks. They are design examples, not human evidence, approvals, or completed searches. From the repository root, run `node --test test/research-study-design/scripts/check-qualitative-design-and-causal-adjustment-review.test.mjs`.

### Qualitative design and trustworthiness

Use phenomenology for the meaning of a lived experience; keep a reflexive memo and trace each interpretation to the account it came from. Use grounded theory to explain a process; compare incidents and inspect cases that challenge each emerging category. These are different checks on different interpretations, not a universal agreement statistic. The participatory alternative is eligible for consideration only with both participant access and an interpretation role; that eligibility does not establish permissions.

The pilot's two accounts disagree about why the same feature matters. The revised prompt separates starting from restarting; the codebook similarly splits a broad barrier code. Carry the contradictory account into interpretation rather than folding it into the repeated account.

### Researcher-confirmed empirical specification

If the archived baseline cannot be obtained, preserve the causal question as a hypothesis and ask whether a post-only summary is useful. The confirmation candidate below is scoped to that descriptive surrogate and its deviation; the synthetic review records are not actual approvals. Hold any discovery intent without an explicit synthetic review entry. A handoff lists only permitted intents and never runs them.

### Total-effect adjustment review

The estimand is the total effect of displaying a cue (`X`) on restart time (`Y`) in the toy desks. Compare the two graph revisions before reusing the planned controls. Both contain the pre-exposure workload path `X <- C -> Y` and the mediated route `X -> M -> Y`. Revision 1 treats `R` as a baseline setting; revision 2 corrects the assumed timing and treats it as a review flag affected by cue display and unmeasured task difficulty `U`. Conditioning on `R` in revision 2 would open `X -> R <- U -> Y`. Within that toy graph, keep `C` and exclude `M` and `R`; this is not an effect estimate or a signed-off adjustment decision. The proposed timing audit has no observed result.

```qualitative-design-and-causal-adjustment-review
{
  "qualitative": {
    "questions": [
      {"id":"experience","aim":"lived-experience","text":"What is it like to restart a puzzle after an interruption?"},
      {"id":"process","aim":"theory-building","text":"How do puzzle solvers develop a routine for resuming after interruptions?"}
    ],
    "participatory": {"participantAccess":true,"interpretationRole":false},
    "quotes": [
      {"id":"q1","participant":"toy-a","locator":"A:1","stance":"supports","text":"The cue helps me restart."},
      {"id":"q2","participant":"toy-a","locator":"A:2","stance":"supports","text":"I look for the cue after a break."},
      {"id":"q3","participant":"toy-a","locator":"A:3","stance":"supports","text":"The cue tells me where to resume."},
      {"id":"q4","participant":"toy-a","locator":"A:4","stance":"supports","text":"Without the cue I have to reconstruct my place."},
      {"id":"q5","participant":"toy-a","locator":"A:5","stance":"supports","text":"On the next puzzle it helped me resume again."},
      {"id":"q6","participant":"toy-b","locator":"B:1","stance":"contrary","text":"It helped me start, but it got in the way when I came back."}
    ],
    "pilot": {
      "question":"experience",
      "prompt":{"id":"p1","revision":"guide-r1","text":"How did the cue help?"},
      "responses":["q1","q6"],
      "revision":{"id":"p1","revision":"guide-r2","trigger":"q6","text":"What difference, if any, did the cue make when you started and when you resumed?"},
      "codebook":{"before":"codes-r1: cue as facilitator","after":"codes-r2: separate initial cue use from resumption barriers","trigger":"q6"}
    }
  },
  "empirical": {
    "hypothesis":"A cue reduces restart time relative to no cue.",
    "intendedSource":"archived desk panel with baseline restart times",
    "pretreatmentCount":0,
    "surrogate":{"source":"post-only toy desk log","rows":[{"desk":"toy-east","minutes":6},{"desk":"toy-west","minutes":9}]},
    "unknowns":["baseline desk differences","change over time"],
    "review":{"revision":"spec-r2","scope":"descriptive-post-only","source":"post-only toy desk log","deviation":"Archived baseline unavailable; substitute observed post-only desk times."},
    "discovery": {
      "questions": [
        {"id":"observed","text":"What restart times did the two desks log after cue rollout?","needs":"surrogate"},
        {"id":"effect","text":"How much did the cue change restart time?","needs":"pretreatment"}
      ],
      "intents": [
        {"id":"background","question":"observed","kind":"literature","query":"Reporting post-only restart-time logs"},
        {"id":"archive","question":"effect","kind":"dataset","query":"Archived baseline restart-time desk panel"}
      ],
      "review":{"revision":"spec-r2","allowed":[{"id":"background","question":"observed","kind":"literature","query":"Reporting post-only restart-time logs"}]}
    }
  },
  "adjustment": {
    "estimand":"toy-desk total effect of X on Y",
    "previous": {"revision":"graph-r1","edges":[["C","X"],["C","Y"],["X","M"],["M","Y"],["R","X"],["R","Y"],["U","Y"]]},
    "current": {"revision":"graph-r2","edges":[["C","X"],["C","Y"],["X","M"],["M","Y"],["X","R"],["U","R"],["U","Y"]]},
    "priorDecision":{"graphRevision":"graph-r1","controls":["C","R"]}
  }
}
```

<a id="quasi-experimental-identification-and-handoff"></a>

## Synthetic quasi-experimental review

Run `node --test test/research-study-design/scripts/check-quasi-experimental-identification-and-handoff.test.mjs` from the repository root. This is a pinned arithmetic replay for invented data, not a design approval or evidence of a causal effect. A clean replay names the target estimand, estimator and uncertainty; it still does not verify identifying assumptions. A failed diagnostic stays in the receipt even if another specification looks reassuring.

### First fragment: DiD, encouragement IV and cutoff RD

- **DiD:** Each independent cluster pair has an adopting cluster and its matched comparison. Outcome columns are periods −1, 0, 1, 2. Adoption is numeric or `null` (never); the staggered branch plants a comparison outcome shift in its anticipation window, while a separate variant plants a pretrend. At each horizon, both the baseline and target need untreated, non-anticipating comparison clusters. The pre-period contrast challenges parallel trends or anticipation. Pair-level SE uses one contrast per independent pair; no unit-period SE or precision is issued for the unsupported target.
- **IV:** Each independent block has equally sized encouragement arms; each row gives `[block, uptake count without, uptake count with, mean Y without, mean Y with]`. The first stage and reduced form are paired differences, and their ratio is the just-identified 2SLS point in this balanced fixture. The squared paired t statistic is a fixture screen, not a universal instrument-strength test. Precision uses a block-level delta SE only on passing strength; randomization does not verify exclusion or monotonicity.
- **RD:** Each block repeats the score grid and row schema `[score, base Y, uptake, baseline covariate]`. A block adds its specified amount to `Y` only at nonnegative scores. The sharp and fuzzy designs use equal-weight block contrasts of side means; fuzzy divides the pooled outcome jump by the uptake jump. Symmetric-window counts, covariate contrast, a disjoint placebo cutoff and a narrower bandwidth probe different threats. These discrete, binned diagnostics do not estimate a continuous density or validate continuity. Report direct and delta-method block SEs for descriptive arithmetic when defined, not a production RD confidence interval.

```quasi-experimental-review-v1
{
  "revision": "counter-replay-r1",
  "did": {
    "timing": "staggered-adoption", "periods": [-1, 0, 1, 2], "adoption": 1,
    "placeboTolerance": 0.5,
    "pairs": [
      ["p1", [9,10,12,14], [19,20,21,22]],
      ["p2", [9,10,13,15], [19,20,21,22]],
      ["p3", [9,10,14,16], [19,20,21,22]],
      ["p4", [9,10,15,17], [19,20,21,22]]
    ],
    "variants": {
      "clean": {"comparisonAdoptions": [null,null,null,null], "anticipation": 0},
      "invalid": {"comparisonAdoptions": [0,0,0,0], "anticipation": 0},
      "staggered": {"comparisonAdoptions": [0,3,3,3], "anticipation": 1, "anticipationShift": 2},
      "placebo": {"comparisonAdoptions": [null,null,null,null], "anticipation": 0, "preShift": -2}
    }
  },
  "iv": {
    "assignment": "randomized-encouragement", "armSize": 10, "minStageF": 10,
    "strong": [["b1",2,6,10,11],["b2",2,8,10,11],["b3",2,6,10,10.6],["b4",2,8,10,11.4]],
    "weak": [["b1",2,3,10,10.4],["b2",2,1,10,9.6],["b3",2,3,10,10],["b4",2,3,10,10.4]]
  },
  "rd": {
    "assignment": "running-variable-cutoff", "threshold": 0, "bandwidth": 2, "narrow": 1,
    "placeboCutoff": -5, "maxCountRatio": 1.25, "balanceTolerance": 0.5, "placeboTolerance": 0.5, "minUptakeJump": 0.25,
    "blocks": [-1,0,0,1],
    "sharp": [[-7,10,0,3],[-6,10,0,3],[-4,10,0,3],[-3,10,0,3],[-2,10,0,3],[-1,10,0,3],[1,14,1,3],[2,14,1,3]],
    "fuzzy": [[-7,10,0,3],[-6,10,0,3],[-4,10,0,3],[-3,10,0,3],[-2,10,0.25,3],[-1,10,0.25,3],[1,14,0.75,3],[2,14,0.75,3]],
    "manipulatedRightRow": [1,14,0.75,6]
  }
}
```

### Second fragment: guarded handoff, weak-IV policy and donor support

- **Routing handoff:** Export the design inputs and both eligibility and holds in a provider-neutral record. A missing adoption field is not `null` (recorded never adoption); missing cutoff sides cannot produce a jump. A donor pool may be present without supporting a matched series.
- **Weak IV:** If the fixture strength screen fails, retain the first stage, reduced form and diagnostic ratio but withhold routine 2SLS inference. Do not claim a weak-IV-robust analysis was run.
- **Robustness:** Replay the planned placebo from −1 to 0 and the sensitivity dropping cluster pair `p4` at horizon 0. Apply the same placebo screen to the sensitivity so stability of the post contrast cannot override the pre-period failure.
- **Donors:** The bounded donor-fit example chooses a single eligible best pre-fit donor (one-hot weights, ties use fixture order). Fit on periods 2–3 and report periods 4–5 separately. The in-time placebo uses periods 0–1 to fit and 2–3 to score, all before adoption; it uses the same widths, loss and eligibility rule, including checking real exposure through the last scored period. Per-candidate placebo gaps are only comparable if the candidate meets the same pre-fit screen. This is a descriptive falsification, not a placebo p-value or general synthetic control solver.

```quasi-experimental-handoff-v1
{
  "revision": "counter-handoff-r2",
  "incompleteTiming": {"comparisonAdoptions": [null,null,null], "anticipation": 0},
  "dropPair": "p4",
  "donor": {
    "design": "donor-pre-fit", "periods": [0,1,2,3,4,5], "treatedAt": 4, "placeboAt": 2, "width": 2,
    "maxRMSE": 0.5, "maxPlaceboGap": 0.5,
    "treated": [10,11,12,13,17,18],
    "donors": [
      {"id": "early", "exposedAt": 3, "values": [10,11,12,13,14,15]},
      {"id": "poor", "exposedAt": null, "values": [4,5,6,7,8,9]},
      {"id": "matched", "exposedAt": null, "values": [10,11,12,13,14,15]}
    ],
    "heldExposure": {"id": "matched", "exposedAt": 5}
  }
}
```
