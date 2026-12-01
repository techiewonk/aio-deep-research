# R03 feasibility: evidence tiers and concept screening

Use this synthetic exercise when a retrospective plan needs a fallback or a topic shortlist needs separate novelty and feasibility decisions. These are R03 planning receipts, not R04 handoffs, scientific findings, access approvals, or experiment results. All IDs and references below are invented.

## Retrospective evidence tiers

- **Minimum — discovery-level evidence.** Require declared access, compatible data and a verified reference for the discovery cohort. Retain its declared observational association as **hypothesis-generating**. Keep a declared shared finding **exploratory** if the comparison is usable, even when it is not independent. If discovery is blocked, hold the plan; a comparison cannot substitute silently.
- **Extension — integration and secondary evidence.** Compare every archived layer against the intended discovery participant set. Inspect duplicates, missing participants and unexpected keys separately. Drop a failing layer; keep the discovery output. An unverified secondary reference drops that module without changing the discovery claim.
- **Higher tier — independent validation.** Check access, compatibility and reference status for each candidate. Reject shared sources or overlapping participants even if a candidate has a distinct cohort ID. A verified reference is not permission; an unverified required reference stays pending when it is the outstanding gate (possibly alongside unknown access), not listed as confirmed. Passing these checks makes a candidate eligible for review, not validated.

In the example, the cited external cohort is unavailable, the proposed cohort's reference is unverified, and the comparison is from the discovery source. Archive B has both repeated and unmatched participant IDs. Record a pivot to the minimum exploratory scope and retain the association and shared finding, not a validation or integration claim. Archive A passing alignment is a check result, not integrated evidence.

## Joint novelty and feasibility screen

Compare each idea with declared closest work before using access or resources to choose what to pursue. Stop a duplicate even if it is feasible. Hold differentiated work while access is unresolved or resource fit is unconfirmed, and reserve **narrow** for a smaller option with an evidenced distinction, declared access and resource fit. Record the concept verdict and its confidence independently of the proposed pilot. For the coherent but weakly substantiated concept below, `promising` is low-confidence; checking sample coverage could change that verdict if the proposed coverage target is met. No experiment was run or assigned a grade.

## Bundled example

`planEvidence(record.evidence)` and `screenConcepts(record.concepts)` are pure functions in [`check-evidence-tiers-and-concept-screening.mjs`](../scripts/check-evidence-tiers-and-concept-screening.mjs). They take parsed synthetic data, not paths or executable commands. The helper requires exact fields, at most eight items per list, and `syn-` identifiers. `confirmedReferences` reflects verification declared in the fixture, not independent checking by the helper. The test pins the parsed fixture via the SHA-256 of `JSON.stringify(record)` (UTF-8 without a trailing newline), so Markdown line endings do not change the pin. Review or correct declarations at R03 before using an eligible scope for further planning.

```json
{
  "evidence": {
    "revision": "syn-feasibility-v1",
    "discovery": "syn-discovery",
    "comparison": "syn-comparison",
    "observation": "syn-association-1",
    "sharedFinding": "syn-shared-finding",
    "cohorts": [
      {"id":"syn-discovery","source":"syn-archive","access":"granted","compatibility":"compatible","reference":{"id":"syn-discovery-note","status":"verified"},"keys":["syn-p1","syn-p2"]},
      {"id":"syn-comparison","source":"syn-archive","access":"granted","compatibility":"compatible","reference":{"id":"syn-comparison-note","status":"verified"},"keys":["syn-p3","syn-p4"]},
      {"id":"syn-external","source":"syn-other-archive","access":"denied","compatibility":"compatible","reference":{"id":"syn-external-note","status":"verified"},"keys":null},
      {"id":"syn-proposed","source":"syn-third-archive","access":"unknown","compatibility":"compatible","reference":{"id":"syn-unverified-note","status":"unverified"},"keys":null}
    ],
    "layers": [
      {"id":"syn-archive-a","keys":["syn-p2","syn-p1"]},
      {"id":"syn-archive-b","keys":["syn-p1","syn-p1","syn-p9"]}
    ],
    "secondary": {"id":"syn-secondary-note","status":"unverified"}
  },
  "concepts": [
    {"id":"syn-duplicate","coherent":true,"differentiation":"duplicate","closestWork":"syn-comparator-a","distinctionEvidence":null,"access":"granted","resourceFit":"fits","scope":"full","pilot":{"check":"syn-check-comparator","couldChangeIf":"syn-distinct-outcome-shown"}},
    {"id":"syn-inaccessible","coherent":true,"differentiation":"differentiated","closestWork":"syn-comparator-b","distinctionEvidence":"syn-different-population","access":"denied","resourceFit":"fits","scope":"full","pilot":{"check":"syn-check-data-scope","couldChangeIf":"syn-scope-matches-question"}},
    {"id":"syn-narrower","coherent":true,"differentiation":"differentiated","closestWork":"syn-comparator-b","distinctionEvidence":"syn-different-outcome","access":"granted","resourceFit":"fits","scope":"narrower","pilot":{"check":"syn-check-outcome-coverage","couldChangeIf":"syn-outcome-coverage-adequate"}},
    {"id":"syn-weak","coherent":true,"differentiation":"unclear","closestWork":"syn-comparator-c","distinctionEvidence":null,"access":"granted","resourceFit":"fits","scope":"full","pilot":{"check":"syn-check-sample-coverage","couldChangeIf":"syn-sample-coverage-target-met"}}
  ]
}
```
