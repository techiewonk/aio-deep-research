# Protocol review: grouped desk fixture

These records describe a fictional education-office review packet. The early-safety objective, response endpoint, and spontaneous-report groups are document labels only. No clinical recommendations, procedure execution, data collection, access verification, or authority decisions are part of the check.

Compare source values at the listed locations before routing the finding. A missing field is reported at its expected path with a null value. SHA-256 pins refer to each supplied JSON record serialized with `JSON.stringify`, not to external source bytes. The preregistration chronology receipt refers to the serialized registry projection passed to the existing chronology checker, not to verified access or registration activity.

- **Integrity:** route consent scope, conflicting codes, and non-prespecified exclusions to their respective owners. Retain the source observations separately instead of computing a pass score.
- **Crosswalk and comparability:** match declared endpoint type to the stage/objective rubric and locate an absent progression rule separately. Hold a coordinate comparison for a release mismatch or incomplete coverage; record the common signal without a causal interpretation. Keep raw and deduplicated group counts and refuse pooling when dictionary or denominator definitions do not match. The report records signals only, not incidence.
- **Frozen plans:** compare the split-control field to the pinned rubric, keep both plan revisions and dissent, and stop adding revision rounds at the recorded cap. The owner-local review projection mirrors decision-memory dissent handling; it does not authenticate independence or disclosure.
- **Preregistration preflight:** reuse `check-chronology.mjs` for declared timing. Compare the pinned registry and analysis plan (PAP) separately for randomization/power unit, missing rules, primary-outcome coverage, and unclassified tests. A clean metadata check does not establish readiness.
- **Proposal handoff:** the existing versioned proposal fixture already covers subject-scoped staleness and separates an approved problem from procedures. This replay joins those distinctions to recorded review conditions, a retained rejection, candidate claim IDs, and a limited run list. Each run uses one slot; rank descending by supplied discriminating value, breaking ties by input order. A ranked run only qualifies as planned evidence if its test and comparator match the claim's specified minimum. A changed subject requires fresh review and a missing stop condition is a separate blocker. Retained decisions are historical records; nothing grants permission.

Run from the checkout root: `node --test test/research-protocol-review/scripts/check-preflight-handoff.test.mjs`. The companion still invokes the separate preregistration chronology checker to generate the receipt; the protocol-review module takes the receipt as input.

```json protocol-review-4-v1
{
  "integrity": {
    "consent": {"id":"consent-note","revision":"1","state":"unresolved","note":"Does the classroom consent note cover reusing the coded exercise summaries?"},
    "coding": {"id":"coder-log","revision":"3","item":"Exercise E7, category line","judgments":[{"coder":"first coder","code":"navigation","quote":"The label was hard to find."},{"coder":"second coder","code":"wording","quote":"The label was hard to find."}]},
    "exclusions": {"id":"exclusion-log","revision":"2","rule":"Exclude only duplicate exercise sheets.","rows":[{"id":"E7","removed":true,"prespecified":false,"reason":"Contrary to the expected result."},{"id":"E8","removed":true,"prespecified":true,"reason":"Duplicate."}]}
  },
  "objective": {
    "protocol": {"id":"document-card","revision":"2","stage":"early","objective":"Early safety objective","endpoint":{"kind":"response","label":"Response endpoint"}},
    "rubric": {"id":"type-crosswalk","revision":"1","stage":"early","objective":"Early safety objective","endpointKind":"safety"}
  },
  "comparability": {
    "summaries": [
      {"id":"summary-A","revision":"4","coordinateRelease":"map-A","coverage":"complete","reportedSignal":"marker 7"},
      {"id":"summary-B","revision":"2","coordinateRelease":"map-B","coverage":"partial","reportedSignal":"marker 7"}
    ],
    "reports": [
      {"id":"mock-drug-group-A","revision":"1","dictionary":"event-index-A","denominator":"reports received","raw":48,"deduplicated":43},
      {"id":"mock-drug-group-B","revision":"2","dictionary":"event-index-B","denominator":"reports received","raw":37,"deduplicated":29}
    ]
  },
  "comparison": {
    "plans": [
      {"id":"plan-A","revision":"2","aim":"Compare fictional exercise labeling summaries","methods":{"splitGuard":"Keep each synthetic class together in one split."}},
      {"id":"plan-B","revision":"1","aim":"Compare fictional exercise labeling summaries","methods":{}}
    ],
    "rubric": {"id":"plan-rubric","revision":"1","leakage":"Specify a split safeguard for related synthetic sheets.","revisionCap":1},
    "revisions": [{"number":1,"planId":"plan-A","previousRevision":"1","currentRevision":"2"}],
    "dissent": [{"planId":"plan-B","revision":"1","note":"First reading treats the omission as blocking."},{"planId":"plan-B","revision":"1","note":"Second reading asks whether the summary is descriptive only."}]
  },
  "preflight": {
    "registry": {"id":"exercise-registry","revision":"reg-1","recordedAt":"2031-03-10T00:00:00Z","outcomes":[{"id":"accuracy","measure":"label accuracy"},{"id":"duration","measure":"label duration"}]},
    "amendment": {"id":"exercise-registry","revision":"reg-2","recordedAt":"2031-03-12T00:00:00Z","reason":"Administrative note only.","outcomes":[{"id":"accuracy","measure":"label accuracy"},{"id":"duration","measure":"label duration"}]},
    "outcomeAccessAt":"2031-03-09T00:00:00Z",
    "pap": {"id":"exercise-pap","revision":"pap-7","allocationUnit":"cluster","clusters":8,"powerUnit":"individual","primaryOutcomes":["accuracy"],"secondaryTests":[{"id":"annotation-count"},{"id":"label-spread"}]}
  },
  "handoff": {
    "prior": {
      "id":"labeling-proposal","revision":"7","problem":"Reduce labeling backlog in the fictional class archive.","outcome":"completed labels per shift","framework":"Compare the same fictional archive snapshots.",
      "methods":{"description":"Compare a single queue in two toy archive snapshots.","components":[{"id":"queue"}]},
      "stop":"Stop at the end of the pinned snapshot pair.",
      "claims":[
        {"id":"Q-1","baseline":"unmodified queue","minimumTest":"matched snapshot comparison"},
        {"id":"Q-2","baseline":"frozen count manifest","minimumTest":"manifest parity check"},
        {"id":"Q-3","baseline":"unchanged timestamp log","minimumTest":"timestamp reconciliation"}
      ]
    },
    "reviews":[{"subject":"problem","decision":"approved"},{"subject":"framework","decision":"approved"},{"subject":"methods","decision":"approved-with-condition","condition":"Keep the unmodified queue as the comparator.","checks":["match snapshots","verify comparator"]}],
    "alternatives":[{"id":"N-1","proposal":"Optimize notice popularity instead of archive backlog.","decision":"rejected","reason":"Changes the problem."}],
    "runs":[
      {"id":"trial-time","claimId":"Q-3","value":1,"baseline":"unchanged timestamp log","test":"timestamp reconciliation"},
      {"id":"trial-count","claimId":"Q-2","value":2,"baseline":"frozen count manifest","test":"manifest parity check"},
      {"id":"trial-main","claimId":"Q-1","value":3,"baseline":"unmodified queue","test":"matched snapshot comparison"}
    ],
    "budget":2
  }
}
```
