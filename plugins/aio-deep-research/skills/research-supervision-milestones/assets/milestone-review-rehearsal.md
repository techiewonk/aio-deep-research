# Milestone review rehearsal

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
