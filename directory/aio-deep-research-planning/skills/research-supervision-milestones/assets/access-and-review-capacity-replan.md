# Capacity-aware supervision replan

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
