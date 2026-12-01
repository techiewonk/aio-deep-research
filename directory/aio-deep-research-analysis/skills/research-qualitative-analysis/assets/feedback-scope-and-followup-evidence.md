# Feedback scope and follow-up evidence

Use this synthetic exercise to decide what feedback supports and what would close a proposed fix. Keep sampled feedback, opaque summaries, and outcome measurements separate. None of the rows below are real reports or an estimate of user prevalence.

## Replay the eight cases

| Case | What to count | What to decide |
| --- | --- | --- |
| Onboarding | Count one outcome per first attempt in the eligible cohort. Keep retry and staff attempts out of both numerator and denominator. Baseline: 4 failures in 8 eligible attempts. | Test the instruction change alone on the same eligibility rule, cohort and observation window. With at least 8 eligible attempts per wave, require a failure rate of at most 25% and a drop of at least 25 percentage points. Missing, undersized or incomparable follow-up leaves the proposal pending verification. A comparable miss keeps it open for triage. |
| Rating oversample | Record both frame and observed counts: low 4/10, other 2/90. The issue spans 5 sampled low/other records (4 low, 1 other); the sixth is a severe issue outside that theme. | Report the sampling imbalance. Review the blocker first on severity and its evidence reference, not on popularity or an extrapolated rate. |
| Themes and sentiment | Count each record once by sentiment; count each theme assignment separately, retaining overlaps. The 12 records contain 15 theme assignments. | Keep the supporting and contrary record references for the setup finding together when deciding priority. Do not interpret negative sentiment as a theme. |
| Channel coverage | Preserve the separate intake bases: 20 minor comments from a bounded feed capture versus one severe observation in a targeted pilot. | Escalate the pilot finding to accessibility review with an eligible keyboard-only retest; volume is not a common coverage denominator and escalation is not closure. |
| Consent and repeat reports | Exclude the limited channel's content from synthesis. In the permitted channel, two submissions by the same known reporter are two records and one confirmed independent report. | Keep the proposed fix pending verification. Record excluded scope without copying excluded report text into the ledger. |
| Missing page | Log requested and captured pages per rating stratum, and name the missing page. Count only captured rows. | A partial capture, including a missing last page, is not an empty page or a basis for a full-sample conclusion. |
| Denominator-free summary | Record 15 positive mentions as a reported aggregate; raw records and their denominator are unavailable. | Do not treat the aggregate as audited raw counts, unique users or a prevalence rate. |
| Exposure and use | Record exposure units, audiences and permissions independently. Public listings and pilot invitations are not interchangeable denominators. | Link the recurring public setup problem to an eligible-attempt validation test. Keep internal-only pilot evidence out of the public handoff even when its theme matches. |

The follow-up rows used for boundary checks are counterfactual test inputs, not observed results. A missing comparable retest is an unmet condition, not a finding of no improvement. For consolidated triage accounting, use the skill's existing bundled feedback handoff and checker separately: records, coded mentions and confirmed distinct reporters are different totals, and an owned proposal with conflicting evidence is still not a verified fix.

## Synthetic inputs (revision 1)

Theme rows use `[record, sentiment, themes, setup stance]`. A null stance means the record does not speak to the setup finding. Channel rows use `[record, exposure, reporter, issue]`; the limited channel's extra field is an invented exclusion marker, not evidence. In the channel coverage case, `count` bounds each set of synthetic observations (one per sequence position). No inputs are fetched or discovered.

```feedback-scope-and-followup-v1
{
  "onboarding": {
    "plan": { "cohort": "new-workspace", "eligibility": "first-attempt", "windowMinutes": 20, "minEligible": 8, "maxFailurePercent": 25, "minDropPoints": 25, "change": "instructions-only" },
    "baseline": { "cohort": "new-workspace", "eligibility": "first-attempt", "windowMinutes": 20, "change": "none", "attempts": [["first-attempt", "fail"], ["retry", "pass"], ["first-attempt", "pass"], ["first-attempt", "fail"], ["first-attempt", "fail"], ["staff", "fail"], ["first-attempt", "pass"], ["first-attempt", "pass"], ["first-attempt", "fail"], ["first-attempt", "pass"]] },
    "observedFollowup": null,
    "counterfactuals": { "atThreshold": ["fail", "pass", "pass", "pass", "pass", "fail", "pass", "pass"], "aboveThreshold": ["fail", "pass", "fail", "pass", "pass", "fail", "pass", "pass"] }
  },
  "oversample": {
    "frame": { "low": 10, "other": 90 },
    "sample": [["r01", "low", "navigation", "minor"], ["r02", "low", "navigation", "minor"], ["r03", "low", "navigation", "minor"], ["r04", "low", "navigation", "minor"], ["r05", "other", "navigation", "minor"], ["r06", "other", "keyboard-trap", "severe"]]
  },
  "coding": [
    ["c01", "negative", ["setup", "labels"], "support"],
    ["c02", "negative", ["setup"], "support"],
    ["c03", "negative", ["setup", "navigation"], "support"],
    ["c04", "positive", ["setup"], "contrary"],
    ["c05", "negative", ["labels"], null],
    ["c06", "positive", ["navigation"], null],
    ["c07", "mixed", ["labels", "navigation"], null],
    ["c08", "positive", ["navigation"], null],
    ["c09", "negative", ["setup"], "support"],
    ["c10", "positive", ["labels"], null],
    ["c11", "mixed", ["labels"], null],
    ["c12", "positive", ["navigation"], null]
  ],
  "channelCoverage": [
    { "source": "feed", "basis": "bounded-comment-capture", "unit": "comment", "issue": "layout-nit", "severity": "minor", "count": 20 },
    { "source": "pilot", "basis": "targeted-keyboard-session", "unit": "observed-finding", "issue": "keyboard-trap", "severity": "severe", "count": 1, "owner": "accessibility-review", "nextCheck": "blockers over eligible keyboard-only attempts", "retest": null }
  ],
  "consent": {
    "use": { "help-desk": true, "limited-session": false },
    "rows": [["d01", "help-desk", "reporter-a", "setup"], ["d02", "help-desk", "reporter-a", "setup"], ["d03", "limited-session", "reporter-b", "setup", "excluded-synthetic-marker"]],
    "proposal": { "issue": "setup", "change": "clarify-setup-instructions", "retest": null }
  },
  "pages": [
    { "rating": "low", "requested": [1, 2], "captured": [[1, ["lp1", "lp2"]]] },
    { "rating": "other", "requested": [1, 2], "captured": [[1, ["op1"]], [2, ["op2"]]] }
  ],
  "summary": { "polarity": "positive", "unit": "mention", "reported": 15, "recordDenominator": null, "rawRecords": null },
  "exposure": {
    "scopes": [
      { "id": "listing", "audience": "public", "unit": "listing-views", "observed": 120, "permittedUse": ["internal", "public"] },
      { "id": "pilot", "audience": "restricted", "unit": "pilot-invitations", "observed": 5, "permittedUse": ["internal"] }
    ],
    "rows": [["e01", "listing", "u1", "setup"], ["e02", "listing", "u2", "setup"], ["e03", "pilot", "u3", "setup"]],
    "proposal": { "issue": "setup", "scope": "listing", "owner": "onboarding-review", "nextCheck": "compare failures per eligible first onboarding attempt", "retest": null }
  }
}
```
