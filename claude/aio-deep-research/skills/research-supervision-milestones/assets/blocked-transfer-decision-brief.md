# Blocked transfer decision brief

Fictional supervision replay. The proposed export stays blocked: the proposed recipient is outside the scope of the recorded decision for export revision `export-r3`. The replay uses no data, changes no access, and sends nothing. Its scope comparison is not a legal conclusion or a new approval.

## Private decision request

**To the fictional project supervisor:** Please reply by **2030-05-17** with which option to plan for, or ask us to defer both. This is a planning deadline, not a transfer deadline. Milestone `M-07` remains tentative for **2030-05-24**. No reply means the hold stays in place and the milestone remains tentative. The supervisor's response does not substitute for a separate decision by the data steward.

1. **Rehearse with invented data.** Exercise the workflow on synthetic rows made without using the restricted records. This keeps the rehearsal on schedule, but cannot validate results on the actual study data.
2. **Plan an in-place review.** Ask the steward whether staff with existing access can perform the check inside the restricted environment and retain any results there. This could answer questions about the actual data, but depends on confirmation of the exact use and staff availability; the milestone may slip. No new access or outward sharing is part of this option.

Keep the lab draft and sponsor draft local and unsent. The sponsor draft carries the same milestone ID, date and tentative status, but omits the export revision, recipient and steward review details. Reopen steward review if the proposed input, transformation, output, recipients or use changes. Neither draft records a decision or authorizes any activity.

## Pinned replay inputs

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
