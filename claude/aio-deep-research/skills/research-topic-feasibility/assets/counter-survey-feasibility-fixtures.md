# Counter survey feasibility case

First-party synthetic R03 worked example, revision `counter-plan-v1`. All records describe imaginary pedestrian-counter research; even the approvals and prior checks are fixture declarations. No actual data access, rerun, diagnostic experiment, review search, or readiness decision is recorded here. The example supplements the feasibility handoff; it does not change the handoff schema or authorize R04.

Read the constraint register before choosing a fallback: distinguish an observation from a possible cause, name the blocked deliverable, and prescribe a discriminating check for each unconfirmed cause. Compare alternatives against the same service target, sample, time horizon and common resource units. Changing the target can produce a viable question without relieving the original constraint.

For a review topic, compare the proposed question against registrations and published reviews separately. Use the declared outcome window to count candidates, not to assert that pooling is defensible. Before committing to a primary topic, prioritize checks that could reverse the choice and record the effort needed to acquire each answer. Tie material assumptions and readiness checks to the same frozen plan revision.

```json
{
  "revision": "counter-plan-v1",
  "constraints": {
    "failure": {
      "symptom": {"id": "S1", "scheduledRuns": ["run-01", "run-02"], "observation": "Both scheduled runs returned no corridor summary."},
      "blockedDeliverable": "weekly-corridor-summary",
      "rootCause": "unknown",
      "possibilities": [
        {"symptomId": "S1", "mechanism": "input-schema-drift", "status": "unconfirmed", "closureCheck": {"status": "proposed", "comparison": "Old vs new synthetic fixture header with the report template fixed", "signal": "Only the new header fails a required-column check"}},
        {"symptomId": "S1", "mechanism": "template-field-mismatch", "status": "unconfirmed", "closureCheck": {"status": "proposed", "comparison": "Old vs revised template with the same schema-valid synthetic rows", "signal": "Only the old template fails to bind a required field"}}
      ]
    },
    "scanner": {
      "baseline": {"forms": 120, "formsPerHour": 30, "timeCapHours": 3},
      "alternatives": [
        {"id": "faster-scanner", "forms": 120, "formsPerHour": 60, "hours": 2, "incrementalCostUnits": 40, "residualValidity": "Full planned sample; verify legibility at the higher speed before use.", "classification": "constraint-relief"},
        {"id": "reduced-sample", "forms": 60, "formsPerHour": 30, "hours": 2, "incrementalCostUnits": 0, "residualValidity": "Smaller sample; lower precision and fewer observations in low-traffic strata.", "classification": "scoped-change"}
      ]
    },
    "cleanData": {
      "symptom": "Clean counter batches miss the weekly cutoff.",
      "competingMechanisms": ["normalization", "review"],
      "unit": "batches/day",
      "demand": 12,
      "baselineCapacity": {"normalization": 5, "review": 6},
      "afterFreeingOneWorker": {"assignedTo": "normalization", "capacity": {"normalization": 8, "review": 6}, "throughput": 6, "limitingStage": "review"},
      "safeTest": {"status": "proposed", "data": "synthetic-batches-only", "heldFixed": "normalization", "varied": "review", "reviewCapacity": 8, "predictedThroughput": 8, "interpretation": "If throughput rises above 6, review capacity limited the freed-worker scenario; if it stays at 6, revisit normalization and other explanations."}
    },
    "reviewerHours": {
      "unit": "reviewer-hours",
      "window": "R03 review week",
      "demand": [18, 24],
      "supply": [
        {"id": "reviewer-a", "hours": 8, "status": "confirmed"},
        {"id": "reviewer-b", "hours": 8, "status": "confirmed"},
        {"id": "reviewer-c", "hours": 8, "status": "unconfirmed"}
      ],
      "securedHours": 16,
      "gap": [2, 8]
    },
    "branchGate": {
      "sharedDataset": "counter-panel",
      "availableWaves": ["W1"],
      "branches": [
        {"id": "describe-w1", "dataset": "counter-panel", "question": "What were the W1 counts?", "requiredWaves": ["W1"], "access": "approved-for-this-use", "status": "eligible-under-declarations", "missingWaves": []},
        {"id": "longitudinal", "dataset": "counter-panel", "question": "How did counts change within corridors between W1 and W2?", "requiredWaves": ["W1", "W2"], "access": "unknown-for-this-use", "status": "held", "missingWaves": ["W2"]}
      ],
      "substitute": {"replaces": "longitudinal", "question": "How do corridor counts differ within W1?", "requiredWaves": ["W1"], "classification": "scoped-change", "status": "proposed-not-approved", "reason": "A one-wave cross-corridor contrast does not estimate within-corridor change over time."}
    }
  },
  "review": {
    "proposedQuestion": {"setting": "school-front corridors", "outcome": "pedestrian count", "windowDays": 30},
    "overlapInventory": [
      {"id": "registration-01", "type": "registered", "setting": "citywide corridors", "outcome": "pedestrian count", "windowDays": 30, "relation": "near-match"},
      {"id": "review-01", "type": "published-review", "setting": "school-front corridors", "outcome": "vehicle count", "windowDays": 30, "relation": "different-outcome"}
    ],
    "incrementalScope": "Relative to the citywide registration, restrict pedestrian counts to school-front corridors at day 30; first verify the registration has not already planned this subgroup.",
    "studies": [
      {"id": "study-01", "outcome": "pedestrian count", "windowDays": 30},
      {"id": "study-02", "outcome": "pedestrian count", "windowDays": 30},
      {"id": "study-03", "outcome": "pedestrian count", "windowDays": 30},
      {"id": "study-04", "outcome": "pedestrian count", "windowDays": 7},
      {"id": "study-05", "outcome": "pedestrian count", "windowDays": 90}
    ],
    "potentiallyPoolable": ["study-01", "study-02", "study-03"],
    "poolingDecision": "unconfirmed",
    "remainingChecks": ["effect definition", "extractable variance", "independent samples", "risk of bias"]
  },
  "priorityMemo": {
    "preferred": "school-front corridors",
    "fallback": "public corridor aggregates",
    "order": ["data-access", "rerun", "archive-cover"],
    "items": [
      {"id": "data-access", "burdenHours": 1, "impact": "direct-selection-gate", "reason": "Access is unresolved. A denial makes the preferred topic ineligible and moves selection to the fallback; check this before investing in a rerun."},
      {"id": "rerun", "burdenHours": 12, "impact": "informative-after-access", "reason": "A synthetic processing rerun would refine the feasibility estimate, but cannot resolve access and costs more effort."},
      {"id": "archive-cover", "burdenHours": 1, "impact": "immaterial", "reason": "The archive cover color changes neither eligibility nor topic ranking; defer despite the low effort."}
    ]
  },
  "assumptionRegister": {
    "assumptions": [
      {"id": "sampling-frame", "planRevision": "counter-plan-v1", "rank": 1, "evidence": null, "owner": "sampling lead", "validationTest": "Compare the frame against the synthetic corridor roster and verify every planned stratum has an eligible counter.", "gateId": "sampling-readiness"},
      {"id": "export-columns", "planRevision": "counter-plan-v1", "rank": 2, "evidence": {"id": "synthetic-export-inspection", "planRevision": "counter-plan-v1"}}
    ],
    "gate": {"id": "sampling-readiness", "blocks": "sampling plan sign-off", "status": "open", "validation": null},
    "counterfactualRecords": {
      "stale": {"assumptionId": "sampling-frame", "planRevision": "counter-plan-v0", "owner": "sampling lead", "evidenceId": "synthetic-roster-v0", "status": "passed"},
      "current": {"assumptionId": "sampling-frame", "planRevision": "counter-plan-v1", "owner": "sampling lead", "evidenceId": "synthetic-roster-v1", "status": "passed"}
    }
  }
}
```

The failure checks are proposals, not root-cause findings. The bottleneck comparison is capacity arithmetic, not an observed intervention. The one-wave clearance applies only to the declared descriptive use. The readiness gate stays open in the base case; the unattached example records illustrate what stale and current validation would mean, without supplying validation in the base case.
