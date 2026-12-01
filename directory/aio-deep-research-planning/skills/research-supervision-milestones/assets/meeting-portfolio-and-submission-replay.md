# Supervision planning replay

This first-party synthetic example covers a private meeting brief, a two-study portfolio ledger, and a submission schedule. The records and decisions are invented; the replay does not send, approve, grant access, submit, or retire real work. Use the three checks independently when one set of inputs is missing.

- **Meeting:** Compare confirmed minutes with the next draft. Carry only unresolved actions from the confirmed snapshot, retaining their IDs and source locations. Keep new requests separate; flag absent owners and dates rather than inferring either. Use the missed check and prior decision to frame the next decision sought. Keep the new decision pending, minutes provisional, and access provisional. Bind draft feedback and the oversight agenda to the exact draft and protocol revisions.
- **Portfolio:** Compare assigned hours with reviewer capacity in the same week. Keep the recorded reallocation and both versions of the affected dissemination milestone; protect the unaffected study's date. Retire only if a recorded decision links sufficient closure evidence. If replication is unresolved, preserve its next milestone.
- **Submission:** Work backward from the fixed date using calendar days and finish-to-start dependencies with no lag. Preserve planned latest starts alongside current evidence. A completed draft cannot substitute for a mandatory review completed by the required finish date.

## Pinned replay input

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
