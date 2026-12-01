# Work-type readiness evidence

Use this profile when a draft has a task contract but lacks the evidence its type calls for. A current revision or receipt identifies the draft; it does not show that the draft is ready. The work-type check supplements, rather than replaces, the task contract's scope, prerequisites, budget and approvals.

| Work type | What to record before treating the draft as ready |
| --- | --- |
| Defect | State what happened and what should have happened. Reference an observation that failed at a named baseline revision, or explain what prevented reproduction and what remains unverified. Name the check that would demonstrate a fix. A reproduction limit is not evidence that the defect occurred. |
| Investigation | State the question, set a timebox and name the decision artifact to produce when the timebox ends. The artifact should preserve the evidence, decision or reason the result remains inconclusive. It is an expected output, not a completed decision. |
| Initiative | Divide the outcome into bounded slices. Give each slice a distinct ID, scope, expected output and observable acceptance check. A list of labels is not a breakdown, and a breakdown is not an assignment or schedule. |

## Compare three incomplete drafts

```json
[
  {
    "type": "defect",
    "observed": "A synthetic bibliography preview omits the second entry.",
    "expected": "The preview lists both entries.",
    "fixCheck": "Verify that the preview lists both fixture entries in order."
  },
  {
    "type": "investigation",
    "question": "Which heading order makes the synthetic report easier to scan?",
    "decisionArtifact": "A note comparing the two orders and recording a choice or why the result is inconclusive."
  },
  {
    "type": "initiative",
    "slices": []
  }
]
```

These drafts are blocked for different reasons: the defect has no baseline failure reference or reproduction limit; the investigation has no timebox; the initiative has no bounded slices. Adding the timebox does not address the defect, and naming a fix check does not decompose the initiative.

## Inspect a draft without starting work

Pass one JSON-like object to `checkWorkTypeReadiness` from the [readiness checker](../scripts/check-work-type-readiness-evidence.mjs). It returns `status` (`blocked` or `declared-evidence-present`) and a `blockers` array. For a defect, set `baseline` to `{ "revision": "…", "artifact": "…", "outcome": "fail" }` or supply `reproductionLimit` as text. For an investigation, set `timeboxMinutes` to a whole number from 1 to 10,080. For an initiative, supply 2–32 `slices` with `id`, `scope`, `output` and `acceptanceCheck`. Text fields must be nonblank and at most 500 characters. These bounds apply to this checker, not to every task contract.

The checker inspects declarations only. It does not verify the cited evidence, run a fix check or investigation, assess slice feasibility, assign an actor, or grant approval to start work.
