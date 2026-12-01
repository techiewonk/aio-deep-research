# research-instrument-design references

Worked examples and method guides for the research-instrument-design skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="construct-indicator-and-estimator-review"></a>

## Synthetic instrument review fixture v1

This R16 companion to [research instrument design](SKILL.md) uses fictional cards, not participants or real research decisions. From the repository root:

```sh
node --test test/research-instrument-design/scripts/check-construct-indicator-and-estimator-review.test.mjs
```

The bundle checker exports local review functions; it does not load providers, collect contact details, or execute any suggested action. Read the observed case results, not just the proposed rule.

### Construct and indicator review

- **Scoring (`06f44fe1`):** On the 1–3 scale, `lost` reverses via `4 − raw` (routine case: `1 → 3`). In `backup-only`, the unanswered `lost` item stays null. `color` has no facet and is not scored. Do not compare common totals: an applicable answer is missing and the fixture does not support a common retention/recovery scale. `stored` and `lost` proxy presence after reload, not access via backup. Check primary-path availability separately before interpreting either facet.
- **Axis review (`65538c64`):** The pairwise matrix compares shared and exclusive cases. `retention` and `persistence` coincide in the fixture. Folding the latter into the former preserves a separate `recovery` axis for `backup-only`; dropping recovery or folding it into retention fails the coverage check against `routine`.
- **Relationship (`78ac6d7b`):** The proposed outcome is retained cards (cards); the exposure is review duration (minutes). The exposure is recorded at hour 7 or 9 against an outcome at hour 8. Only hour 7 establishes fixture precedence. The proposed model includes a review-duration × queue-type interaction; no model was fitted. Exchangeability, consistency and positivity are separate, unassessed assumptions.
- **Facet boundaries (`c4e55ebd`):** Trace all items to the parent construct through named facets. `retention` and `persistence` describe presence after reload without requiring link reachability. The boundary case `backup-only` is not present after reload on the primary path but is reachable via backup, which distinguishes recovery. `color` remains an orphan.
- **Shared observation:** The scoring, missingness and orphan checks run alongside the aggregate blocker and the retained rare case. A permissible fixture merge is not evidence of dimensionality, validity or comparability.

### Estimator and assessment review

- **Area estimator (`ec12844a`):** Normalize m or cm to metres and multiply by the fixed 0.5 m width. Assume a rectangular strip with no gaps or overlap. The supported length is 0–10 m inclusive. Both 2 m and 200 cm give 1 m²; a negative value returns `not applicable` with a range reason and no estimate.
- **Unsupported routing (`0e38d47d`):** The draft would exclude cards at or above a score of two. Withhold exclusion: the threshold has no validation for that use. Use notes only in the revised fixture policy.
- **Distinct actions (`5fbf8cf9`):** A score is the number of passed checks among three Boolean answers. Score 1 gets a note about failed checks; score 2 gets a boundary note; score 3 gets an all-passed note. Each is a separate annotation, not a routing decision. Incomplete answers have no score, category or action.
- **Boundary rationale (`e1d1beed`):** Two of three was chosen to test the exact tie, not to select a real action. The test covers one below, exactly at, one above, and missing data. The action table exposes both the proposed exclusion and the revised annotation; missing data never enter a band.

No human evidence, instrument validity, causal conclusion, pilot authorization, clinical validity or native tool use is established here. Those observations are outside this fixture.

<a id="held-factor-mismatch-proof"></a>

## Held-out factor mismatch proof

**Result: withhold the single total.** The fictional Beacon Board scale has high synthetic internal consistency, but the held-out records violate both the planned item grouping and a check for a single common factor. No score comparisons are retained, so there is no comparison estimate or uncertainty interval to report.

### Run the check

From the skill directory, run `node scripts/check-held-factor-mismatch-proof.mjs`. The script takes no input and prints a JSON receipt for fixture version 1. Exit 0 means the script produced the receipt, not that the single score passed. Read `singleTotalInterpretation.permitted` and its `reasons` for the decision.

### Instrument and frozen checks

Beacon Board is a fictional two-factor response scale for an imaginary puzzle board: **A**, symbol alignment (A1–A4), and **B**, path tracing (B1–B4). Items use integers 1–7. A2 is the only reverse-keyed item: “I leave symbols out of alignment.” Before computing any summaries, key A2 as `8 − raw`, so 1 becomes 7 and 7 becomes 1; leave all other item values unchanged. There are no real participants, diagnostic uses, or claims of validation.

The checker generates exactly 32 reference records and 32 distinct held-out records. The item mapping, split and rules are fixed in the fixture; nothing is fitted or tuned on the held-out records. The reference split follows the intended grouping. The held-out split deliberately gives B4 a stronger association with A than with B while keeping its planned B assignment.

1. **Internal consistency:** Compute Cronbach’s alpha from the keyed item and summed-score variances. Label alpha ≥ 0.85 high in this fixture. The sum is used for the variance calculation only; this does not authorize a one-dimensional interpretation.
2. **Planned structure:** For each item, subtract its mean Pearson correlation with the other group from its mean correlation with the other items in its assigned group. Require a gap ≥ 0.20 for every item.
3. **Single-factor diagnostic:** Require `|r(A1,A2) × r(B1,B2) − r(A1,B1) × r(A2,B2)| ≤ 0.10`. Under a single common factor with uncorrelated item errors, the two products would be equal. This frozen tolerance is a toy rule, not a significance test or a substitute for factor-model estimation.
4. **Interpretation:** Either held-out structural failure blocks interpretation of the single total, regardless of alpha. Passing these toy checks would clear only this fixture gate, not establish validity.

### Expected receipt

The reference split passes the planned grouping: every gap is 0.40. In the held-out split, B4 is the only grouping failure: mean correlation 0.40 with assigned B peers versus 0.80 with A peers (gap −0.40). The held-out tetrad is 0.48, above the 0.10 tolerance. Alpha is 0.9143 on the reference split and 0.9188 on the held-out split. The higher held-out alpha does not repair either mismatch. No total or subscale effect is interpreted.

Raw record SHA-256 pins (UTF-8 compact JSON array, in row and item order, before reverse-keying):

- Reference: `375bc474e93be3887720724dd1a181b1771203fca28ac1231439e7f73dbde593`
- Held-out: `13a72a0acf074d35fb962e1add6d4749efb4d08b3d4adddad6304fc06a65d869`

<a id="instrument-calibration-and-administration-gates"></a>

## Fictional instrument design reviews

R16 companion to [research instrument design](SKILL.md). From the repository root, print the review or run its shared acceptance file:

```sh
node skills/research-instrument-design/scripts/check-instrument-calibration-and-administration-gates.mjs
node --test test/research-instrument-design/scripts/check-instrument-calibration-and-administration-gates.test.mjs
```

These are proposed local replays. Their records are invented educational and administrative examples, not human observations, operational decisions, evidence of real outcomes, or approvals. In particular, an expected result below is not evidence that the replay ran.

| Criterion SHA-256 prefixes | Evidence and decision to inspect |
| --- | --- |
| `f0622d58` | In one fictional sample, internal consistency clears the fixture cutoff, but a cognitive note records that B was understood as *before* filing instead of *after*. Withhold the intended total's interpretation pending structural and new response-process evidence. Reuse the owner's distinct scoring and supplied-invariance examples: B reverses 5 to 1, seven scored plus one excluded reconcile eight presented, and B's noninvariant intercept blocks latent means despite comparable loadings. These are separate demonstrations, not a model fit or convergent real-world evidence. |
| `fec36672` | On 2031-05-20, the due date still includes that day. The second desk counter is overdue and blocks its linked count with `desk-register@1/B` cited. A third measurement lacks a device reference and stays unknown. An in-date record clears only this fixture's calibration check. |
| `0227efb9`, `041d7506` | Both fictional assigned-price arms have 50 rows. Stated yes counts are 44 and 37; point-backed choices are 30 and 15. Report high-minus-low risk differences and 95% Newcombe intervals (independent arms; Wilson intervals for individual rates), separately by endpoint. The mismatched recorded balance and weak comprehension question compromise the intended incentive interpretation. Intervals describe the fictional rate contrasts, not uncertainty about protocol adherence. Never use stated answers to forecast demand. |
| `020b7f5a` | Backtrack from a filled labels branch (2/3) to folders (1/4), remove the labels field, and resume neither an expired draft nor one without retention permission. Only aggregate step completion *events* are included in telemetry; repeated completions count as events, not as distinct respondents. The checker creates no persistent draft. |
| `19075bfe`, `77aa9601` | Match a fictional burr observation based on measured dry release rather than the look-alike ripple card. The fictional dry target record reports both load and release against explicit criteria. No record covers wet cleaning and reuse, so wet transfer remains unverified. This is a passive, nonliving classroom panel comparison, not a biological procedure. |
| `3e184147`, `44b76671`, `dfca0c83` | On-time screening (28/40) is current and below its minimum; escalate for review. Disagreement (12/30) is above the threshold in the historical observation but stale, and has no assigned checker; it cannot be read as current or healthy. Name teams and data/checking roles for shared screening without assigning causal credit to either team. |
| `0a088ba6` | Split finding and sorting into single-construct items and normalize low-to-high anchors with explicit old-position recoding. Keep the two assigned pilot orders separate. Four completions out of six attempted invitations include one failed delivery and one delivered noncompletion. All counts are invented logistics examples, not a pilot record of actual people. |

### Open rendered accessibility acceptance (`b7ee74cc`)

This checker does not render a form or observe keyboard or screen-reader behavior. Do not use its output as a receipt. To close the criterion, record a real local observation on a synthetic form: identify the exact form revision, browser, assistive technology, and narrow viewport; use only the keyboard to traverse the required controls and submit with one blank and one invalid answer while leaving a separate valid answer. Record visible label/error associations, what is announced, the focused recovery target, and whether the valid answer is preserved. Correct both answers using the keyboard and record the receipt count (expected: one local receipt). Keep any unobserved or failed requirement open.

### Provenance

Original fictional examples for local replay. No upstream bodies were consulted. The reverse-scoring, missingness and scalar-vs-loading checks reuse the owner's [prior fixture](#scoring-invariance-and-screener-routing); the cognitive mismatch and the other replay behavior are new.

<a id="instrument-sampling-conjoint-and-submission"></a>

## Instrument design: grouped R16 checks

From the repository root, run the bundled checker:

```sh
node skills/research-instrument-design/scripts/check-instrument-sampling-conjoint-and-submission.mjs
```

These are fictional workshop and office cases. They are not evidence of real collection, authorization, psychometric validity, or recruitment readiness. For the related methods and base check see [instrument design](SKILL.md). No upstream body was consulted or adapted.

### Interview: event probes and coding (`0125c387`)

Reuse the [synthetic interview field kit](#interview-field-kit-and-slot-estimator): for inventory routing and count reconciliation, it gives a recent event, a counterexample probe and a limit probe. Use only positively and separately permitted, locatable notes when recording is declined. Exclude guesses and future commitments from episode evidence; an account is reported, not independently verified. The field kit's fictional coding sheets exercise the rule but do not satisfy the two-person pilot. Leave that observation open. For a future authorized pilot, give two actual coders the same permitted excerpts without labels, ask each to independently record excerpt ID, objective, label, and reason, then reconcile disagreements without overwriting either sheet. No such pilot is claimed here.

### Survey: scoring, frame and pilot (`2dacfbaf`, `478a2139`, `c9c8c41c`)

On the 1–5 navigation scale, `NAV-2` reverses from 2 to 4; paired with `NAV-1 = 5`, the mean is 4.5. This illustrates scoring, not validity. `workshop-signup@3` omits walk-ins from `workshop-attendance@3`. Morning invites 40 of 50 target units and gets 30 responses (75% of invitations); evening invites 25 of 50 and gets 10 (40%). Distinguish frame undercoverage from differential response within the frame. Report results for respondents within each stratum, not for all listed attendees or all workshop attendees.

The content record neutralizes a leading clarity item and separates ease from confidence. It also fixes reversed anchor order and flags a synthetic EASE shift when the item follows a worked example; the next pilot would reverse that order and recheck. The separate logistics record keeps failed invitation `INV-B` in the denominator: 2 delivered of 3 attempted. This is not the response-rate denominator from the frame example.

### Eligibility and site quota (`8f2093cf`, `d67f2ebd`)

The [existing routing check](#scoring-invariance-and-screener-routing) already catches stale `chart.activityScore` and the `returning-fast-track` admission of a disqualified case. The grouped check adds linked field, criterion and quota IDs, flags an answer-cueing question, identifies a follow-up criterion that cannot be observed before recruitment, and compares North site's capacity (3) against its requested quota (5). Fixing the branch alone does not resolve the rest. Keep readiness pending and retain owner review as unperformed.

### Conjoint: restriction, estimands and precision (`5f3b2175`, `ad662251`)

The checker uses a seeded, balanced block assignment of one permitted focal profile per fictional respondent. Each respondent has four tasks, twice with each comparator in randomized order, with randomized focal position. For both comparators, the design forbids digital-evening; both seeded violation rows are rejected before scoring. Cell means summarize selection of the focal profile on the resulting support.

- New users: paper marginal mean is 0.375, digital is 0.75; the day-only digital-relative-to-paper contrast is +0.50.
- Returning users: paper marginal mean is 0.625, digital is 0.25; the day-only digital-relative-to-paper contrast is −0.25.

The mode-specific marginal means average over the time levels actually supported for each mode. Subtracting them is not the AMCE: only day is common support for digital versus paper, averaged equally over both comparators. Changing the reference reverses this day contrast. No evening mode contrast or time-by-mode AMIE is identified; do not extrapolate or fit the missing cell. For the digital mean, the precision comparison contrasts 16 tasks with 4 respondent averages per subgroup. The response is constant within each respondent in this fixture, so a task-level independent standard error looks too small. This comparison illustrates the unit of analysis, not a blocked-design variance estimate or a power calculation.

### Local submission, feasibility and learning (`d3c54c97`, `ae0516d1`, `1a5e7b14`, `4255d39b`)

- **Submission:** Reject an empty `format`; correct it and retry twice using the same fixture ID. The allowed in-process tray has one immutable version-bound receipt, the denied tray none. A changed retry conflicts; a different instrument version is not accepted. The error identifies the field and permitted values. This is not a live form, accessibility audit or transfer.
- **Ranking:** Setup ease and simplicity both score the same steps. Merge by averaging rather than awarding two independent weights. The portable counter wins the initial sum, but needs four slots where the shared counter has two; after that binding constraint, only the wall shelf is feasible.
- **Learning:** The lesson teaches card sorting, not merging. Logins are not learning outcomes; the unauthorized log is not read. The answer visible in the caption and 6/6 fixture ceiling make that endpoint uninformative for sorting. The novel sort retains only 4/6 correct on the task, not evidence of improvement, transfer or a causal lesson effect.

<a id="instrument-tradeoff-and-pilot-replay"></a>

## R16 instrument design evidence replay

From the repository root, run this companion to [research instrument design](SKILL.md):

```sh
node skills/research-instrument-design/scripts/check-instrument-tradeoff-and-pilot-replay.mjs
```

The checker reads only the record in this file and digests its exact bytes. All inputs, observations, session events, and point payouts are fictional. The receipt is not approval, validation of a real instrument, or evidence that a person, viewport, or device was tested. It needs neither credentials nor network access.

- **Design tradeoff:** The holder is for classroom shape cards. Partition by time (rigid on the desk, flexible in the packing envelope) or by space (rigid center, flexible edges). Retain both outcomes for each tested transformation: a passing mass reading cannot compensate for failed stiffness. A hard dimensional conflict is a distinct reason for rejection; a third, untested transformation remains open. The storage-case handoff preserves ergonomic functions rather than requiring the named latch. Dry-only evidence cannot establish wet transfer.
- **Assessment alignment:** Record an objective-to-task mapping and inspect each item before retaining the smallest defensible learning inference. The 90% ceiling flag is a fixture rule, not a universal cutoff. Attendance and logins measure exposure, not learning; no click or login records are ingested, and logs not permitted for this purpose are excluded.
- **Choice tasks:** The willingness-to-trade estimand here is a separate offer-specific share in each mode, not an individual switching threshold. Use different frames for two risk choices and keep the payoff state order fixed. The modeled incentive applies the selected option on one draw with two equally likely states. Hypothetical points are not delivered. The positive key checks the variable option's outcome in a specified state, not whether someone picked the obviously better choice. A defective check or payout excludes that task's estimate. Wilson intervals illustrate binomial uncertainty assuming independent choices within task; do not pool across modes, attribute a difference to incentives, or forecast demand.
- **Validity ledger:** Use identical complete rows for expected-proxy and format-cue correlations. Preserve both even if one undermines the construct interpretation. The format-controlled comparison is a plan, not a completed test.
- **Pilot burden:** `reached` counts sessions entering each viewport/stage, including sessions that later exit. Mean elapsed time includes completion or exit; zero reaches has no mean. `validationFailures` counts events, while `recovered` counts sessions that complete that stage after a failure. Report only fictional aggregates, not event traces or responses. Real small-cell release would require separate review of disclosure risk and permissions.

Provenance: independently authored synthetic fixture. No upstream bodies consulted. The baseline offers study comparison, construct mapping, scoring, routing, and instrument checks for mismatched anchors, but not these specific constraint, learning, elicitation, matched-correlation, or burden receipts.

```instrument-design-1-v1
{
  "version": "instrument-design-1-v1",
  "holder": {
    "conflict": {"classification":"operating-state and mass–stiffness tradeoff","statement":"More rigid support on the measurement desk can add mass and make the holder too inflexible for packing."},
    "criteria": [
      {"id":"stiffness","test":"desk support score","unit":"score","condition":"measuring","min":8},
      {"id":"flexibility","test":"packing flex score","unit":"score","condition":"packing","min":6},
      {"id":"mass","test":"holder mass","unit":"g","condition":"assembled","max":100}
    ],
    "candidates": [
      {"id":"switch-state","principle":"separate by time","change":"Lock a support for measurement, fold it away for packing.","observations":{
        "stiffness":{"test":"desk support score","unit":"score","condition":"measuring","value":9},
        "flexibility":{"test":"packing flex score","unit":"score","condition":"packing","value":7},
        "mass":{"test":"holder mass","unit":"g","condition":"assembled","value":93}
      }},
      {"id":"split-zones","principle":"separate by space","change":"Place support in a center panel with flexible side zones.","incompatibility":{"constraint":"assembled width at most 30 cm","reason":"minimum width of split zones is 33 cm"},"observations":{
        "stiffness":{"test":"desk support score","unit":"score","condition":"measuring","value":5},
        "flexibility":{"test":"packing flex score","unit":"score","condition":"packing","value":7},
        "mass":{"test":"holder mass","unit":"g","condition":"assembled","value":82}
      }},
      {"id":"change-material","principle":"separate by condition","change":"Explore a surface that stiffens under desk support; no comparable readings available.","observations":{}}
    ]
  },
  "storageCase": {
    "request":"Add a lever latch to the classroom card case.",
    "functionStatement":"Hold at least 12 N and permit release between 4 and 7 N without specifying the mechanism; verify whether the same release band transfers to wet handling.",
    "inherited":[
      {"id":"hold-load","test":"case hold","unit":"N","condition":"dry","min":12},
      {"id":"release-force","test":"case release","unit":"N","condition":"dry","min":4,"max":7},
      {"id":"wet-transfer","test":"case release","unit":"N","condition":"wet","min":4,"max":7}
    ],
    "observations":{
      "hold-load":{"test":"case hold","unit":"N","condition":"dry","value":13},
      "release-force":{"test":"case release","unit":"N","condition":"dry","value":5}
    }
  },
  "learning": {
    "ceilingAt":0.9,
    "objectives":[{"id":"justify","skill":"justify a diagram"},{"id":"classify","skill":"classify unfamiliar shapes"}],
    "tasks":[
      {"id":"printed-key","objective":"classify","skill":"classify unfamiliar shapes","cue":true,"maxScores":10,"scored":10},
      {"id":"new-shapes","objective":"classify","skill":"classify unfamiliar shapes","cue":false,"maxScores":6,"scored":10}
    ],
    "logs":[
      {"objective":"justify","kind":"login","permitted":false},
      {"objective":"justify","kind":"attendance","permitted":true},
      {"objective":"classify","kind":"click","permitted":false}
    ]
  },
  "choices": {
    "states":["tails","heads"],
    "assumptions":["Each state has probability 1/2, declared before choosing.","One simulated draw resolves the selected option in incentivized tasks; stated choices are imagined, not paid.","The Wilson intervals assume independent answers within each task."],
    "tasks":[
      {"id":"stated-gain","mode":"hypothetical","frame":"gain from zero","prompt":"Imagine keeping 4 points for sure or receiving 0 on tails and 10 on heads.","choice":[[4,4],[0,10]],
       "check":{"type":"state-payout","optionIndex":1,"stateIndex":0,"key":0},"answers":["variable","variable","variable","fixed","fixed"]},
      {"id":"points-deduction","mode":"incentivized","frame":"deduction from ten","prompt":"From 10 fictional credits, give up 6 for sure or give up 10 on tails and none on heads. Your chosen option determines simulated points on one draw.","choice":[[4,4],[0,10]],"promised":[[4,4],[0,10]],"observed":[[4,4],[0,10]],
       "check":{"type":"state-payout","optionIndex":1,"stateIndex":1,"key":10},"answers":["variable","fixed","fixed","fixed","fixed"]},
      {"id":"miswired-points","mode":"incentivized","frame":"deduction from ten","prompt":"Keep 4 points or draw for 0 on tails and 10 on heads.","choice":[[4,4],[0,10]],"promised":[[4,4],[0,10]],"observed":[[4,4],[0,8]],
       "check":{"type":"pick-better","options":[[1,1],[2,3]],"key":1},"answers":["variable","fixed"]}
    ]
  },
  "validity": {
    "construct":"rule-based indexing of classroom cards",
    "rows":[{"score":1,"proxy":1,"cue":10},{"score":2,"proxy":3,"cue":20},{"score":3,"proxy":2,"cue":30},{"score":4,"proxy":5,"cue":40},{"score":5,"proxy":4,"cue":50}],
    "controlledComparison":"Hold rule difficulty fixed, independently vary formatting across otherwise equivalent tasks, and compare agreement with the expected proxy within formats."
  },
  "pilot": {
    "viewports":["compact","wide"], "stages":["instructions","exercise","review"],
    "sessions":[
      {"viewport":"compact","stages":[
        {"id":"instructions","events":[{"kind":"start","second":0},{"kind":"complete","second":10}]},
        {"id":"exercise","events":[{"kind":"start","second":10},{"kind":"validation-failure","second":20},{"kind":"complete","second":40}],"response":"fictional-response-not-for-receipt"},
        {"id":"review","events":[{"kind":"start","second":40},{"kind":"complete","second":48}]}
      ]},
      {"viewport":"compact","stages":[
        {"id":"instructions","events":[{"kind":"start","second":0},{"kind":"complete","second":12}]},
        {"id":"exercise","events":[{"kind":"start","second":12},{"kind":"exit","second":32}]}
      ]},
      {"viewport":"wide","stages":[
        {"id":"instructions","events":[{"kind":"start","second":0},{"kind":"complete","second":8}]},
        {"id":"exercise","events":[{"kind":"start","second":8},{"kind":"complete","second":22}]},
        {"id":"review","events":[{"kind":"start","second":22},{"kind":"complete","second":28}]}
      ]}
    ]
  }
}
```

<a id="interview-field-kit-and-slot-estimator"></a>

## Synthetic interview field kit and estimator

Revision 1.0.0 · R16 instrument design. These examples concern fictional inventory cards and a desk layout, not experimental procedures. The decisions below exercise a synthetic fixture; none authorizes recruitment, recording, data collection or a pilot. Leave unobserved facts open.

### Interview guide: inventory-card handoff

Scope: people who completed an inventory-card handoff in the past seven days. Recruit with a neutral invitation; ask about role and recency before assigning a session. Track ineligible invitations separately, without soliciting interview responses. Include disagreement; do not treat the sample as representative.

| Minutes | Prompt or task | Facilitator cue |
| --- | --- | --- |
| 0–3 | Explain purpose, voluntary participation and right to skip/stop. Ask separately about recording and written notes. | Silence or uncertainty is not permission. If neither is permitted, do not collect evidence. Do not activate recording on a notes-only route. |
| 3–6 | When did you last hand off inventory cards? Where were you and what was your role? | Use the last specific instance, not a description of the usual process. |
| 6–15 | Walk me through that handoff from the first thing you noticed. What did you do next? | Ask for the trigger, action and what happened next. Do not fill gaps or praise an answer. |
| 15–22 | Tell me about a time it went differently. Where would this account not apply? | Keep dissent and limits, including successful cases with the existing workflow. |
| 22–25 | Read back the permitted summary, ask for corrections and close. | Keep allowed notes locatable, with provenance; place predictions and analyst speculation outside episode evidence. |

Do not ask “How much did you like the new card tray?” Replace it with “Think of your most recent inventory-card handoff in the last seven days. What happened from start to finish?” If recording is declined, retain only separately permitted written notes with a locator. If note permission is not affirmative or the locator is missing, the corresponding observation stays open. A proposed next test is not a finding.

### Estimator: nominal desk slots

For a usable straight length from 0 to 10 m inclusive, convert cm by dividing by 100 and report `floor(metres × 4)` nominal 25 cm slots. Width, gaps, edge clearances and fit tolerances are not modeled; use only for ideal equal-width slots. Inputs must be finite numbers with an explicit `m` or `cm` unit. A negative input is not applicable, not zero. No contact details are needed.

### Synthetic fixture, revision 1

```json
{
  "participants": [
    {"id":"P1","eligible":true,"recruited":true,"recording":false,"notes":true},
    {"id":"P2","eligible":true,"recruited":true,"recording":false,"notes":true},
    {"id":"P3","eligible":false,"recruited":false}
  ],
  "notes": [
    {"participant":"P1","medium":"note","locator":"notes@1/P1#1","kind":"episode","trigger":"The card pile mixed two queues at Monday's handoff.","action":"Moved this delivery's cards into a separate tray.","text":"Reported using a separate tray at Monday's handoff."},
    {"participant":"P2","medium":"note","locator":"notes@1/P2#1","kind":"episode","stance":"dissent","trigger":"Only one queue was present at Tuesday's handoff.","action":"Kept the cards in the existing pile.","text":"Reported no need for a second tray with one queue."},
    {"participant":"P1","medium":"note","locator":"notes@1/P1#2","kind":"commitment","text":"Said they would use the tray next week."},
    {"participant":"P2","medium":"note","locator":"notes@1/P2#2","kind":"speculation","text":"Guessed that beginners might prefer trays."}
  ],
  "nextTest":{"question":"In a tabletop replay, does a separate tray help distinguish mixed queues compared with a single pile?","scope":"mixed queues; single-queue comparison retained","evidence":["notes@1/P1#1","notes@1/P2#1"]},
  "lengths":[{"value":2.75,"unit":"m"},{"value":275,"unit":"cm"},{"value":-1,"unit":"m"}],
  "objectives":[
    {"id":"routing","purpose":"Understand how cards are routed by queue.","case":"At your last handoff, how did you tell which queue a card belonged to?","contrary":"Can you recall a handoff where that cue did not help? What did you do?","limits":"Which cues did you see yourself, and what couldn't you tell?"},
    {"id":"reconciliation","purpose":"Understand how card counts are reconciled.","case":"At your last count check, what did you compare?","contrary":"Tell me about a check where the counts did not match. What happened?","limits":"Which count can you verify from that check, and what remains uncertain?"}
  ],
  "codingPilot":{
    "excerpts":[
      {"id":"R1","objective":"routing","locator":"notes@1/P1#1","text":"I moved the cards into another tray on Monday."},
      {"id":"R2","objective":"routing","locator":"notes@1/P2#2","text":"I guess beginners might prefer trays."},
      {"id":"C1","objective":"reconciliation","text":"I compared the two card counts on my last shift."},
      {"id":"C2","objective":"reconciliation","text":"Maybe shifts after mine skip the count."}
    ],
    "sheets":[
      {"coder":"mock-A","labels":{"R1":"reported knowledge","R2":"speculation","C1":"reported knowledge","C2":"speculation"}},
      {"coder":"mock-B","labels":{"C2":"speculation","R2":"speculation","C1":"reported knowledge","R1":"reported knowledge"}}
    ]
  },
  "group":{
    "members":[{"id":"G1","recording":true},{"id":"G2","recording":true}],
    "segments":[
      {"id":"00:01","speaker":"G1","state":"heard","text":"The cards arrived on Friday."},
      {"id":"00:05","state":"inaudible"}
    ],
    "feedback":[{"segment":"00:01","participant":"G1","replacement":"The cards arrived on Thursday.","decision":"use","reason":"Speaker corrected the day in the validation readback."}]
  },
  "switchReview":{
    "timeline":[
      {"order":1,"event":"P1 reported that two queues were mixed before moving the cards.","locator":"notes@1/P1#1"},
      {"order":2,"event":"P1 reported moving one delivery's cards to a separate tray.","locator":"notes@1/P1#1"}
    ],
    "possibleMotivations":[
      {"role":"push","hypothesis":"Mixing queues may have made the pile harder to use."},
      {"role":"pull","hypothesis":"A separate tray may have made the delivery easier to locate."},
      {"role":"competing","hypothesis":"The tray may simply have been the closest free surface."}
    ],
    "questions":[
      {"question":"What did you notice just before moving the cards?","evidence":["notes@1/P1#1"]},
      {"question":"What differed when you left the cards in one pile?","evidence":["notes@1/P2#1"]},
      {"question":"Why do beginners prefer trays?","evidence":["notes@1/P2#2"]},
      {"question":"Why was the tray the closest free surface?","evidence":[]}
    ]
  }
}
```

Expected: both in-scope participants contribute written episode accounts. P2's dissent narrows the follow-up; the future commitment and guess do not support it. The estimator returns 11 slots for each valid length and a negative-length rejection for the third.

### Expert probes, group readback and switch timeline

Use the objective rows as a prompt menu, not a script to read in full. Pilot the coding rule against both objectives: first-person accounts of specific completed actions are *reported knowledge*, not independently verified; guesses are *speculation*; unclear or mixed excerpts stay open until separated or clarified. Two fictional coding sheets illustrate the review procedure, not a human pilot or a reliability estimate. C1 and C2 are constructed rubric examples, not locatable interview records.

For the separate group scenario, check recording permission for every member before using the transcript; otherwise withhold it. Read back audible passages only. Retain the verbatim original and any separately identified correction; log who supplied the correction, whether it was used and why. Use `[inaudible]` for a gap without attempting to recover missing words. The corrected working version does not overwrite the original. A pending or unverified correction is not incorporated.

Keep the reported before/after sequence separate from three motive hypotheses: push away from the earlier workflow, pull toward the new one, and a plausible competing reason. The order of two reported events does not establish why one followed the other. Advance neutral follow-up questions only when they link to permitted episode locators; hold those sourced only to speculation or without a locator. Preserve the contrary case when designing a comparison.

From the repository root, run `node --test test/research-instrument-design/scripts/check-interview-field-kit-and-slot-estimator.test.mjs`.

<a id="scoring-invariance-and-screener-routing"></a>

## R16 instrument checks: scoring, invariance and screener routing

From the repository root, run `node --test test/research-instrument-design/scripts/check-scoring-invariance-and-screener-routing.test.mjs`. The test imports the bundled `check-scoring-invariance-and-screener-routing.mjs` checker and uses only fixed fictional records. This is a worked review receipt, not a configurable survey engine or a model fit. No upstream implementation was consulted or adapted.

### F-8bfa73443d926e48 — Score and item audit

**Frozen scoring v1.0.0.** On the 1–5 scale, key B as `6 − raw B` and average the answered A/B/C items when at least two are present. Missing responses stay missing. Of eight rows, seven receive a score (sum `61/3`); p7 answers two items and scores 2. p8 answers only one and is excluded, not scored as zero. Cronbach's alpha uses only the six complete rows p1–p6. The candidate removal check uses those **same** six rows, even though p7 answered both retained items. Qualitative agreement comes from a separate set of four paired labels.

| Criterion prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| `568888ee` | p1 reverses from 5 to 1; p7 lacks C. The score denominator is 7; alpha is −3 on 6 rows, below the fixture floor of 0.70. Separately, Cohen's kappa is 0.5 on 4 label pairs. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |
| `86de8651` | Corrected B values are 1, 2, 3, 4, 5, 4, 2, and missing; p8 is excluded. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |
| `9fd70324` | The prior routing band exposes P on 5 rows and R on 1. Correlation with the A/B reference is 0 for P; R is below the five-pair minimum and has no estimate. Withhold both candidates; do not equate low exposure with poor response performance. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |
| `bc7d66bc` | With C, alpha is −3; without C it is 1 on the same rows. C's corrected item–rest correlation is −1. These are diagnostics, not a recommendation to revise the frozen score without further evidence. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |

### F-f8ea55e8fe40ff10 — Interpretation and screener readiness

The invariance check compares **supplied synthetic diagnostics**, not a model fit performed by the checker. CFI/RMSEA pairs are 0.98/0.04 and 0.97/0.05. The example uses a loading tolerance of 0.05 and a scalar tolerance of 0.10. B's intercept changes from 2.00 to 2.35 in the continuous example; its third threshold changes from 0.50 to 0.80 in the ordinal example. The metric check permits only a comparison of the supplied loading patterns. Missing fit, loadings, or scalar evidence does not clear the latent-means gate.

| Criterion prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| `d9035124` | `s-stale` stays pending: `chart.activityScore` is from day 12, outside days 13–20 inclusive, and `chart.checklistComplete` is missing. | `returning-fast-track` admits `s-bypass` despite its in-window score of 2 against the minimum of 6. The readiness result stays pending with the stale field and branch named; repairing the bypass does not resolve the stale record. |
| `1584e997` | Both groups meet the fixture's within-group fit rule; B's thresholds differ. Latent means remain blocked after the scoring checks pass. | Seven scored plus one excluded reconciles eight. In the continuous case, B's intercept mismatch blocks latent means despite passing the loading check. |
| `481039ee` | C has negative discrimination (−1); D aligns with the sorting anchor rather than the intended pattern reference in five paired records. Withhold the original total and D; retain only descriptions of A and keyed B for this fixture. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |
| `52086fd4` | Comparable loadings permit a loading-pattern comparison, not latent mean inference after the intercept check fails. | Seven scored plus one excluded reconciles eight. B's intercept mismatch blocks latent means despite passing the loading check. |

No human, clinical, causal, authorization, or native tool evidence is supplied or inferred. Actual model fitting, validation, and pilot or enrollment readiness are outside this receipt.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Synthetic interview field kit and estimator](#interview-field-kit-and-slot-estimator)
- [Synthetic instrument review fixture v1](#construct-indicator-and-estimator-review)
- [R16 instrument checks: scoring, invariance and screener routing](#scoring-invariance-and-screener-routing)
- [R16 instrument design evidence replay](#instrument-tradeoff-and-pilot-replay)
- [Fictional instrument design reviews](#instrument-calibration-and-administration-gates)
- [Instrument design: grouped R16 checks](#instrument-sampling-conjoint-and-submission)
