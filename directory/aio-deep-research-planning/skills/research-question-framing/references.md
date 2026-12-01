# research-question-framing references

Worked examples and method guides for the research-question-framing skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="boundary-worksheet-and-goal-coverage"></a>

## R04 boundary worksheet and goal coverage map

Companion to the research-question-framing skill. Use it before freezing a question: compare at least two boundaries, then check that the proposed subquestions cover the chosen decision. This is a worked, entirely synthetic example, not a protocol receipt or authorization. The only runnable check is the first-party offline test at `node --test test/research-question-framing/scripts/check-boundary-worksheet-and-goal-coverage.test.mjs`. No records, services, people, or workloads in the example are real.

### Boundary worksheet

1. Write the decision, question family, unit and relation before opening the record inventory. Classify records against eligibility before checking access. An inaccessible eligible cohort stays eligible and limits inference. An available record at an excluded granularity does not substitute for an eligible observation. Keep an exclusion example and a trigger for reopening the question, not for silently changing eligibility.
2. For each boundary, state included mechanisms, start/end clocks, unit, outside work and who disputes the choice. Record the needs and capacity of affected roles with citations, including roles outside the boundary. Compare feasibility of the same decision under each boundary and name which responsibilities move into, out of, or across it.
3. Keep component and system versions connected by one decision but distinguish their units, mechanisms and evidence. Compare nested clock windows only on complete, matched traces. A component observation cannot stand in for system evidence; a complete worked trace still only describes that trace, not inaccessible people or general performance.

**Worked reading.** For the synthetic kiosk staffing decision, the analytic entity is one person, linked to their first request. The component timing unit is the menu interaction within that request; the system timing unit is the person's first request from menu open to optional queue acceptance. Moving from menu-only to menu-plus-queue exposes assisted triage and queue wait. The optional queue is upstream of final intake: assisted requests must be admitted before intake can process them. Front desk triage is outside the first accounting boundary but still receives six minutes of new work per window (`work-note`). It needs accessible intake and protected triage time (`desk-note`). The menu-only estimate fits the menu team's allocation, conditional on that external handoff. The broader estimate is not feasible at the recorded desk allocation. The menu team would exclude the queue for a menu-only target; the desk would include it for the staffing decision (`boundary-notes`). On the complete trace, the timing scope changes from 20 to 65 seconds. On the component-only trace, the system window cannot be reported. Organization summaries and repeat requests are excluded; assisted-window first requests are eligible but inaccessible. Until access is resolved, restrict descriptive inference to accessible, eligible observations with the relevant measurement. Reopen eligibility only if the decision changes to allocation across organizations.

### Goal coverage map

1. List the parent decision dimensions, then map each leaf to the parent and a dimension. Mark all mandatory edges AND and alternatives OR. For each precedence edge, name the predecessor and why the successor needs its answer; record an answer order separately from AND/OR membership.
2. Compare each question's unit, outcome and purpose for overlap. Distinguish a duplicate question from two intentionally alternative methods. Flag missing dimensions and redundant leaves before accepting the decomposition. A missing resource makes the dependent leaf provisional, not feasible or answered.
3. Keep observational description distinct from a proposed causal estimate. A justified answer order, documented resources and a well-formed map do not establish causal identification or authorize research.

**Worked reading.** Audit the timing records AND describe baseline timing AND plan one of two effect measurements (randomize wait display OR use a staged rollout with a comparison). The audit precedes description; description precedes either causal question because it establishes the baseline outcome and its measurement window. The staged rollout remains provisional while comparable staffed windows are unconfirmed. The extra baseline question is redundant, and accessibility is uncovered. Do not accept the decomposition yet.

### Synthetic revision 1

The fenced JSON is the single fixture for both worksheets. The focused tests pin its exact UTF-8 text with LF line endings and replay each original and consolidated criterion separately. IDs in the fixture refer only to synthetic entries below; they are not external provenance.

```json
{
  "decision": "Staff the practice kiosk for first requests",
  "questionFamily": "How long does a person's first request take under the proposed staffing?",
  "scope": {"entity": "person", "relation": "first request", "reopenWhen": "The decision changes to allocation across organizations."},
  "records": [
    {"id": "walk-up", "entity": "person", "relation": "first request", "access": "available", "clocks": {"open": 0, "submit": 20, "accept": 65}},
    {"id": "menu-only-trace", "entity": "person", "relation": "first request", "access": "available", "clocks": {"open": 0, "submit": 12}},
    {"id": "assisted-window", "entity": "person", "relation": "first request", "access": "unavailable"},
    {"id": "repeat-users", "entity": "person", "relation": "repeat request", "access": "unavailable"},
    {"id": "organization-rollup", "entity": "organization", "relation": "summary", "access": "available"}
  ],
  "roles": [
    {"id": "menu team", "allocation": 10},
    {"id": "front desk", "allocation": 4, "needs": ["Accessible intake", "Protected triage time"], "evidence": "desk-note", "salience": "Owns assisted triage; the queue cannot accept these requests without it."}
  ],
  "components": [
    {"id": "menu", "role": "menu team", "mechanism": "form entry and submit"},
    {"id": "queue", "role": "front desk", "mechanism": "assisted triage and queue wait", "optional": true, "upstreamOf": "final intake"}
  ],
  "work": [
    {"activity": "menu support", "role": "menu team", "before": 6, "proposed": 8, "evidence": "work-note"},
    {"activity": "assisted triage", "role": "front desk", "before": 0, "proposed": 6, "evidence": "work-note"}
  ],
  "positions": [
    {"component": "queue", "role": "menu team", "include": false, "reason": "The menu target ends at submit.", "evidence": "boundary-notes"},
    {"component": "queue", "role": "front desk", "include": true, "reason": "Staffing must account for assisted triage.", "evidence": "boundary-notes"}
  ],
  "boundaryOptions": [
    {"id": "component", "unit": "menu interaction within a first request", "includes": ["menu"], "question": "How long from menu open to submit for a person's first request?", "from": "open", "to": "submit"},
    {"id": "system", "unit": "person's first request", "includes": ["menu", "queue"], "question": "How long from menu open to queue acceptance for a person's first request?", "from": "open", "to": "accept"}
  ],
  "notes": {
    "work-note": "Synthetic proposed minutes per window: menu support moves from 6 to 8; assisted triage is handed off from the kiosk to the desk, moving desk work from 0 to 6 minutes.",
    "desk-note": "Synthetic desk statement: we need accessible intake and protected triage time; only four staff minutes per window are allocated.",
    "boundary-notes": "Synthetic menu team prefers the submit clock for the menu target; the desk disputes exclusion of the queue for staffing."
  },
  "goal": {
    "id": "staffing",
    "dimensions": ["audit", "baseline", "effect", "accessibility"],
    "allOf": ["audit", "describe", "effect-choice"],
    "choice": {"id": "effect-choice", "anyOf": ["randomized", "staged"]},
    "resources": {"comparable staffed windows": "unknown"},
    "leaves": [
      {"id": "audit", "parent": "staffing", "dimension": "audit", "kind": "audit", "unit": "person's first request", "outcome": "clock completeness", "method": "record audit", "question": "Which traces have the required clocks?"},
      {"id": "describe", "parent": "staffing", "dimension": "baseline", "kind": "descriptive", "unit": "person's first request", "outcome": "baseline latency distribution", "method": "baseline summary", "question": "What is the baseline distribution of latency?"},
      {"id": "describe-again", "parent": "staffing", "dimension": "baseline", "kind": "descriptive", "unit": "person's first request", "outcome": "baseline latency distribution", "method": "baseline summary", "question": "How is baseline latency distributed?"},
      {"id": "randomized", "parent": "staffing", "dimension": "effect", "kind": "causal", "unit": "person's first request", "outcome": "effect of wait display on latency", "method": "randomized assignment", "question": "What effect does the display have under random assignment?"},
      {"id": "staged", "parent": "staffing", "dimension": "effect", "kind": "causal", "unit": "person's first request", "outcome": "effect of wait display on latency", "method": "staged rollout comparison", "question": "What effect does the display have in comparable rollout windows?", "requires": ["comparable staffed windows"]}
    ],
    "precedence": [
      {"before": "audit", "after": "describe", "why": "Determine clock completeness before summarizing baseline latency."},
      {"before": "describe", "after": "randomized", "why": "Establish the baseline outcome and measurement window before specifying the effect estimate."},
      {"before": "describe", "after": "staged", "why": "Establish the baseline outcome and measurement window before specifying the effect estimate."}
    ]
  }
}
```

<a id="framing-decision-worksheet"></a>

## R04 framing decision worksheet

Use this worksheet between a source-linked shortlist and a frozen question. It records *why* a formulation is ready to take to design review and what would change that decision. It supplements the [boundary and goal worksheet](#boundary-worksheet-and-goal-coverage) and the [question handoff](SKILL.md); it does not produce a protocol receipt, clear a feasibility hold, or authorize any search, pilot, or study. Work from supplied, permitted local material. In a real worksheet, cite each supporting or conflicting passage with a stable source ID, exact revision and locator. For a proposed definition, cite its authoring decision instead of presenting it as an observed fact. The inline excerpts below are all fictional, at revision `1`; labels such as `E §2` point to these excerpts, not to external evidence.

### 1. Bind the evidence brief to the current frame

Keep a brief before recommending a field-specific formulation. Record the exact question revision, who confirmed which population and exclusions at which turn, and the operative mechanism, outcome and intended claim. Attach an evidence row per decisive premise: claim, locator and applicable setting, direct support (or conflict), inference and its bridge, or unknown with a missing check. Support for a comparison in one setting does not support transfer by default.

Use the existing closest-work comparison on objective, mechanism and evaluation. Record the strongest overlap or rejection risk, the decisive passages and their limits. Keep search failures or no hits separate from comparison evidence. If the mechanism changes, retain the earlier confirmation and assessment against their old revision, mark its closest-work *decision* stale for the new question, and record which scope statements still match and which need reconfirmation. Refresh the assessment against the new mechanism, even if some excerpts can be reused; if evidence is unavailable, record the check as blocked. Before advancing novelty or transfer, specify a small discriminating probe: conditions held equal, competing predictions, measure and observation that would rule out the proposed explanation or transfer, and what to do with an inconclusive outcome. A proposed probe does not resolve the uncertainty; record the result separately if the probe is later authorized and performed. Neither a probe nor a negative search establishes novelty.

**Fictional notes.** `E §1`: “The researcher confirmed at turn 2: first-time volunteers at the practice archive, one labeling round, no expert reviewers.” `E §2`: “In the quiet training room, volunteers with a worked example omitted fewer fields than those with a checklist.” `E §3`: “A second training-room exercise compared immediate and delayed feedback after the same practice task; it measured omitted fields, not response under interruption.”

**Decision entry.** Q1 tests guidance by example and cites `E §2` as closest work. Q2 replaces guidance with immediate feedback. E §1 still identifies the intended scope, but its confirmation is for Q1; carry it forward as a proposed invariant and request confirmation of Q2 rather than assuming approval. The Q1 comparison is stale for Q2. In the refreshed local assessment, `E §3` overlaps Q2 on feedback timing and outcome; the interruption setting differs and prior coverage there is unknown. That direct overlap limits an originality claim; the expectation that feedback survives interruptions is an inference, not a measured transfer result. Keep Q2 provisional. Proposed toy probe: hold practice materials constant and vary feedback timing and scripted interruptions. The transfer prediction is fewer omissions with immediate feedback even under interruption; the context-dependent rival predicts a timing advantage only in quiet conditions. If the quiet advantage is present but misses a predeclared minimum under interruption, drop the transfer premise for the tested conditions; if the quiet contrast is unclear or counts too small, hold the premise and inspect measurement before retrying. No probe has been run.

### 2. Separate the objective, guardrails and means

Write one method-free objective in the form “change [operational measure] in [direction] for [unit, scope] while holding [guardrail].” Give each objective or constraint an ID, measure and comparison, threshold or direction, and ownership or source. Distinguish a fixed floor from a no-degradation comparison against a baseline; if both apply, record both. Under the parent objective, link each mandatory check to its dimension and mark which criteria must pass together. List proposed means separately. For each feature name the check it is expected to help and why; if there is no defensible link, park it rather than modifying the objective to accommodate it.

**Fictional decision `O §1`.** For paired reviewers of practice archive labels, shorten median adjudication minutes per disputed batch and increase completed records per staffed hour without compromising independent pre-adjudication agreement. The agreement floor is 90%; the decision additionally requires no drop below the matched baseline. Required checks: compare batch minutes at comparable batch sizes (**speed**); compare records per staffed hour at fixed staffing and batch mix (**throughput**); compare exact first-pass reviewer matches divided by double-coded records against both the floor and baseline (**agreement**). All apply together; an unknown check leaves readiness open. Auto-sorting is a proposed means, not an objective; its time benefit is untested. An animated status banner has no stated link to any check and is parked.

### 3. Compare formulations and record readiness

Evaluate at least two formulations of the same aim before freezing one. Choose the schema to match what the question asks, not what sounds more novel. For every option record its exact question, rationale and claim kind, intended contribution, target unit/population and boundary, operational outcome or construct, applicable evidence and permissions, and what can and cannot be claimed. Fill applicable slots with value plus locator; mark missing or inaccessible slots `unknown` with the specific reason and missing check, and mark genuinely unused slots `not applicable` with a reason. Match the record to the kind of question:

| Kind | Additional slots and readiness checks |
| --- | --- |
| Causal | Exposure or assignment, counterfactual/comparator, timing, outcome, identification assumptions and why the design meets them. Check that a comparison is observable and access is confirmed; neither alone establishes identification. |
| Descriptive | Observable measure, denominator, coverage and time window. Check completeness and distinguish the observed sample from the intended population. A counterfactual is not required for a distribution. |
| Interpretive | Phenomenon, context, whose accounts, sampling and interpretation procedure; claims remain about evidenced meanings or accounts, not effects or prevalence. |
| Exploratory | Target signal and how it could be observed, including a defined observable qualitative indicator if appropriate. Keep an intended construct pending when its measure is not yet specified or available. |

Record the selection criteria before ranking: contribution or interest, practical/policy relevance, data access and measurement, required identification or interpretive credibility, and ethical/scope limits. Interest and policy stakes are separate from readiness and cannot compensate for a failed required criterion. Rank for the current decision and permitted evidence. Keep deferred or rejected formulations with their unresolved assumption, allowed claims and reopen condition; a hold here is not a verdict about all possible designs. Link the selected option to a specific design question or choice. Preserve disagreement rather than making endorsement implicit.

**Wording pass.** Under each relevant criterion (construct clarity, claim strength, scope and measurability), quote the smallest exact phrase that causes the problem, explain the mismatch, and propose a minimal repair. Keep the starting question and population. For fictional draft `Q §1`, “Does the sorting screen **drive** **engagement/accuracy** among first-time archive volunteers?”, `drive` implies a causal contrast and `engagement/accuracy` conflates distinct constructs. To ask a narrower descriptive question: “What fraction of required label fields were completed in the recorded first practice round among first-time archive volunteers using the sorting screen?” Leave accuracy and engagement unassessed; completion is not either one.

**Worked comparison.** `D §1`: “All permitted traces are from first-time archive volunteers using the sorting screen during their first practice round. Each lists required fields and whether each field was filled. Auditors found every trace from the recorded round, but no later rounds were supplied.” `D §2`: “No unsorted traces are in the supplied archive; access to the older archive is unconfirmed.” `D §3`: “Three first-time volunteers described difficulty finding the next field in debrief snippets. Recruitment and coverage are undocumented.” `D §4`: “The practice-board decision is whether to spend limited staff time expanding the screen.”

| Rank today | Formulation and fit | Evidence, contribution, limits and next decision |
| --- | --- | --- |
| 1 | What fraction of required fields were filled in the recorded first round by first-time volunteers using the screen? Descriptive schema: baseline coverage, not an effect. | Unit: a volunteer's recorded first-round form; measure: filled required fields / required fields per form; scope and observed condition: `D §1`. Summarize the distribution across those forms, stating the observed coverage. Useful for recognizing baseline omissions before spending staff time (`D §4`), not for estimating the screen's benefit. |
| 2 | How did first-time volunteers describe finding the next field? Interpretive schema because the question concerns experience. | Context and speakers: `D §§1, 3`; start a bounded reading of the three debrief snippets for recurring difficulties and contrary accounts, without claiming representative coverage or a frequency for all volunteers. Record the missing sampling rationale before expanding the claim. |
| Held | Does the screen increase completion in the first round for first-time volunteers? Causal schema because the decision concerns the effect of screen exposure. | Observed exposure, timing, outcome and population: `D §1`. Untreated comparator: unknown; an unsorted cohort is not observable in the supplied records, access is unconfirmed and comparable assignment is not established (`D §2`). The potential effect matters to allocation (`D §4`), but no effect estimate is supported. Reopen if a permitted comparator and credible identification plan are available; don't discard the intended causal question as universally infeasible. |
| Pending | Which interaction signals indicate sustained engagement among the same volunteers? Exploratory schema because the signal is not defined. | Population: `D §1`; sustained-engagement measure and longer observation window: unknown (`D §1` supplies only completion in round one). Specify a signal and establish access before choosing a design; do not substitute first-round completion as a validated engagement measure. |

### 4. Map stakeholder evidence before changing the problem boundary

For each affected role record the task, sought outcome, any suggested feature, dependency and exact statement locator. Assess decision or enforcement power, legitimacy (basis for standing), urgency (including deadlines) and dependency separately, each with its evidence or an explicit unknown. Missing evidence is not zero influence; a preferred feature is not an outcome. Then annotate disagreement over goals or values, boundary shifts, feedback effects and stability of the stopping rule with evidence by dimension. Distinguish an explicitly stable condition from one nobody has observed. If two values both matter, document benefit and overuse harm at both poles, sourced warning thresholds and a reversible practice change when either threshold is reached. Do not force a permanent winner.

**Fictional interview excerpts.** `S §1`, desk coordinator: “A portal would help. I need to tell contributors whether their practice entry arrived before tomorrow's setup. The registrar supplies the receipt list.” `S §2`, volunteer: “I need to correct my entry privately before the display opens next week. Only the registrar can post corrections; a public note today would expose my draft.” `S §3`, registrar: “I decide what goes on the display, not who enforces desk procedures. I need a reconciliation record before each opening. Version 2 of the exercise adds remote entries: once we hid all receipt statuses, desk inquiries rose to four per shift.” `S §4`, meeting note: “Trial rule: use visible ticket status without identifiers, with private correction details. One displayed identifying detail triggers a switch to private status until the display is corrected. At three unresolved receipt inquiries per shift, restore or expand anonymous status cues. Close intake once all desk tickets have a receipt decision, unless a remote ticket cannot enter that queue.”

| Role | Outcome and request | Power / standing / urgency / dependency |
| --- | --- | --- |
| Desk coordinator | Know whether an entry arrived in time to answer contributors; portal is a suggestion, not the task (`S §1`). | Desk enforcement authority unknown; standing from answering contributors; deadline tomorrow; depends on registrar's receipt list (`S §§1, 3`). |
| Volunteer | Correct their own draft without exposing it (`S §2`). | Cannot post corrections; other enforcement influence unknown; standing as draft author; before next week's display, with immediate exposure concern; depends on registrar (`S §2`). |
| Registrar | Reconcile entries before display (`S §3`). | Decides display, desk enforcement unknown; standing as reconciliation owner; each opening; depends on the ticket decisions used for reconciliation (`S §§3–4`). |

Desk needs timely visibility while the volunteer needs immediate confidentiality; an unredacted public update could meet one need and harm the other (`S §§1–2`). The earlier desk-only boundary changed with remote intake (`S §3`); whether every remote ticket reaches the queue is unknown, not stable. The registrar's display responsibility remains stated; withholding all statuses previously increased inquiries (`S §3`), but no long-term effects are observed. Apply the provisional stopping rule from `S §4` only to tickets that can enter the queue. Revisit at the first observed excluded remote ticket, before declaring intake complete. More transparency helps receipt tracking but may expose drafts; one identifying disclosure triggers temporary private status. More confidentiality protects corrections but can hide receipt status; three unresolved inquiries in one shift trigger more anonymous cues, not publication of private content. Both thresholds come from the trial rule (`S §4`), not from measured effectiveness.

### 5. Preserve the route from original frame to next test

Keep the exact original wording and revision alongside each alternative. Record the constructive step between them: which construct, assumption or measurement changes, which scope elements stay fixed, which observations become possible or are excluded, and which inference is lost. Record competing reviewer views and what would settle the disagreement. For a borrowed method or combined mechanism, map each source premise to its role, state the shared mechanism and the setting assumption that fails or is untested, and explicitly mark any unsupported bridge. Compare alternatives with predictions that differ on the same observable outcome where possible. Name the test, predicted outcomes and decision for an inconclusive result as in section 1. Do not run a probe to compensate for an unresolved access or approval requirement.

**Fictional reframing log.** `R §1`: “Why don't first-time archive volunteers engage with the first-round survey?” `R §2`, mock materials log: “One survey prompt uses an undefined term; the mock form records item skips but not motivation.” `R §3`, toy lab task: “Everyone viewed the same on-screen reminder; it helped participants notice a missed step.” `R §4`, mock field setup: “Invitees use different channels, and delivery of reminders is not logged.” `R §5`, reviewer note: “One reviewer suspects unclear wording; another suspects invitation reach. Neither has observed a distinguishing check.”

- **Measurement reframe:** “Among first-time archive volunteers who open the first-round survey, how often is the undefined item skipped?” Retain the target volunteers and first round; make the opener-only observation boundary explicit. Replace latent engagement with item skip rate conditional on opening (`R §§1–2`). No inference to never-openers or motivation. The proposed mechanism is that clarification reduces uncertainty at the prompt (`R §2` motivates the ambiguity premise); `R §3` motivates a separate attention/cue premise, not a finding that reminders change comprehension.
- **Recruitment/transfer alternative:** keep the same eligible population and round and model the step from invitation to opening, rather than measuring skips after opening. Borrow the lab reminder as a cue to a missed step (`R §3`); reliable cue exposure in the lab is not assured across field channels (`R §4`). The bridge from noticing a cue after seeing it to more intended recipients opening the survey is unsupported; mark transfer untested and retain the reviewers' disagreement (`R §5`).
- **Composite hypothesis and rival:** a cue draws an opener's attention back to a missed item (attention premise from `R §3`), and clearer wording then lets the opener answer it (ambiguity premise from `R §2`). Neither source shows that cueing and clarification work together on survey prompts; that bridge is untested. The pure reach rival (`R §§4–5`) predicts more opens, not lower conditional skip rates.
- **Proposed discriminating check for the viable reframe:** on toy forms, vary wording at fixed reminder delivery and separately vary reminder presence at fixed wording, recording opens and skips among openers. Among openers, also compare an on-form cue with no cue at both wording levels to separate the cue-plus-clarification hypothesis from clarification alone. A larger cue benefit for clear wording than for undefined wording, at similar opening rates, would favor the composite account; more opens with invitation reminders but unchanged conditional skip rate fits reach instead. If the cue contrast is unclear, keep the composite bridge unresolved. Even in the toy comparison, distinguish its outcomes from behavior in the intended field population.

### Handoff

Retain the objective/constraints, option comparison, evidence and pending checks, and any stakeholder or revision entries that affect selection. Freeze only the chosen bounded formulation through the existing handoff; keep omitted and held alternatives attached to the rationale, not folded into the chosen claim. Consequential changes go back to the relevant evidence, stakeholder, or design decision owner; the worksheet neither approves the revised design nor reports completed research.

### Local framing record

Use `planQuestionFraming(input)` from `../scripts/build-question-framing-handoff.mjs` to assemble or review the [R04 framing worksheet](#r04-framing-decision-worksheet). The operation takes plain records and returns a planning handoff. It does not search, inspect files, authorize a probe, perform a design review, or establish novelty. The caller decides what the evidence supports; the operation resolves citations and applies the rules below to those supplied assessments. The shared acceptance fixture in the source checkout (`node --test test/research-question-framing/scripts/build-question-framing-handoff.test.mjs`) shows a complete set of inputs using a fictional map library.

Every cited source in `sources` needs an `id`, exact `revision`, `locator`, and `excerpt`. Evidence rows use `{ status: 'direct', value, source }`, `{ status: 'inference', value, source, bridge }`, or `{ status: 'unknown', reason, source? }`. A missing value is not a zero and an unobserved condition is not stable. Unknown citation IDs are rejected.

| Optional input | What to provide | What the operation does |
| --- | --- | --- |
| `brief` | Prior/current revision, exact scope and mechanism, a researcher confirmation with its turn, dated-by-revision closest-work assessments, comparison/transfer findings, search record, and proposed probe | Keeps historical confirmation and comparisons inspectable. Requires assessment and probe at the current version, even when prior evidence can be reused. Failed search and a proposed probe cannot establish novelty; inferred transfer stays provisional. |
| `objective` | One ID and unit, separate decreasing speed measure, increasing throughput measure, fixed agreement floor and optional no-degradation requirement, plus proposed features and their reasoned check links | Maps the three mandatory checks to one objective using the existing goal coverage helper. Features are separate; features with no reasoned link to a check are flagged, not used to redefine the goal. The map does not score measured performance. |
| `options` | One aim, four supported schema kinds (`causal`, `descriptive`, `interpretive`, `exploratory`), and cited findings for each option's relevant slots and criteria; optional exact wording annotations | Ranks documented options ahead of pending options. Within each readiness tier, directly documented contribution comes first, then fewer gaps, then supplied order. Policy stakes do not clear gaps. The selection is a design-review recommendation for the recorded data only. Failed or missing checks preserve the alternative and its reopen condition. Wording edits are anchored to unique exact spans, preserve everything outside those spans, and cannot replace the population anchor. The caller supplies the criterion, rationale, and replacement; this is not automated semantic diagnosis. |
| `stakeholders` | Role tasks, outcomes, optional feature requests, four salience dimensions, cited conflicts and problem dynamics, two poles with cited benefits/harms and review thresholds, plus a stopping-rule threshold | Keeps sourced outcomes separate from requests and incompatible positions inspectable. Numeric observations can trigger practice changes and reconsideration of stopping. Missing observations are reported as unobserved, and hitting one threshold does not permanently select that pole. If both warnings are reached, review both actions before changing practice. |
| `reframing` | Original and candidate wording and constructs, invariant population, changed assumptions and observation boundaries, evidence linked to premise roles, reviewer positions, and proposed tests | Traces each candidate back to the original revision and refuses a changed target population. A narrower observation boundary is allowed if stated. Borrowed methods record a violated setting assumption, cited premises and an unsupported bridge, not a successful transfer. A current probe can move a measurement reframe to probe review, not clear its unsupported claims. |

For any proposed probe, provide the matching `revision` and `mechanism`, the contrast, controls and measure, the rival, two distinct predictions, what would rule out the proposed account, and an inconclusive disposition. Keep any later observations and approvals separate. Before freezing the question, carry forward the relevant pending checks, alternative formulations, dissent and decision thresholds through the existing handoff.

<a id="socratic-framing"></a>

## Socratic framing: sharpen a question by asking, not telling

Use this mode when the researcher has a topic or a vague question and would learn more by working it out than by receiving a framed question. The assistant asks; the researcher answers; the framed question is recorded only when the researcher states it.

### Rules

- Ask one question at a time and wait for the answer.
- Do not supply the answer inside the question ("Do you mean X?") until the researcher has tried twice.
- Reflect the researcher's answer back in one sentence before the next question, so misunderstandings surface.
- Stop asking when the stopping rule below is met, or when the researcher asks for a direct proposal.

### Question bank

Work roughly in this order, skipping what is already clear.

| Aim | Questions |
|---|---|
| Phenomenon | What exactly have you observed or want to explain? Where and in whom? |
| Why it matters | Who would act differently if they knew the answer? What decision or theory depends on it? |
| Current knowledge | What is already known? What is the best existing answer, and what is wrong with it? |
| Unit and scope | What is the unit of analysis? Which population, setting, and period? |
| Outcome | What would you measure to know the answer? How would you recognize being wrong? |
| Comparison | Compared with what: a baseline, another group, an earlier time, a theory's prediction? |
| Feasibility | What data, access, and time do you have? What would you have to give up? |
| Type of question | Is this descriptive, explanatory, predictive, or about an intervention? |

### Stopping rule

Stop when the researcher can state, in their own words, a question that names the population or unit, the outcome, the comparison, and the scope, and can say what result would count against their expectation.

### Record

Save the dialogue summary (questions asked and key answers), the researcher's final wording, and any open points. Then continue with the standard method of `research-question-framing` to check and version the question.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [R04 boundary worksheet and goal coverage map](#boundary-worksheet-and-goal-coverage)
- [Local framing record](#local-framing-record)
