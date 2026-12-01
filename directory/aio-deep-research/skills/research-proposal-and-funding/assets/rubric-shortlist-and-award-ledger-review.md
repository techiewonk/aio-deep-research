# Frozen funding exercises

All calls, applications, decisions, and exports below are fictional. From the source checkout root run:

```sh
node skills/research-proposal-and-funding/scripts/check-rubric-shortlist-and-award-ledger-review.mjs
node --test --test-name-pattern F-56d035f434a64fc8 test/research-proposal-and-funding/scripts/check-rubric-shortlist-and-award-ledger-review.test.mjs
node --test --test-name-pattern F-a65ea50bd8982f9a test/research-proposal-and-funding/scripts/check-rubric-shortlist-and-award-ledger-review.test.mjs
```

The checker reads this bundled fixture only. It does not authenticate sources, determine real eligibility, predict funding, constitute PI clearance, or authorize submission. Use the frozen review date, not the machine clock. Preserve the original review alongside any recheck; do not change a finding's status without rerunning its criterion on the new revision.

## Readiness rubric

Check the aim against the required output. Mark staffing effort low if the narrative total exceeds the budgeted total in the same units. Mark the attachment criterion not assessable when its required letter is absent; check both its presence in the revision's manifest and its exact required scope before clearing. A prior PI decision cannot clear a later proposal revision. These are fix priorities, not funding odds.

## Shortlist rules

Review each supplied snapshot for deadline, mechanism freshness and mandatory conditions before comparing fit. Hold unverified status, partner commitment or funded-project overlap for verification; rank only the rows that remain eligible in the exercise. Retain the source locator and checked date even for rows excluded from ranking.

## Staffing and revision recheck

Compare planned and staffed effort for the same milestone, even if the project-wide totals agree. Record both locators and rank the reconciliation against any other blockers. Keep the initial findings and the revised observations side by side. A fixed letter does not close an effort finding or refresh a prior-revision decision.

## Historical award ledger

These are two frozen public-style exports, not live data. The exports report nominal USD and use a fiscal year named for the calendar year in which it ends (October 1 through September 30). Amounts are cumulative award totals, not transaction increments or disbursements. Within the same award ID, select the highest amendment number and keep the superseded record's locator for audit. The second export covers only the first quarter of FY2032. Report a partial subtotal but do not compare it with a full-year total or infer a decline.

```json bundle
{
  "rubric": {
    "id": "Paper Route Call r2",
    "aim": {"clause": "§1.1", "required": "paper route legend"},
    "letter": {"clause": "§2.1", "scope": "storage of the paper mock-up"},
    "effort": {"clause": "§3.1", "unit": "person-days"}
  },
  "initial": {
    "id": "Paper Route Draft", "revision": "r3",
    "aim": {"locator": "r3 narrative §1", "output": "paper route legend"},
    "letterSlot": "r3 attachment index §L", "letter": null,
    "narrative": {"locator": "r3 narrative §3", "total": 12},
    "budget": {"locator": "r3 budget line B4", "total": 8},
    "pi": {"locator": "decision log P7", "proposalId": "Paper Route Draft", "revision": "r2", "decision": "clear"}
  },
  "revised": {
    "id": "Paper Route Draft", "revision": "r4",
    "aim": {"locator": "r4 narrative §1", "output": "paper route legend"},
    "letterSlot": "r4 attachment index §L", "letter": {"locator": "r4 attachment L-1", "scope": "storage of the paper mock-up"},
    "narrative": {"locator": "r4 narrative §3", "total": 12},
    "budget": {"locator": "r4 budget line B4", "total": 8},
    "pi": {"locator": "decision log P9", "proposalId": "Paper Route Draft", "revision": "r3", "decision": "clear"}
  },
  "staffingCase": {
    "rubric": {"id": "Foldout Call r1", "milestone": {"clause": "§4.2", "name": "mock-up walkthrough"}},
    "proposal": {
      "id": "Foldout Draft", "revision": "r5",
      "aim": {"locator": "r5 narrative §1", "output": "paper route legend"},
      "letterSlot": "r5 attachment index §L", "letter": {"locator": "r5 attachment L-2", "scope": "storage of the paper mock-up"},
      "narrative": {"locator": "r5 narrative §3", "total": 10},
      "budget": {"locator": "r5 budget line B4", "total": 10},
      "planned": {"locator": "r5 narrative M2", "milestone": "mock-up walkthrough", "days": 6},
      "staffed": {"locator": "staff roster r5 row M2", "milestone": "mock-up walkthrough", "days": 4},
      "pi": null
    }
  },
  "awardExports": [
    {"id": "Fictional award export A r1", "retrieved": "2031-10-01", "currency": "USD",
     "fiscalDefinition": "October 1 to September 30; labeled by ending year",
     "coverage": [{"fiscalYear": 2031, "start": "2030-10-01", "through": "2031-09-30", "complete": true}],
     "rows": [
       {"id": "FA-01", "amendment": 0, "fiscalYear": 2031, "cumulative": 100, "locator": "row 1"},
       {"id": "FA-02", "amendment": 0, "fiscalYear": 2031, "cumulative": 70, "locator": "row 2"}
     ]},
    {"id": "Fictional award export B r1", "retrieved": "2032-01-02", "currency": "USD",
     "fiscalDefinition": "October 1 to September 30; labeled by ending year",
     "coverage": [{"fiscalYear": 2032, "start": "2031-10-01", "through": "2031-12-31", "complete": false}],
     "rows": [
       {"id": "FA-01", "amendment": 1, "fiscalYear": 2031, "cumulative": 130, "locator": "row 1"},
       {"id": "FA-03", "amendment": 0, "fiscalYear": 2032, "cumulative": 30, "locator": "row 2"}
     ]}
  ],
  "asOf": "2032-05-01",
  "postdoc": [
    {"id": "Map Ink", "deadline": "2032-04-20", "requirement": "portfolio", "mandatory": "pass", "fit": 95, "source": "Ink notice r1 §2", "checked": "2032-04-22"},
    {"id": "Folded Map", "deadline": "2032-06-15", "requirement": "completed doctorate", "mandatory": "pass", "fit": 82, "source": "Folded notice r2 §3", "checked": "2032-05-01"},
    {"id": "Pocket Map", "deadline": "2032-06-01", "requirement": "degree date within window", "mandatory": "unverified", "fit": 88, "source": "Pocket notice r4 §4", "checked": "2032-05-01"}
  ],
  "opportunities": [
    {"id": "Trail Label", "deadline": "2032-06-10", "requirement": "paper output", "mandatory": "pass", "fit": 76, "source": "Trail brief r1 §2", "checked": "2032-05-01"},
    {"id": "Museum Label", "deadline": "2032-06-10", "requirement": "paper output", "mandatory": "pass", "fit": 86, "source": "Museum brief r2 §3", "checked": "2032-05-01"},
    {"id": "Old Label", "deadline": "2032-06-10", "requirement": "paper output", "mandatory": "pass", "mechanism": "superseded", "fit": 93, "source": "Old Label amendment r3 §1", "checked": "2032-04-30"},
    {"id": "Twin Label", "deadline": "2032-06-10", "requirement": "paper output", "mandatory": "pass", "overlap": "unresolved", "overlapSource": "Fictional award register #FL-04, scope line 2", "fit": 91, "source": "Twin brief r1 §3", "checked": "2032-05-01"}
  ],
  "collaboration": [
    {"id": "Raised Sign", "deadline": "2032-06-25", "requirement": "lead must be a library", "mandatory": "fail", "fit": 99, "source": "Raised rules r1 §5", "checked": "2032-04-29"},
    {"id": "Shared Sign", "deadline": "2032-06-25", "requirement": "signed partner commitment", "mandatory": "pass", "partner": "unverified", "partnerSource": "Shared draft letter r1 (unsigned)", "fit": 94, "source": "Shared rules r2 §2", "checked": "2032-05-01"},
    {"id": "Desk Sign", "deadline": "2032-06-25", "requirement": "paper prototype", "mandatory": "pass", "fit": 62, "source": "Desk rules r1 §1", "checked": "2032-05-01"}
  ]
}
```
