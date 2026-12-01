# Protocol desk review: three evidence checks

These are fictional aggregate statistics and document metadata for educational and administrative records. Pin the reviewed revisions, report the findings separately from feasibility and authority, and leave unobserved outcomes open, as in the timing-review handoff. This check neither runs an analysis nor approves any work.

- **Aggregate evidence readiness.** Use the declared primary family, not every direction with a result. List missing direction inputs, unresolved compatibility and overlap checks, invalid recorded assumptions, and ambiguous alignment. Do not harmonize ambiguous rows or promote sensitivity-only rows. Opposite signed sensitivity estimates in the same recorded context flag disagreement, not a basis to select an estimate. Two source records make a desk appraisal possible even when causal interpretation is blocked; the scope is a description of the supplied aggregate records only. The general identification and sensitivity handoffs remain appropriate for their own records; this profile adds direction-specific input and evidence roles, and compares multiple sensitivity rows without running estimators.
- **Allocation and follow-up metadata.** Use only the supplied protocol and plan annotations. A record indicating allocation was known before enrollment flags foreknowledge. A look absent from the plan’s prespecified IDs is exploratory. Count a recorded censoring separately from an event and leave an unknown code unclassified. The statistical survival replay remains separate: this is a classification of document metadata, not a risk-set analysis or a recommendation.
- **Requirements crosswalk.** Compare each obligation’s expected months and required coverage item against exact receipt revisions cited by that obligation. Evidence can be shared, but coverage, owner and recorded decision remain per obligation. Preserve a missing month and report an out-of-scope lane as not assessed. The scoped-review and revision-verification checks cover different questions; a receipt match here cannot establish anyone’s authority, close an approval gap, or attest compliance.

Run from the checkout root: `node --test test/research-protocol-review/scripts/check-pinned-protocol-desk-packet.test.mjs`.

```json protocol-desk-review-v1
{
  "schemaVersion": 1,
  "aggregate": {
    "plan": "aggregate-plan@1",
    "sources": ["reading-summary@2", "puzzles-summary@3"],
    "directions": [
      {"id":"reading-to-puzzles", "role":"primary", "from":"reading", "to":"puzzles", "inputRefs":["reading-summary@2","puzzles-summary@3"], "population":"noncomparable", "overlap":"unknown", "compatibility":"unreported", "assumption":"invalid"},
      {"id":"puzzles-to-reading", "role":"exploratory", "from":"puzzles", "to":"reading", "inputRefs":["puzzles-summary@3",null], "population":"unreported", "overlap":"unknown", "compatibility":"unreported", "assumption":"unreported"}
    ],
    "results": [
      {"ref":"main-summary@1", "direction":"reading-to-puzzles", "role":"primary", "alignment":"aligned", "context":"toy-points-v1", "estimate":0.2},
      {"ref":"ambiguous-summary@1", "direction":"reading-to-puzzles", "role":"primary", "alignment":"ambiguous", "context":"toy-points-v1", "estimate":0.3},
      {"ref":"alternate-positive@1", "direction":"reading-to-puzzles", "role":"sensitivity-only", "alignment":"aligned", "context":"toy-points-v1", "estimate":0.1},
      {"ref":"alternate-negative@1", "direction":"reading-to-puzzles", "role":"sensitivity-only", "alignment":"aligned", "context":"toy-points-v1", "estimate":-0.2}
    ]
  },
  "trial": {
    "protocol":"reading-club-protocol@2", "plan":"reading-club-plan@1",
    "allocation":{"ref":"allocation-note@1", "visibility":"known-before-enrollment"},
    "prespecifiedLooks":["planned-look"],
    "recordedLooks":[{"id":"extra-look", "ref":"review-minutes@2"}],
    "followUp":[{"ref":"status-note-a@1", "code":"censored"},{"ref":"status-note-b@1", "code":"event"}]
  },
  "crosswalk": {
    "schedule":"office-review-calendar@4",
    "receipts":[
      {"ref":"control-test-jan@2", "period":"2027-01", "covers":["checklist-filed","register-checked"]},
      {"ref":"control-test-mar@1", "period":"2027-03", "covers":["checklist-filed","register-checked"]}
    ],
    "requirements":[
      {"id":"checklist", "lane":"in-scope", "owner":"records-desk", "authority":"records-chair", "recordedDecision":"review-requested", "periods":["2027-01","2027-02","2027-03"], "coverage":"checklist-filed", "cites":["control-test-jan@2","control-test-mar@1"]},
      {"id":"register", "lane":"in-scope", "owner":"oversight-desk", "authority":"oversight-chair", "recordedDecision":"not-recorded", "periods":["2027-01","2027-02","2027-03"], "coverage":"register-checked", "cites":["control-test-jan@2","control-test-mar@1"]},
      {"id":"unrelated-lane", "lane":"out-of-scope", "owner":"facilities-desk", "authority":"facilities-chair", "recordedDecision":"not-recorded", "periods":[], "coverage":"room-register", "cites":[]}
    ]
  }
}
```
