# research-supervision-milestones references

Worked examples and method guides for the research-supervision-milestones skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="access-and-review-capacity-replan"></a>

## Capacity-aware supervision replan

This companion to the milestone skill is a local planning exercise, not a calendar update or a review decision. Its inputs are fictional and pinned as `supervision-replan-r1`. A commitment reserves time; it never marks a draft as accepted.

1. **Reopen affected work.** Compare the old and new access dates. If a committed near-term milestone cannot start by its deadline under the new assumption, record the reopened status and the superseded assumption. Keep later tentative milestones tentative until confirmed.
2. **Recalculate capacity.** Add available reviewer hours in the affected window after removing unavailable contributions. In priority order, reserve whole checks that fit. Label prerequisite failures blocked and eligible items outside capacity stretch (or deferred if previously reserved or the window carries unscheduled drafts forward). Retain their owner and the condition for another review. Carry the retrospective action and its next-cycle owner into the handoff. Do not borrow hours from a subsequent quarter or silently change its commitments.
3. **Separate progress from completion.** For the ordered analysis/checking exercise, allow partial effort only after dependencies are complete. Report the spent and outstanding hours at the deadline; an unfinished check is not a completed review.
4. **Compare overlapping schedules without editing them.** Report reviewer demand less capacity, separate from instrument overlaps and overdue open mitigations. Show a proposed move and recompute both windows. Identify the decision owner and viable dates; only a human decision can change the source schedule.

The tests exercise these rules against the fixture below. They do not connect to calendars, approve work, run external programs, or establish production scheduling coverage.

```json
{
  "revision": "supervision-replan-r1",
  "access": {
    "prior": { "id": "access-r1", "availableOn": "2030-01-10" },
    "current": { "id": "access-r2", "supersedes": "access-r1", "availableOn": "2030-02-10" },
    "milestones": [
      { "id": "pilot", "state": "committed", "due": "2030-01-24", "assumption": "access-r1" },
      { "id": "local-notes", "state": "committed", "due": "2030-01-25" },
      { "id": "synthesis", "state": "tentative", "due": "2030-04-12", "assumption": "access-r1" }
    ]
  },
  "cycle": {
    "reviewOn": "2030-02-14",
    "windows": [
      { "id": "2030-Q1", "reviewers": { "reviewer-a": 6, "shared-reviewer": 4 }, "checks": [
        { "id": "methods", "owner": "reviewer-a", "hours": 4 },
        { "id": "replication", "owner": "reviewer-b", "hours": 4, "optional": true }
      ] },
      { "id": "2030-Q2", "reviewers": { "shared-reviewer": 4 }, "checks": [
        { "id": "synthesis-check", "owner": "shared-reviewer", "hours": 4 }
      ] }
    ],
    "unavailable": { "window": "2030-Q1", "reviewer": "shared-reviewer" },
    "blocked": { "id": "access-check", "owner": "reviewer-c", "hours": 1, "blockedBy": "access clearance" },
    "retro": { "action": "Confirm reviewer availability before freezing checks", "owner": "cycle-lead", "nextWindow": "2030-Q2" }
  },
  "drafts": {
    "id": "draft-window", "overflow": "deferred", "reviewers": { "reviewer-c": 3 }, "checks": [
      { "id": "draft-a", "owner": "author-a", "hours": 2, "reviewState": "unreviewed" },
      { "id": "draft-b", "owner": "author-b", "hours": 2, "reviewState": "unreviewed" },
      { "id": "draft-c", "owner": "author-c", "hours": 2, "reviewState": "unreviewed" }
    ]
  },
  "deadline": {
    "date": "2030-01-18", "capacity": 4, "tasks": [
      { "id": "analysis", "hours": 3 },
      { "id": "checking", "hours": 2, "after": "analysis" }
    ]
  },
  "portfolio": {
    "asOf": "2030-01-09",
    "windows": [
      { "date": "2030-01-12", "capacity": 8 }, { "date": "2030-01-19", "capacity": 8 }
    ],
    "studies": [
      { "id": "study-a", "date": "2030-01-12", "instrument": "station-a", "start": 9, "end": 12, "reviewHours": 6 },
      { "id": "study-b", "date": "2030-01-12", "instrument": "station-a", "start": 11, "end": 14, "reviewHours": 6,
        "mitigation": { "id": "confirm-station", "due": "2030-01-08", "status": "open", "owner": "station-lead" } }
    ],
    "proposal": { "study": "study-b", "to": "2030-01-19", "decisionOwner": "portfolio-lead" }
  }
}
```

<a id="blocked-transfer-decision-brief"></a>

## Blocked transfer decision brief

Fictional supervision replay. The proposed export stays blocked: the proposed recipient is outside the scope of the recorded decision for export revision `export-r3`. The replay uses no data, changes no access, and sends nothing. Its scope comparison is not a legal conclusion or a new approval.

### Private decision request

**To the fictional project supervisor:** Please reply by **2030-05-17** with which option to plan for, or ask us to defer both. This is a planning deadline, not a transfer deadline. Milestone `M-07` remains tentative for **2030-05-24**. No reply means the hold stays in place and the milestone remains tentative. The supervisor's response does not substitute for a separate decision by the data steward.

1. **Rehearse with invented data.** Exercise the workflow on synthetic rows made without using the restricted records. This keeps the rehearsal on schedule, but cannot validate results on the actual study data.
2. **Plan an in-place review.** Ask the steward whether staff with existing access can perform the check inside the restricted environment and retain any results there. This could answer questions about the actual data, but depends on confirmation of the exact use and staff availability; the milestone may slip. No new access or outward sharing is part of this option.

Keep the lab draft and sponsor draft local and unsent. The sponsor draft carries the same milestone ID, date and tentative status, but omits the export revision, recipient and steward review details. Reopen steward review if the proposed input, transformation, output, recipients or use changes. Neither draft records a decision or authorizes any activity.

### Pinned replay inputs

Only the following JSON block is an input to the focused test. Extract its contents, normalize line endings to LF, and include one final LF in the SHA-256 pin. The decision and options are fictional records, not permission evidence. Run `node --test test/research-supervision-milestones/scripts/check-blocked-transfer-decision-brief.test.mjs` from the package root with a trusted local Node executable; the test and replay use no external dependencies or live records.

```json
{
  "milestone": {"id": "M-07", "date": "2030-05-24", "status": "tentative"},
  "proposal": {"revision": "export-r3", "recipient": "recipient-b", "use": "workflow-check"},
  "scope": {"revision": "export-r3", "recipients": ["recipient-a"], "use": "workflow-check", "owner": "data-steward"},
  "request": {"owner": "project-supervisor", "replyBy": "2030-05-17", "question": "Which option should we plan for, or should we defer both?"},
  "alternatives": [
    {"id": "synthetic-rehearsal", "benefit": "Keeps the workflow rehearsal on schedule.", "limitation": "Does not validate results on the actual study data.", "condition": "Use invented rows only, without consulting restricted records."},
    {"id": "in-place-review", "benefit": "Could answer questions about the actual study data without moving it.", "limitation": "Staff availability and steward review may delay the milestone.", "condition": "Ask the steward to confirm the exact use and existing staff access; keep any results inside the restricted environment."}
  ]
}
```

<a id="capacity-replan-evidence"></a>

## Capacity-aware replan evidence

These synthetic records show planning decisions only. A commitment reserves capacity in the toy plan; it does not approve, dispatch, or complete work.

Process packages in the supplied priority order. Commit a whole package only if it fits in the remaining capacity. Keep any package that does not fit, with its owner, reason, current blocker, and the event that calls for reconsideration. Reconsideration calls for rerunning the plan against confirmed capacity, not automatic dispatch.

### Original: three ordered packages, two slots

Review the toy question, then the toy rubric, then the toy appendix. Each takes one slot. After committing the first two, keep the appendix in the record rather than dropping it.

```original-input.json
{
  "capacity": 2,
  "window": "toy review window",
  "packages": [
    {"id": "question-review", "owner": "reviewer-a", "units": 1},
    {"id": "rubric-review", "owner": "reviewer-b", "units": 1},
    {"id": "appendix-review", "owner": "reviewer-c", "units": 1}
  ]
}
```

```original-output.json
{
  "committed": ["question-review", "rubric-review"],
  "used": 2,
  "remaining": 0,
  "deferred": [
    {
      "id": "appendix-review",
      "owner": "reviewer-c",
      "reason": "Does not fit after higher-priority commitments.",
      "blocker": "Needs 1 unit; 0 remain in the toy review window.",
      "reconsiderationTrigger": "Confirm at least 1 free unit in the next review window."
    }
  ]
}
```

### Consolidated: two four-hour checks, six reviewer hours

This is a separate comparison. Commit `methods-check` (4 hours). The 2 remaining hours cannot cover `results-check` (4 hours). Keep `results-check` deferred under `reviewer-b`; reconsider when the next review window has at least 4 confirmed free reviewer hours. Passing this comparison does not establish that the original three-package record was preserved.

From the repository root, run `node --test test/research-supervision-milestones/assets/capacity-replan-evidence.test.mjs`. The test checks the two original fixture bodies as exact UTF-8 bytes, then compares the computed original result and checks the consolidated case independently. It does not read upstream code or test production scheduling, milestone changes, or closure.

<a id="meeting-portfolio-and-submission-replay"></a>

## Supervision planning replay

This first-party synthetic example covers a private meeting brief, a two-study portfolio ledger, and a submission schedule. The records and decisions are invented; the replay does not send, approve, grant access, submit, or retire real work. Use the three checks independently when one set of inputs is missing.

- **Meeting:** Compare confirmed minutes with the next draft. Carry only unresolved actions from the confirmed snapshot, retaining their IDs and source locations. Keep new requests separate; flag absent owners and dates rather than inferring either. Use the missed check and prior decision to frame the next decision sought. Keep the new decision pending, minutes provisional, and access provisional. Bind draft feedback and the oversight agenda to the exact draft and protocol revisions.
- **Portfolio:** Compare assigned hours with reviewer capacity in the same week. Keep the recorded reallocation and both versions of the affected dissemination milestone; protect the unaffected study's date. Retire only if a recorded decision links sufficient closure evidence. If replication is unresolved, preserve its next milestone.
- **Submission:** Work backward from the fixed date using calendar days and finish-to-start dependencies with no lag. Preserve planned latest starts alongside current evidence. A completed draft cannot substitute for a mandatory review completed by the required finish date.

### Pinned replay input

```json
{
  "meeting": {
    "previous": {
      "id": "minutes-r1",
      "confirmed": true,
      "decision": {"id": "D-1", "state": "confirmed", "text": "Keep the original comparison in scope."},
      "actions": [
        {"id": "A-1", "kind": "analysis", "owner": "analyst", "due": "2030-05-06", "state": "open", "location": "minutes-r1#actions-1", "dependent": "draft-r2"},
        {"id": "A-2", "owner": "student", "due": "2030-05-03", "state": "closed", "location": "minutes-r1#actions-2"}
      ]
    },
    "current": {
      "id": "minutes-r2-draft",
      "date": "2030-05-08",
      "confirmed": false,
      "qualityCheck": {"id": "QC-1", "due": "2030-05-06", "state": "missed", "evidence": "qa-log-r1#review"},
      "decisionSought": {"id": "D-2", "question": "Should the comparison wait for the rerun?"},
      "actions": [
        {"id": "A-3", "owner": "student", "due": "2030-05-10", "state": "open", "location": "minutes-r2-draft#actions-1", "task": "Attach the rerun check for the supervisor."},
        {"id": "A-4", "owner": "student", "due": null, "state": "open", "location": "minutes-r2-draft#actions-2"},
        {"id": "A-5", "owner": null, "due": "2030-05-11", "state": "open", "location": "minutes-r2-draft#actions-3", "task": "Identify who can answer the access question."}
      ],
      "feedback": [
        {"type": "methodological", "location": "draft-r2#methods-2", "issue": "Missing sensitivity check", "supervisorDisposition": "rerun before revision", "action": "A-1"},
        {"type": "prose", "location": "draft-r2#intro-1", "issue": "Unclear scope sentence", "supervisorDisposition": "revise wording", "action": "A-4"}
      ],
      "access": {"question": "May the local training extract be used for the comparison?", "evidence": "protocol-r3#access", "action": "A-5"}
    }
  },
  "portfolio": {
    "weekOf": "2030-05-06",
    "capacity": {"reviewer-a": 4, "reviewer-b": 4},
    "projects": [
      {"id": "study-a", "review": {"id": "R-A", "reviewer": "reviewer-a", "hours": 4}, "dissemination": {"id": "M-A", "revision": 1, "date": "2030-05-15", "dependsOn": "R-A"}, "closure": {"decision": "D-retire-a", "evidence": "result-a-r2#closure", "acceptedResult": true, "closureChecklistComplete": true}},
      {"id": "study-b", "review": {"id": "R-B", "reviewer": "reviewer-a", "hours": 4}, "dissemination": {"id": "M-B", "revision": 1, "date": "2030-05-15", "dependsOn": "R-B"}, "replication": {"id": "M-replicate-b", "state": "unresolved", "date": "2030-05-13"}, "closure": {"decision": null, "evidence": null, "acceptedResult": false, "closureChecklistComplete": false}}
    ],
    "reallocation": {"decision": "D-move-b", "review": "R-B", "to": "reviewer-b", "delayDays": 2}
  },
  "submission": {
    "date": "2030-05-24",
    "milestones": [
      {"id": "draft", "days": 4, "dependsOn": null, "state": "complete", "finished": "2030-05-20", "evidence": "manuscript-r2"},
      {"id": "mandatory-review", "days": 3, "dependsOn": "draft", "state": "pending", "forecastFinish": "2030-05-25", "mandatory": true}
    ]
  }
}
```

The week of May 6 has eight review hours booked against four for reviewer A. Moving `R-B` to reviewer B shifts `M-B` from May 15 to May 17 without replacing revision 1. The submission clock puts the draft's latest start on May 17 and mandatory review's on May 21. The May 25 review forecast misses the fixed May 24 deadline, so submission remains blocked.

Run the package-root test with `node --test test/research-supervision-milestones/scripts/check-meeting-portfolio-and-submission-replay.test.mjs`. A passing replay establishes behavior for the synthetic scenario only.

<a id="milestone-review-rehearsal"></a>

## Milestone review rehearsal

This first-party synthetic example rehearses a milestone update after a late data delivery and a failed pilot. It produces unsent drafts and a meeting outline, not a release, dispatch, approval, access grant or claim about real research. The `approved` snapshot is a historical input to the rehearsal, not approval of the revised schedule or the proposed actions.

1. Match milestones by ID to the approved snapshot before drafting. Report date moves separately from commitment labels. Compare dates and labels across audience drafts by ID; hold both drafts if either view disagrees. Share the pilot's failure reference, due action and unresolved question in both, but keep diagnostic details out of the sponsor version.
2. Trace dated handoffs from external delivery through the freeze to each dependent workstream. The toy schedule uses UTC calendar days and a fixed baseline lag on every edge. Spend slack before counting deadline conflict. Retain each baseline deadline and name the affected owner and the person who must decide how to replan.
3. Keep options for the recruitment decision private and proposed until the decision owner responds. For the recorded instrument change, put collectors before analysts; each tier cites the recorded decision, the role-specific action and the question owner. Mark where access must be confirmed without granting it.
4. Put the valid null and the failed run on separate slides. Only the valid run supports interpretation; the failure has no interpretable result. End with the owner's pending decision, not an approval.

The local replay accepts only the pinned JSON below. Its result is illustrative; it does not validate actual program requirements, recipient access or research outcomes.

```json
{
  "snapshot": {"id":"approved-review-r1","approvedOn":"2031-03-01","milestones":[{"id":"freeze","date":"2031-03-10","commitment":"firm"},{"id":"pilot","date":"2031-03-15","commitment":"firm"}]},
  "tasks": [
    {"id":"delivery","source":"external","owner":"toy-provider","deadline":"2031-03-09","forecast":"2031-03-12"},
    {"id":"freeze","owner":"toy-data-lead","deadline":"2031-03-10","needs":"delivery","lagDays":1,"slackDays":0},
    {"id":"analysis","owner":"toy-analyst","deadline":"2031-03-14","needs":"freeze","lagDays":3,"slackDays":1},
    {"id":"validation","owner":"toy-validator","deadline":"2031-03-17","needs":"freeze","lagDays":6,"slackDays":1},
    {"id":"glossary","owner":"toy-editor","deadline":"2031-03-16"}
  ],
  "scheduleDecision": {"owner":"toy-supervisor","state":"pending","question":"Which dependent deadline should be replanned first?"},
  "pilot": {"date":"2031-03-15","commitment":"tentative","failedRun":"pilot-run-r2","action":{"text":"Check the pilot setup before scheduling a rerun.","owner":"toy-methods-lead","due":"2031-03-14"},"uncertainty":"It is not yet clear whether the same fault would recur."},
  "draftImport": {"id":"pilot","commitment":"firm"},
  "recruitment": {"blocker":"Recruitment start delayed by three calendar days.","owner":"toy-supervisor","replyBy":"2031-03-14","options":[{"id":"extend-window","benefit":"Retains the planned sample target.","cost":"Pushes the first review back three days."},{"id":"stage-enrolment","benefit":"Keeps the first review date for an initial cohort.","cost":"Defers the full-cohort review."}]},
  "instrumentChange": {"decision":"instrument-decision-r1","recordedOn":"2031-03-11","questionOwner":"toy-methods-lead","tiers":[{"recipient":"collectors","action":"Use the revised checklist at the next session.","confirmAccess":true},{"recipient":"analysts","action":"Apply the revised field mapping after collector handoff.","confirmAccess":false}]},
  "runs": [
    {"evidence":"comparison-run-r1","checksPassed":true,"observation":"no-difference"},
    {"evidence":"pilot-run-r2","checksPassed":false,"observation":null,"restrictedDiagnostic":"Toy diagnostic D-17: calibration token missing."}
  ],
  "meetingDecision": {"owner":"toy-supervisor","state":"pending","question":"Should the lab repeat the pilot after checking the setup?"}
}
```

<a id="rebaselined-outcome-commitments"></a>

## Rebaselined outcome commitments

Record delivery and outcomes separately. A delivery receipt answers whether the agreed artifact was handed over. An outcome record answers whether the intended change was measured and met its target. Neither record substitutes for the other.

1. Fix the outcome definition, eligible cohort, measurement window, denominator, direction of improvement, and any quality guardrail before scoring.
2. If a tool change warrants a revised target, add a dated decision with its reason and authority, and link it to the original target. Do not overwrite the original or revise it after seeing the result. If the metric, cohort, or window changes incompatibly, do not compare one observation to both targets; record the comparability gap.
3. Report the exact observed value once and compare it to each target. Keep the raw comparisons visible even when a breached guardrail prevents an overall pass. If an observation or a required guardrail is missing, keep the corresponding check unevaluated; do not infer success from delivery.

### Worked example (synthetic)

The milestone is a handoff of a fictional local screening template. Uptake means the number of eligible reviewers who used it at least once in July 2030, among the same 20 reviewers for both targets. A fictional tool replacement removes a convenience feature but does not change how uptake is counted. The fictional supervisor lowers the minimum from **16/20 (80%)** to **12/20 (60%)** before the observation window. At window close, **14/20 (70%)** is **2 reviewers below** the original target and **2 above** the revised target.

Delivery is recorded as complete. Throughput improves from 100 to 120 records per session, but the quality check finds **3 false exclusions among 100 adjudicated eligible records**, above the ceiling of **2/100**. The revised uptake comparison passes; the overall outcome against the revised target does not. Neither result changes the delivery receipt.

The block below is the complete bounded example used by the offline test. IDs, evidence, dates and approval are invented; none attest to a real decision, deployment or result. From the package root, run `node --test test/research-supervision-milestones/scripts/check-rebaselined-outcome-commitments.test.mjs` to replay it.

```json
{
  "synthetic": true,
  "milestone": "screening-template-handoff",
  "delivery": { "status": "complete", "receipt": "synthetic-handoff-r1" },
  "uptake": {
    "definition": "Eligible reviewers using the template at least once",
    "cohort": "synthetic-reviewer-cohort-r1",
    "window": { "start": "2030-07-01", "end": "2030-07-31" },
    "denominator": 20,
    "original": { "id": "uptake-r1", "minimum": 16, "decidedOn": "2030-06-01" },
    "revised": {
      "id": "uptake-r2",
      "supersedes": "uptake-r1",
      "minimum": 12,
      "decidedOn": "2030-06-20",
      "authority": "fictional supervisor",
      "reason": "The replacement template tool removes a shortcut for logging use."
    },
    "observation": { "count": 14, "evidence": "synthetic-uptake-tally-r1" }
  },
  "throughput": { "before": 100, "after": 120, "evidence": "synthetic-throughput-tally-r1" },
  "falseExclusions": {
    "maximum": 2,
    "denominator": 100,
    "observation": { "count": 3, "evidence": "synthetic-quality-tally-r1" }
  }
}
```

<a id="supervision-planning-from-evidence"></a>

## Supervision planning from evidence

Use this companion when a supervision decision depends on how work was measured, which prerequisites passed, or what changed since the last review. Keep the dated source records, their revisions, and the proposed plan separate. Examples are fictional. A plan, follow-up, or draft grants no permission and changes no calendar or access. Use the [planning helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-supervision-milestones/scripts/check-capacity-estimates-and-cutoff-flow.mjs) for estimates, capacity and flow, and the [follow-up helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-supervision-milestones/scripts/check-readiness-review-and-meeting-followthrough.mjs) for the supervision records below. Both work on supplied records only. Follow-up dates are UTC `YYYY-MM-DD`; evidence values are revision-and-location references such as `toy-worksheet-r2#frame`, not paths to open. `verified: true` and `confirmed: true` record the caller’s evidence: the helper does not verify attempts, grade work, confirm minutes, or send messages. From a full checkout, run the fictional follow-up examples with `node --test test/research-supervision-milestones/scripts/check-readiness-review-and-meeting-followthrough.test.mjs`.

### Estimate active work, not approval time

For each completed comparable batch, keep its revision, accepted unit count, and measured active elapsed minutes. Specify the work type, unit, quality bar, and timing boundaries before pooling batches; exclude paused time, approvals and unrelated work from active minutes. Rates from incomparable batches do not calibrate the same estimate. Use the lowest and highest observed minutes per unit times the remaining unit count, rounded outward to whole minutes. This is an observed-rate range, not a confidence interval or due date. With fewer than two comparable batches, leave the range unknown. Novel work gets its own unknown estimate. Record the pending approval, decision owner, and any measured wait separately; do not count a still-running wait as its final duration or add an unknown wait to the work range.

For example, 6 catalog entries in 24 active minutes and 10 in 60 support 32–48 active minutes for another 8 comparable entries. A pending approval has no known final wait, and redesigning the catalog is unestimated. Freeze that forecast before doing the batch. Later, compare the recorded actual to the frozen range only if the scope, unit count and timing basis match. An actual of 43 active minutes for those 8 entries is within range even if approval took another day. Preserve mismatches as not comparable, not estimate misses.

Optional helper: `estimateBatchWork({basis, batches, remainingUnits, approval, actual})`. Use a versioned basis ID, batch rows `{id, evidence, basis, units, activeMinutes}`, a separate `{id, owner, status: 'pending'|'resolved', waitMinutes?}` approval, and optionally `{evidence, basis, units, activeMinutes}` for a completed observation. Pass the original forecast inputs again when comparing actuals; archive the initial record rather than reselecting batches after the fact. For pending approvals, any numeric wait is elapsed so far, not a forecast.

### Gate methods readiness on transfer and independent execution

Build a readiness record by learner role and module: paper revision and section locator, prerequisite, dependent module, assessment date, dated sessions still available, rubric, attempts (date, task, assistance mode, observed result, misconception, evidence), and proposed next check. Begin with a supplied paper and a worked interpretation. Schedule a later closed-note retrieval prompt and log mistaken inferences against the source. Repair the misconception with a contrasting example, then use a different paper or unseen excerpt for a scored application check. Distinguish recall, coached practice and fresh transfer; do not mark the dependent module ready until a reviewer records a pass on the required transfer rubric. A proposal for a new check is not a pass.

For example, a learner can name volunteer sampling but incorrectly treats volunteer respondents as representative of a whole town. With three sessions before a methods assessment, move the next optional overview slot to repairing that inference, keeping the other two slots for a delayed retrieval check and a fresh paper exercise. Record the failing response and why the reassignment outranks optional review. If recall passes on April 8 but the learner makes the same inference from an unseen paper on April 10, retain the hold on population inference and propose a further fresh check for April 12. The rubric requires naming the sampled and target groups separately and stating what the recruitment permits the author to infer.

Track independence separately from subject readiness. Set the permitted aids and pass criteria before a try. If the learner can reconstruct a toy catalog tally with hints but misses items in the unaided replay, keep guided mode and record the discrepancy. Propose a dated retest on an unseen catalog excerpt: use only the written rubric, with no tutor prompts, prior answer, or worked example; match the reference tally and explain each inclusion rule. Reduce assistance only after the reviewer records the independent pass; retain the earlier guided result.

Follow-up helper inputs:

- `planMethodsReadiness({ asOf, paper, topic, dependentModule, retrieval, review, transfer, attempts, recheck })`: Supply the paper `{id, evidence}`, retrieval `{date, task}`, review `{date, mistakenInference, evidence}`, and transfer `{date, condition}`. Order retrieval, review, and transfer so transfer follows review. List attempts chronologically with `{date, kind, paperId, outcome, evidence}`; transfer adds `{exerciseId, topic, condition, verified}`. The latest eligible transfer must use both an unused paper and an unused exercise, match the topic and exact condition, fall between the scheduled transfer date and cutoff, and record a verified pass. Recall is tracked separately. If transfer is due and the gate is still held, supply a future `{date, paperId, exerciseId}` using unused material; the proposal cites the evidence for the hold.
- `reassignStudySession({ asOf, assessmentDate, sessions, weakDesign })`: Supply `{topic, date, evidence, outcome: 'below-target', checkDate, checkTask}` for the weak design. The helper changes the earliest flexible planned session on another topic strictly after cutoff and before assessment. Set the check from the replacement session through the day before assessment. The receipt retains the old and new topics, evidence, and proposed check.
- `reviewIndependence({ asOf, task, attempts, retestDate })`: Set the exact task `{id, criterion}` and give each dated attempt its `taskId`, `criterion`, `prompts`, `outcome`, `evidence` and, for a verified pass, `verified: true`. The latest matching zero-prompt attempt determines independence; a prompted pass does not. If still guided, the future retest specifies the same task and criterion, zero prompts, and a verified pass.

### Replan finite work across shared prerequisites

Reuse [whole-package capacity rules](#capacity-replan-evidence). For a rolling window, add a dependency list, common gate IDs with dated evidence, and one order chosen by the planning owner. Put task predecessors before successors; among eligible work prefer required foundations, then timely small checks, then discretionary larger work unless the owner records a different ordering. Use one confirmed capacity total for the window. Reserve full estimates only; an unknown estimate or a nonpassing gate is not free work. If a predecessor merely has a reservation, any funded successor is conditional, not ready to start. Keep blocked and deferred rows, including owners and reasons. Reconsider after a linked gate update, estimate revision, or confirmed capacity change. Recompute each affected plan from its revised inputs; compare the same task IDs across versions and keep the original plan.

- With a seven-hour cap, a four-hour catalog cleanup fits but a linked four-hour write-up does not. On a sourced revision to three hours for cleanup, both fit in sequence, but the write-up is conditional until cleanup evidence exists.
- Three streams share ten hours. Two three-hour work items require the same review gate, and one unrelated item takes four hours. If the gate fails, both gated rows block and their six reservations disappear. If an eligible five-hour alternate is in the queue, reserve it and leave the last hour unused. Do not increase the budget or raid a later window.
- If two seven-hour dry runs compete for eleven hours, fund the first whole run and keep the other deferred. A subsequent confirmed window with room for both moves the second row to ready; retain the earlier deferral and reference the revised allocation. Neither reservation is completion.

Optional helper: `planCapacity({capacityMinutes, tasks, gates})` uses nonnegative integer minutes for capacity, positive integer estimates (or `null`), task rows `{id, owner, estimateMinutes, after?, requires?, completionEvidence?}`, and shared gate rows `{id, state: 'pass'|'fail'|'unknown', evidence}`. Omitted gates are unknown. Use `completionEvidence` only for a previously completed predecessor outside the current capacity budget; new reservations do not generate completion evidence. `replanCapacity(previous, revisedInput, change)` takes the first plan result, a full revised input, and a reference to the dated change; it returns before/after plans and state transitions. The order is supplied, not optimized.

### Review on schedule and after corrections

Keep one queue keyed by review ID, with regular date, owner, the exact source revision and locator relied on for readiness, and any review dependencies. On a dated correction, record the old locator, corrected revision, invalidated part, and reason. Match the invalidated evidence and follow explicit dependencies only where they rely on it. Mark those reviews reopened and add an out-of-cycle trigger with the correction reference and next evidence needed; keep their original schedule as history rather than overwriting it. Leave unrelated reviews unchanged. If the impact cannot be pinned, ask the source owner to resolve it before claiming an affected or unaffected status.

For example, two May reviews cite different tables. Revision `catalog-r2#counts` invalidates the totals in `catalog-r1#counts`; reopen the review that uses those totals and request recalculation before readjudicating readiness. The other review uses `catalog-r1#definitions`, outside the correction, and keeps its original date. No invitation or calendar edit follows from the queue entry.

`reopenCorrectedReviews({ reviews, correction })` takes each review’s `id`, `scheduledDate`, and `dependencies`. It matches the correction’s `{source, revision, locator}` exactly against those dependencies (`revision` is the invalidated revision), records the correction’s `date` and `evidence` on matching out-of-cycle entries, and does not pick a replacement review date.

### Review progress at a fixed cutoff

Pin the review window, cutoff and source revisions. Use UTC calendar days, with both endpoints included for counting completions. Count work completed within the window once. Compute each cycle from its first active date to its completion date, including wait inside that span; retain completed rows with unknown starts but do not include them in the cycle average. Do not add any open task to completed duration. For open blockers, report age from the beginning of the current uninterrupted episode of that blocker, not the most recent reminder. A superseded row remains historical but does not belong to current work.

Optional helper: `reviewFlow({from, asOf, histories})`, using ISO UTC dates (`YYYY-MM-DD`) and rows `{id, events: [{date, state, evidence, blocker?}]}`. List events in date order (list order breaks same-day ties). States are `ready`, `active`, `blocked`, `done`, and `superseded`; a blocked event requires a stable blocker ID. The bounded model tracks one completion per ID and allows a completed record to be superseded, not reopened; use a new ID for a new cycle. Future-dated events do not enter the snapshot. For example, a June 2 start and June 5 completion contribute one result and three cycle days at a June 8 cutoff; an item still blocked since June 4 contributes four days of blocker age and no completed duration.

Compare two pinned snapshots to draft a private digest. Join by stable ID; report new verified results only from a newly visible pass with a readable artifact and recorded review, not a new status label. Include its evidence reference, the aged blocker with earliest uninterrupted date, and a pending decision with the owner, precise question and reply date if known. If an item is superseded, note its replacement or removal in the change history only. Example: Snapshot B adds a recorded check of `catalog-r4#totals`, retains a fixture-access blocker from June 4, and needs the review lead to choose a local substitute by June 10. A superseded checklist is not active work.

Across weeks, make a row for each reviewed commitment and each expected week. Mark weekly coverage as readable, missing or unreadable. In readable weeks record the observed state and any stable blocker ID; elsewhere record unknown. Keep individual checkpoints with unreadable evidence pending. For example, across a tally, index and glossary commitment, two readable weekly snapshots identify the same access blocker for the index and the intervening snapshot is missing. Report two observations of that blocker and one week of unknown coverage, not a clean week or proof of an uninterrupted block. If the glossary checkpoint is unreadable in the final snapshot, keep it pending even if other rows in that snapshot are readable.

- `reviewPortfolioProgress({ previous, current, asOf, histories })`: Supply two distinct, chronologically ordered snapshots `{id, asOf, results}` no later than cutoff. For each verified result give its revision date and evidence locator; a new result needs a date after the previous snapshot and new evidence for that ID. The flow window begins the day after the previous snapshot and runs through cutoff. Supply `decisions` in the current snapshot, with pending entries’ date, named owner, question and evidence. A pending decision tied to a task appears only while that task is current at cutoff.
- `reviewWeeklyCommitments({ commitments, weeks })`: Supply commitment IDs and dated expected weeks in order, no less than seven days apart. Use `checkpoints: null` to mark an entire week missing. A supplied unreadable checkpoint keeps its evidence locator and remains pending. The receipt groups recurrence by blocker ID across distinct readable weeks and retains the contributing commitment IDs and locators; it is not a measure of continuity.

### Preserve changed meeting agreements

Use the [existing meeting replay](#meeting-portfolio-and-submission-replay) for action traceability, owner/date flags, and provisional minutes and access. When a review agreement changes, link the new statement to the superseded agreement by ID and note locator. Capture what changed, effective date or unknown, and who confirmed it. An agreement only mentioned in draft minutes remains proposed beside the last confirmed agreement. Treat action closure separately: a discussion or changed review cadence does not resolve an action. Put each unresolved prior action on the next agenda with its original note reference and any new evidence; omit closed items. For example, if the second summary proposes moving a catalog review from weekly to fortnightly, log the proposed change separately and carry the outstanding catalog check forward until there is closure evidence.

`reviewMeetingFollowThrough({ previous, current })` adds dated `reviewAgreement` records (`terms`, `evidence`) to the meeting replay. To take a prior action off the agenda, supply a matching current action marked `closed` with `completionEvidence` in confirmed minutes. The packet still flags requests without owners and treats access provisionally on its own evidence, even when minutes are confirmed.

<a id="supervision-schedule-and-portfolio-review"></a>

## Supervision planning checks

Use these records alongside the milestone calendar; none substitutes for requirement evidence or a recorded decision. Work locally on invented records. Keep record IDs, evidence revisions, and the review date with each result. All examples below are fictional. The [planning helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-supervision-milestones/scripts/check-schedule-and-portfolio-snapshot.mjs) checks a schedule or a single portfolio snapshot. The [follow-up helper](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-supervision-milestones/scripts/check-commitments-contingencies-and-handoffs.mjs) checks the supplied records described alongside the manual procedures below. Both return in-memory packets, not approvals or writes. Use `YYYY-MM-DD`; evidence references name supplied revisions or observations, not paths to open or authenticate. Nothing changes a calendar, grants permission, or sends a message. From a full checkout, run the fictional follow-up examples with `node --test test/research-supervision-milestones/scripts/check-commitments-contingencies-and-handoffs.test.mjs`.

### Check the link from work to outcome

Use [the existing outcome rules](#rebaselined-outcome-commitments) for separate delivery and outcome judgments. Before committing a near-term item, link its output and owner to a named objective and mission. State: “By [review date], for [scope], we expect [measure and direction] to move from [baseline] to [target] because [mechanism]; check against [evidence] and [quality bound, if required].” Keep later ideas tentative until they have enough evidence for this check. An output repeated as its own rationale is not a hypothesis. Without a review-time observation plan and objective link, return `unready`, naming the missing parts; completion does not repair that gap.

Compare targets only when they claim the same decision scope, metric definition, population, unit and window. For a shared plan, express requirements as intervals, including singleton intervals for exact targets. Flag a conflict when the intersection is empty; keep both owners and escalate to the objective owner rather than choosing one. Flag a workstream as an orphan if its objective link is missing or does not resolve. Unclear comparability calls for clarification, not a conflict verdict.

- For objective `O-reproduce` (mission: make toy analyses repeatable), two workstreams require exactly 24 and exactly 32 items for the **same** validation run. Report the incompatible targets and owners. A completed index without an objective link stays an orphan, not evidence of impact.
- “Make an overview” as action and justification is `unready`. A reviewable replacement predicts that the median time to locate a toy result falls from 8 to at most 5 minutes by the review, measured on the same predeclared set of lookup tasks.
- Throughput example: predeclare 100 items/session as baseline, at least 115 as target, and at most 2 erroneous removals per 100 eligible items as the balancing check. At review, 121 items/session meets the primary target; 3 removals per 100 breaches the ceiling. Report `delivery: complete`, `primary: met`, `guardrail: breached`, `outcome: unmet`. If no required quality observation exists and the primary target is met, the overall outcome is unevaluated.

`reviewCommitments({ asOf, objectives, workstreams })`: Give each objective an ID, mission and intended outcome, and each workstream its owner, objective link, task, independent rationale, hypothesis and delivery state (complete with receipt, or pending with `null` receipt). A measure records metric, unit, baseline, comparator, threshold, declaration date and a later dated observation or `null`. A testable hypothesis supplies its predicted change, matching metric, observation method and review date. Read delivery, readiness and outcome separately: a `<=` guardrail on a separate metric can veto primary improvement; an unresolved objective link earns no impact credit. The helper groups exact target proposals by objective, scope, metric and unit; verify that the scope also fixes the population and window before treating a conflict as substantive.

### Review uncertain dependencies before they become blockers

A contingency row records `branch ID`, causal dependency and affected milestones, evidence state and dated evidence (or explicitly missing evidence), consequence, observable trigger and check date, owner, action and response deadline, escalation owner, and closure evidence with a due date. Use one row per shared failure event, not one independent risk for each downstream milestone. Mark **suspected risk** for a forecast or concern, **confirmed blocker** only for documented gating failure, and **unresolved dependency** when the necessary confirmation is absent. Missing evidence is not a negative finding. Do not assign odds without a basis. Closing requires the named evidence, not just reaching a date. Retain assumption and state revisions.

Example review as of 2032-05-01; dates and evidence references are invented:

| Branch and evidence state | Trigger and consequence | Owned response and closure |
| --- | --- | --- |
| One shared supplier delay, suspected (`delivery-plan-r1`); calibration and demo depend on the same kit | On May 6, forecast arrival is at least two days after the May 8 promise; both milestones at risk | Logistics lead prepares a local dummy-kit rehearsal within one day and escalates to milestone lead; check actual receipt against the promise and record a dated disposition by May 13 |
| Slow enrollment, suspected (`enrollment-plan-r1`, no tally yet) | On May 7, observed confirmed signups below 12 threaten the first session | Coordinator proposes a smaller rehearsal that day and alerts supervision lead; review an updated tally and accepted plan on May 10 |
| Access, unresolved (`access-log-r1`, no confirmation) | On May 8, no matching access confirmation or recorded change of scope prevents validation | Access lead asks steward for a decision that day; close only with confirmation of required scope or a recorded alternative by May 11 |
| Consent review, confirmed blocker (`gate-review-r2`, May 1) | Required clearance explicitly withheld; hold enrollment activity now | Methods lead escalates to oversight owner on May 1; review on May 9 and maintain hold unless documented clearance covers the exact activity |

A local rehearsal on invented material is useful under both slow enrollment and loss of access; it does not remove either gate. For capacity, keep scenario bounds separate from data. If plausible demand spans 25–70 and capacity is 45, realized demand remains unknown. Set a separately declared review threshold, e.g. the first dated tally of at least 38 confirmed signups. The coordinator reviews available slots then; neither the upper bound nor the threshold is a measured count, and review does not authorize expansion.

`reviewContingencies({ asOf, dependencies, milestones, branches, actions, observations, enrollment })`: Link milestones to dependency IDs; use one branch per represented dependency and a separate branch with `dependencyId: null` for an unlinked concern. Give each branch an evidence state and reference, owner, trigger, consequence, action ID, response window in days, closure check and review date. Use at most one dated observation per metric at cutoff. Read trigger and any response due date separately from the evidence state: a met trigger does not confirm a suspected cause. Shared action IDs identify branches with the same fallback. Only a confirmed dated signup tally is compared to the enrollment review threshold; scenario bounds are not realized demand.

### Gate readiness and handoffs on evidence

**Methods transfer.** Keep a learner record with skill, prerequisite link, dated recall and fresh application evidence and rubric, misconception, mastery status, reviewer, and proposed recheck date. Award mastery only after a passing fresh exercise under that rubric; a memorized worked example is not transfer evidence. A toy learner recalls why classes must be kept apart but groups the same classroom across train and evaluation in a fresh exercise (`exercise-r2`, May 3). Record the mistaken grouping unit, keep the dependent evaluation module blocked, and propose May 10 for a different grouped-split exercise reviewed by the methods lead. The proposal is not a booked or passed review.

`reviewMethods({ asOf, learner, module, recall, transfer, knownExercises, recheckOn })`: Supply learner and dependent module IDs, dated recall and transfer attempts with exercise IDs, result and evidence, and previously seen exercise IDs. Give a misconception for failed transfer. This helper requires both passing recall and passing a different, unseen transfer exercise on or after recall; unlike the [paper-specific readiness check](#gate-methods-readiness-on-transfer-and-independent-execution), it treats supplied pass results as evidence and does not take a separate verification flag. If mastery is not demonstrated, the module stays blocked and `recheckOn` supplies a future proposal.

**Decision handoff.** Keep the choice ID/revision, authority and decision date, task owners, dependencies and evidence for each release condition, and a predeclared reassessment metric and threshold. Preserve the choice history. Missing prerequisites hold downstream work; missing measurements keep reassessment pending, not passed. For toy decision `source-choice-r1`, the steward owns access confirmation; the validator owns coverage checking and cannot start until appropriate access is evidenced. The analysis lead waits for accepted validation. If the scoped coverage check yields 17/20 against a predeclared minimum of 18/20, record that evidence, reopen the choice with its original decision owner, and keep analysis held. No automatic substitute is selected.

`reviewSourceHandoff({ asOf, decision, access, validation })`: Supply the dated source decision and evidence, separate access and validation owners, an access receipt or `null`, and the held minimum coverage threshold (`>=`, on a 0–1 scale) and observation or `null`. Without an access receipt, validation is blocked. Use a qualifying observation on or after access, for the same metric. A miss marks the prior decision for reopening; it does not replace it.

#### Supervisor fit

Compare topical fit from supplied, dated examples of work, stated availability from supplied dated official-program evidence, and actual capacity as separate columns. Carry evidence IDs and effective dates; missing, expired or conflicting availability evidence is unresolved, not an inferred open slot. Local example: fictional mentor A aligns closely with toy catalog methods (`toy-work-a-r1`, March 2032); the supplied mock program notice `notice-a-r2` (April 2032) says inquiries welcome for autumn. Mentor B has adjacent topic fit (`toy-work-b-r1`, February 2032) and the mock program notice `notice-b-r1` (April 2032) says not accepting autumn inquiries. Actual capacity is unknown for both; welcoming inquiries is not a place offer. Optional **unsent local draft**: “I am exploring catalog methods for a toy research plan. Is this topic within your autumn supervision scope?” No contact collection or sending.

`compareSupervisorFit({ asOf, topics, candidates, draftFor })`: Supply requested topic labels, dated publication references with topic labels, a dated `official-program` statement or `null`, and separately reported capacity with dated evidence or `null`. The optional draft candidate must have a topic match and an official statement accepting inquiries. The returned draft is unsent text, without contact lookup or a recipient address.

### Review the whole portfolio without changing source records

Freeze the inventory and review date before inspection. Mark an item reviewed only when its checkpoint is readable. For every unreadable or absent checkpoint, list the item as not reviewed with an owner and pending retry date; do not drop it from the inventory or claim full coverage. For trends, compare the same commitment and blocker IDs across dated reviews. A blocker seen in weeks 1 and 3 remains recurring evidence; an unreadable checkpoint in week 2 leaves continuity unknown, not a clear week. For three commitments with two readable checkpoints, report 2 reviewed of 3 inventoried and one pending retry.

`reviewPortfolio({ asOf, initiatives })` handles a single snapshot review across initiatives. `asOf` and all other dates are ISO calendar days. Each initiative supplies `{id, revision, wipLimit, escalationOwner, items}`; each item supplies `{id, owner, due, checkpoint, followUp?, state?, blocker?, booking?}`. `due` is a date or null. `checkpoint` is a readable revision reference or null. An unreadable row must carry `followUp: {owner, date}` and makes no observed state claim; any booking is independently supplied. A readable row has state `complete`, `queued`, `in-progress`, or `blocked`. Blocked rows require `blocker: {id, owner, since}`; the last is the date the blocker began, or null if unknown. An exclusive reviewer booking uses `{reviewer, start, end}` with a half-open day interval. Escalate an overlap to the configured initiative escalation owners. No proposed schedule is applied.

Report complete over **all** supplied items per initiative, including blocked, undated and not reviewed; use null ratio for empty inventory. This is evidenced completion, not an estimate for unreadable items. Report observed WIP (`in-progress` plus `blocked` for this queue policy), its limit and any unknown rows that leave the count incomplete. Only a count strictly above the limit proves a breach. List blockers from oldest known start first with age and risk owner, then those of unknown age. A clean checkpoint on one project does not excuse skipping another queue. For example, one completed, one active and one undated blocked row yield 1/3 complete and 2 observed WIP; at limit 1 this is a breach. Keep the blocker visible even if the second initiative has no blockers. If the two initiatives book the same exclusive reviewer on `[2032-05-03, 2032-05-06)` and `[2032-05-05, 2032-05-07)`, report their overlap `[2032-05-05, 2032-05-06)` with affected IDs and escalation owners; touching endpoints alone are not conflicts.

`reviewPortfolioWeeks({ inventory, weeks })`: Supply a fixed list of initiative IDs and their item IDs, then ascending dated snapshots in the `reviewPortfolio` format. Keep unreadable checkpoints in the inventory as `checkpoint: null` with an owned, dated `followUp`. The latest snapshot supplies pending follow-ups; the trend lists repeated observations of the same initiative, item and blocker ID. Unknown coverage is reported separately and neither confirms nor clears a blocker.

### Validate and read the canonical schedule

`inspectSchedule(rows)` takes `{id, owner, start, end, state, needs}` rows; `start` and `end` are ISO days denoting planned half-open intervals, `state` is `complete`, `queued`, `in-progress` or `blocked`, and `needs` contains prerequisite IDs. Take a revision-pinned snapshot of this table. Normalize dependency edges as finish-to-start, no lag, for this check. The result `rows` retains the owners, intervals and reported states for a readable diagnostic table; `findings` reports missing prerequisites, dependency cycles, and any start before the prerequisite finish. Evaluate date edges even if a cycle exists. An inconsistent schedule has `status: held` and no `readyRows`. With no findings, `readyRows` is the structurally consistent schedule, **not** a statement that its activities are authorized or their evidence gates have passed.

Example: `outline` on May 1–4 needs `review` on May 6–8; `review` needs `draft` on May 4–6; `draft` needs `outline`. Report both the cyclic group and the inverted `review → outline` edge and withhold a ready view. In a separate two-row table, show completed `extract` on May 2–6 next to in-progress `check` on May 5–8, dependent on `extract`. Preserve both reported states, both intervals and the May 5–6 overlap as a finding, not an accepted handoff. For forecast slips and slack already represented by a dated handoff chain, use the [existing rehearsal](#milestone-review-rehearsal); do not treat planned interval consistency as a slip forecast.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Capacity-aware supervision replan](#access-and-review-capacity-replan)
- [Milestone review rehearsal](#milestone-review-rehearsal)
- [Supervision planning replay](#meeting-portfolio-and-submission-replay)
- [Supervision planning from evidence and follow-up](#supervision-planning-from-evidence)
- [Supervision planning checks and review](#supervision-schedule-and-portfolio-review)
