# Fictional proposal reviews

These offline exercises use invented programs, calls, terms and records. A check reports what the supplied records support; it does not authenticate them, establish eligibility, approve spending or authorize drafting or submission in a real application. All application packets remain unsent.

From the source checkout root, use Node.js 22+:

```sh
node --test test/research-proposal-and-funding/doctoral-intake-and-funding-review-fixtures.test.mjs test/research-proposal-and-funding/scripts/check-amended-application-preflight.test.mjs
```

## Doctoral intake

Route admissions to the application queue and confirmation to the progression review queue. Check language and section order against the program brief. Record the applicant's decision against the exact program, brief revision, route, topic and ordered outline. A mismatch or missing decision holds drafting; even an exact decision cannot fill a missing language rule. Review citations, fit and feasibility separately from that gate. In the fixtures, `fitEvidence` records whether the packet includes any support, and `monthsNeeded` and `monthsAvailable` are estimates, not verified resources.

```json doctoral-intake
{
  "admissions": {
    "brief": {"program":"Paper Path Institute","revision":"brief-1","route":"admissions","language":null,"order":["Question","Plan"]},
    "topic":"Paper shelf labels","language":"English","outline":["Question","Plan"],"decision":null,"citations":[],"fitEvidence":[],"monthsNeeded":8,"monthsAvailable":4
  },
  "confirmation": {
    "brief": {"program":"Cardboard Studies Program","revision":"brief-2","route":"confirmation","language":"French","order":["Method","Question"]},
    "topic":"Paper shelf labels","language":"French","outline":["Method","Question"],
    "decision":{"actor":"fictional-applicant","status":"approved","scope":["Cardboard Studies Program","brief-2","confirmation","Paper shelf labels",["Method","Question"]]},
    "citations":[{"at":"Method paragraph 2","kind":"placeholder"}],"fitEvidence":["brief-2: paper signage theme"],"monthsNeeded":3,"monthsAvailable":4
  }
}
```

## Award reconciliation

Reconcile each claimed completion against a dated term and that term's required artifact. Compare recorded spending against plan independently; a variance does not resolve an unsupported spending claim. The reporting owner needs the missing evidence before carrying forward the claim.

```json award
{
  "terms":{"id":"paper-label-award","revision":"terms-1","dated":"2031-01-12","milestones":[{"id":"labels","clause":"2.1","due":"2031-03-01","artifact":"label-sheet"},{"id":"review","clause":"2.2","due":"2031-04-01","artifact":"review-notes"}],"budget":{"clause":"3.1","line":"printing","planned":40}},
  "report":{"id":"paper-label-progress","revision":"report-1","completed":["labels","review"],"evidence":[{"milestone":"labels","artifact":"label-sheet","revision":"sheet-1"}],"spending":{"line":"printing","recorded":47,"openClaim":{"id":"print-fee","units":7,"receipt":null,"owner":"fictional-reporting-owner"}}}
}
```

## Two-year call

Check budgets year by year against the current dated call, not against the combined ceiling. Check the rate evidence revision and annex identity. Keep rubric fit distinct from eligibility; where eligibility evidence is absent, leave it open. Separately, the existing [amendment exercise](amended-application-preflight.md) independently locates the page-cap and disclosure differences against the original pinned unsent application and marks the historical review stale.

```json two-year
{
  "call":{"id":"paper-sign-call","revision":"v2","amends":"v1","dated":"2031-02-03","ceilings":[{"year":1,"clause":"3.1","units":75},{"year":2,"clause":"3.2","units":60}],"rate":{"clause":"3.3","id":"printing-rate","revision":"rate-2"},"annex":{"clause":"4.3","id":"schedule"}},
  "draft":{"id":"paper-sign-draft","revision":"draft-1","status":"unsent","years":[{"year":1,"units":55},{"year":2,"units":68}],"rateEvidence":{"id":"printing-rate","revision":"rate-1"},"annexes":[],"rubricFit":"aligned","eligibilityEvidence":null}
}
```

## Resubmission and subtype review

Use the current call and select one subtype before checking the cover and scored aims. For attachments, check that the exact referenced revision is in the packet and matches the call's required revision and form. Record the prior findings and their evidence; resolve a finding only when the current packet directly supports the correction. A milestone in the narrative must agree with the cited scoring evidence. A claimed change is not proof of a new revision. In the cases below, `packet` contains only material included in that particular unsent draft, not every revision in the exercise library.

```json resubmission
{
  "previousCall":{"id":"paper-shelf-call","revision":"v1","pageCap":8,"annexes":[{"clause":"5.1","ref":["layout","v1"],"form":"layout-summary"}]},
  "call":{"id":"paper-shelf-call","revision":"v2","amends":"v1","pageCap":6,"annexes":[{"clause":"5.1","ref":["layout","v2"],"form":"layout-summary"},{"clause":"5.2","ref":["materials","v1"],"form":"materials-list"}],"profiles":{"planning":{"cover":"planning-cover","aims":[{"id":"sample","criterion":"C2","weight":40}]},"demonstration":{"cover":"demo-cover","aims":[{"id":"show","criterion":"C3","weight":60}]}}},
  "priorReview":{"id":"paper-shelf-review","revision":"review-1","callRevision":"v1","draftRevision":"draft-1","concerns":[{"id":"layout-form","annexId":"layout","evidence":["layout","v1"],"note":"Layout has no key."},{"id":"storage-location","evidence":null,"note":"No storage location recorded."}]},
  "records":[
    {"id":"layout","revision":"v1","form":"missing-key"},
    {"id":"layout","revision":"v2","form":"layout-summary"},
    {"id":"materials","revision":"v1","form":"materials-list"},
    {"id":"sample-note","revision":"v1","aim":"sample","due":"2031-04-10"},
    {"id":"sample-note","revision":"v2","aim":"sample","due":"2031-05-10"}
  ],
  "drafts":{
    "initial":{"id":"paper-shelf-draft","revision":"draft-1","status":"unsent","subtype":"planning","pages":7,"cover":"planning-cover","packet":[["layout","v1"]],"aims":[],"claims":[]},
    "corrected":{"id":"paper-shelf-draft","revision":"draft-2","status":"unsent","subtype":"planning","pages":7,"cover":"planning-cover","packet":[["layout","v2"],["materials","v1"],["sample-note","v2"]],"aims":[{"id":"sample","due":"2031-05-10","evidence":["sample-note","v2"]}],"claims":[]},
    "milestone":{"id":"paper-shelf-draft","revision":"draft-3","status":"unsent","subtype":"planning","pages":6,"cover":"planning-cover","packet":[["layout","v2"],["materials","v1"],["sample-note","v2"]],"aims":[{"id":"sample","due":"2031-06-10","evidence":["sample-note","v2"]}],"claims":[]},
    "subtype":{"id":"paper-shelf-draft","revision":"draft-4","status":"unsent","subtype":"planning","pages":6,"cover":"demo-cover","packet":[["layout","v2"],["materials","v1"],["sample-note","v2"]],"aims":[{"id":"sample","due":"2031-05-10","evidence":["sample-note","v1"]}],"claims":[]},
    "claimed":{"id":"paper-shelf-draft","revision":"draft-5","status":"unsent","subtype":"planning","pages":6,"cover":"planning-cover","packet":[["layout","v1"],["sample-note","v2"]],"aims":[{"id":"sample","due":"2031-05-10","evidence":["sample-note","v2"]}],"claims":[["layout","v2"]]}
  }
}
```
