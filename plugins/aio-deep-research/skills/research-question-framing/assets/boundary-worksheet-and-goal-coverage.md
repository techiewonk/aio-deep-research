# R04 boundary worksheet and goal coverage map

Companion to the research-question-framing skill. Use it before freezing a question: compare at least two boundaries, then check that the proposed subquestions cover the chosen decision. This is a worked, entirely synthetic example, not a protocol receipt or authorization. The only runnable check is the first-party offline test at `node --test test/research-question-framing/scripts/check-boundary-worksheet-and-goal-coverage.test.mjs`. No records, services, people, or workloads in the example are real.

## Boundary worksheet

1. Write the decision, question family, unit and relation before opening the record inventory. Classify records against eligibility before checking access. An inaccessible eligible cohort stays eligible and limits inference. An available record at an excluded granularity does not substitute for an eligible observation. Keep an exclusion example and a trigger for reopening the question, not for silently changing eligibility.
2. For each boundary, state included mechanisms, start/end clocks, unit, outside work and who disputes the choice. Record the needs and capacity of affected roles with citations, including roles outside the boundary. Compare feasibility of the same decision under each boundary and name which responsibilities move into, out of, or across it.
3. Keep component and system versions connected by one decision but distinguish their units, mechanisms and evidence. Compare nested clock windows only on complete, matched traces. A component observation cannot stand in for system evidence; a complete worked trace still only describes that trace, not inaccessible people or general performance.

**Worked reading.** For the synthetic kiosk staffing decision, the analytic entity is one person, linked to their first request. The component timing unit is the menu interaction within that request; the system timing unit is the person's first request from menu open to optional queue acceptance. Moving from menu-only to menu-plus-queue exposes assisted triage and queue wait. The optional queue is upstream of final intake: assisted requests must be admitted before intake can process them. Front desk triage is outside the first accounting boundary but still receives six minutes of new work per window (`work-note`). It needs accessible intake and protected triage time (`desk-note`). The menu-only estimate fits the menu team's allocation, conditional on that external handoff. The broader estimate is not feasible at the recorded desk allocation. The menu team would exclude the queue for a menu-only target; the desk would include it for the staffing decision (`boundary-notes`). On the complete trace, the timing scope changes from 20 to 65 seconds. On the component-only trace, the system window cannot be reported. Organization summaries and repeat requests are excluded; assisted-window first requests are eligible but inaccessible. Until access is resolved, restrict descriptive inference to accessible, eligible observations with the relevant measurement. Reopen eligibility only if the decision changes to allocation across organizations.

## Goal coverage map

1. List the parent decision dimensions, then map each leaf to the parent and a dimension. Mark all mandatory edges AND and alternatives OR. For each precedence edge, name the predecessor and why the successor needs its answer; record an answer order separately from AND/OR membership.
2. Compare each question's unit, outcome and purpose for overlap. Distinguish a duplicate question from two intentionally alternative methods. Flag missing dimensions and redundant leaves before accepting the decomposition. A missing resource makes the dependent leaf provisional, not feasible or answered.
3. Keep observational description distinct from a proposed causal estimate. A justified answer order, documented resources and a well-formed map do not establish causal identification or authorize research.

**Worked reading.** Audit the timing records AND describe baseline timing AND plan one of two effect measurements (randomize wait display OR use a staged rollout with a comparison). The audit precedes description; description precedes either causal question because it establishes the baseline outcome and its measurement window. The staged rollout remains provisional while comparable staffed windows are unconfirmed. The extra baseline question is redundant, and accessibility is uncovered. Do not accept the decomposition yet.

## Synthetic revision 1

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
