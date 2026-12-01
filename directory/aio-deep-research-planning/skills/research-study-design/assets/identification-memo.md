# Synthetic causal identification memo

**Question:** Did a scheduling change at one fictional service desk reduce waiting time relative to what that same desk would have experienced without the change?

**Target estimand:** The effect of the scheduling change alone on mean request waiting time at the adopting desk in the first week under the new schedule, relative to leaving its schedule unchanged under the same staffing. The comparison desk supplies an observed benchmark, not the adopting desk's missing counterfactual.

| Assumption to review | Evidence or diagnostic | Recorded disposition |
|---|---|---|
| The comparison desk is informative about the adopting desk's untreated trend | Inspect prespecified pre-change periods; document uncertainty and why a trend test alone cannot establish the assumption | Uncertain; only one pre-change week is available |
| No other adoption-time change explains the result | Check dated staffing and policy records | Challenged; the synthetic staffing record shows that the adopting desk added staff in the adoption week |
| The waiting-time measure is comparable across desks and periods | Reconcile the timestamp definition and capture coverage | Checked for this synthetic example: both desks record minutes from request arrival to service start, with complete capture in both windows |

**Versioned design and validity register:** All observations and revision labels below are fictional. The four means are recorded observations, not estimates of an effect.

```identification-handoff-v1
design-revision: desk-schedule-design-r1
design: Compare Desk A (adopting) with Desk B (not adopting) before and after the schedule change at the start of synthetic week 2. Include all requests arriving in weeks 1 and 2; summarize request waiting time in minutes by desk and week.
limitation-revision: desk-schedule-limitations-r1
limitation: Desk A added staff in the same week that it changed scheduling. The observed comparison cannot separate scheduling from staffing, and a single pre-change week does not substantiate comparable untreated trends.
required-revision: Return to R14 and document a new design and validity-register revision with evidence or variation that separates scheduling from staffing before reconsidering attribution. Otherwise keep the claim descriptive.
staffing-rival: unresolved-at-adopting-desk-in-adoption-week
pre-change-evidence: limited
measurement-comparability: checked
adopting-before-minutes: 18
adopting-after-minutes: 12
comparison-before-minutes: 17
comparison-after-minutes: 16
```

**Handoff:** Carry the recorded means and exact design and limitation revisions into the analysis and manuscript handoffs. Report only the descriptive comparison; do not attribute the change to scheduling or pass it on for causal estimation. This is a desk-check example, not an estimator or inference run.
