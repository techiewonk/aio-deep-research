# Pilot scope and outcome plan

This worked example uses invented reading-desk studies and evidence labels. Freeze the outcome contract and name its required output before looking at results. Keep comparator feasibility, review of the design matrix, review of the implementation handoff, and permission for data use as separate decisions. A checked plan is not approval to execute it.

The pilot would check whether desk appointments end on time. Count completions against all five scheduled appointments, including no-shows as failures. The prospective rules below are for this toy pilot only: support at 4–5 completions, refute at 0–1, inconclusive at 2–3. Missing or changed planned inputs invalidate the check; they are not evidence that refutes the claim. The required output is a future deliverable, not a file produced by this check.

The paper-only comparator remains in the inventory but not in implementation; a runnable alternative and a secondary metric have separate reasons and evidence labels. Review the exact matrix and then the exact owner handoff before the proposed start. The pilot-only permission remains binding even after both reviews.

The durability question is separate: one observation per desk cannot answer whether the change persists across weeks. Keep that aim open. For the separate short-window comparison, many repeated rows from two desks do not meet the frozen minimum of four independent desks. Keep the reason for both designs, including the one not selected.

```pilot-scope-and-outcome-plan-v1
{
  "outcome": {
    "claim": "on-time-appointments",
    "success": "scheduled-appointment-completed-on-time",
    "denominator": "all-scheduled-appointments",
    "plannedN": 5,
    "requiredOutput": "pilot-outcome-summary.json",
    "plannedOutputs": ["pilot-outcome-summary.json", "pilot-measurement-notes.md"],
    "expected": { "numerator": 3, "denominator": 5 },
    "rules": { "supportAtLeast": 4, "refuteAtMost": 1, "otherwise": "inconclusive" }
  },
  "baselines": [
    { "id": "paper-only", "paperRevision": "desk-paper-r2", "codeRevision": "desk-code-r2", "codeStatus": "unavailable", "included": false, "evidence": "synthetic-code-inventory-r1", "reason": "Referenced revision is absent from the toy inventory." },
    { "id": "calendar-rule", "paperRevision": "calendar-paper-r1", "codeRevision": "calendar-code-r1", "codeStatus": "available", "included": true, "evidence": "synthetic-calendar-smoke-record-r1", "reason": "Runnable comparison using the same appointment unit." }
  ],
  "secondaryMetric": {
    "id": "late-start-minutes",
    "role": "supplementary-only",
    "evidence": "synthetic-timestamp-dictionary-r1",
    "reason": "Diagnoses timing delays without replacing the primary completion measure."
  },
  "review": {
    "matrixRevision": "desk-matrix-r1",
    "handoffRevision": "desk-handoff-r1",
    "owner": "pilot-coordinator",
    "implementationStep": 4,
    "matrixReview": { "revision": "desk-matrix-r1", "decision": "approved", "step": 1 },
    "ownerReview": { "revision": "desk-handoff-r1", "owner": "pilot-coordinator", "decision": "approved", "step": 2 }
  },
  "permission": "pilot-only",
  "durability": {
    "gap": "persistence-across-weeks-unknown",
    "aim": "measure-persistence-across-weeks",
    "requiredWaves": 2,
    "fallback": { "id": "single-visit", "waves": 1, "costUnits": 1, "reason": "Cheap single visit has no follow-up." },
    "followUpAvailable": false
  },
  "independence": {
    "aim": "compare-appointment-completion-across-desks",
    "unit": "desk",
    "minIndependentUnits": 4,
    "options": [
      { "id": "many-rows", "rawN": 80, "independentUnits": 2, "reason": "Repeated appointments come from only two desks." },
      { "id": "more-desks", "rawN": 12, "independentUnits": 6, "reason": "Appointments cover six independently assigned desks in this fixture." }
    ]
  }
}
```

## Check the example

Run `scripts/check-pilot-scope-and-outcome-plan.mjs` with an independently recorded lowercase SHA-256 of the reviewed Markdown as its sole argument and the exact Markdown bytes on standard input. Do not compute the expected digest from the candidate during validation. A valid receipt can still block implementation or the full run; a rejected input produces no receipt. The checker reads at most 16 KiB, verifies the digest and structured block, and computes a known answer on embedded synthetic appointments only after preflight checks. It neither accepts actual outcomes nor checks whether the planned files exist.

The result illustrates these decisions, not a complete experiment package. The synthetic records do not verify real source, code or data availability, field conventions, review signatures or licenses. The checklist does not produce a main/ablation/supplemental schedule, a post-design resource estimate, or a task-to-dependency and resource-cap handoff. The durability gap requires actual follow-up. The independent-unit cutoff is a fixture assumption, not a per-design power analysis or a finding that the selected design supports inference in practice.
