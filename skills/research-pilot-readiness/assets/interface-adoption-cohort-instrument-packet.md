# Pilot evidence: interface, adoption, cohort and instrument

The fictional classroom filing and enrollment packet below is retained at its original path and key order. It demonstrates how independent receipts coexist; it does not launch a browser, operate a device, deliver a notice or approve a pilot.

## Interface handoff

The [scanner receipt](interface-observation-revision-delta.md#grouped-held-report-witness) derived from `interface.records` compares held reports, while the [planned task retests](interface-scenario-replays.md#planned-device-browser-and-at-retests) are still untested. Neither can stand in for evidence tied to declared checks and digests in the [readiness receipt](../scripts/check-readiness.mjs), which itself does not establish an observation or authorize work.

## Adoption, closeout and instrument records

The `adoption` record supports a [local retest only](bounded-practice-adoption.md#paper-desk-local-retest); the separate [adoptionChallengeA witness](adoption-replication-and-holdout-exercises.md#adoption-decisions-failure-predictions-and-bottlenecks) does not fill the independent holdout. The `cohort` record supports an [extension recommendation, not graduation](cohort-closeout.md#thresholds-feedback-and-pending-actions). The `board` record links a [proposed measurement](board-instrument-evidence.md#revision-linked-proposed-measurement) without establishing a result.

```json
{
  "interface": {
    "baselineBuild": "paper-enroll-r1",
    "currentBuild": "paper-enroll-r2",
    "scannerId": "toy-record-replay",
    "scannerRevision": "1",
    "scopeId": "enrollment-form",
    "records": [
      {"id":"continue-name","kind":"accessible-name-mismatch","locale":"en","locator":"continue-button","expected":"Continue","observed":"Back"},
      {"id":"save-status","kind":"unannounced-status","locale":"en","locator":"save-message","expected":"Announce the changed save status","observed":"Synthetic report says no announcement"},
      {"id":"consent-copy","kind":"clipped-consent","locale":"fr","locator":"consent-paragraph","expected":"Whole paragraph visible","observed":"Synthetic narrow-width record flags clipped copy"}
    ],
    "devices": ["narrow-touch", "wide-pointer"],
    "browserAt": [{"browser":"Firefox","at":"NVDA"},{"browser":"Safari","at":"VoiceOver"}],
    "manualRetest": null, "browserAutomation": null, "deviceResults": [], "atResults": []
  },
  "adoption": {
    "change":"Paper Desk A switched to condensed headers",
    "anomaly":{"site":"Paper Desk A","locator":"paper-desk-r1-a","missingHeaders":2},
    "comparison":{"site":"Paper Desk B","locator":"paper-desk-r1-b","changed":false,"missingHeaders":0},
    "localRetest":{"site":"Paper Desk A","locator":"paper-desk-r2-a","missingHeaders":0},
    "useScope":"Paper Desk A only",
    "independentEvidence":null
  },
  "cohort": {
    "revision":"paper-cohort-r1",
    "cohort":[
      {"id":"p01","role":"reviewer","outcome":"retained","locator":"roster-p01"},
      {"id":"p02","role":"reviewer","outcome":"retained","locator":"roster-p02"},
      {"id":"p03","role":"reviewer","outcome":"retained","locator":"roster-p03"},
      {"id":"p04","role":"reviewer","outcome":"retained","locator":"roster-p04"},
      {"id":"p05","role":"reviewer","outcome":"retained","locator":"roster-p05"},
      {"id":"p06","role":"reviewer","outcome":"retained","locator":"roster-p06"},
      {"id":"p07","role":"reviewer","outcome":"retained","locator":"roster-p07"},
      {"id":"p08","role":"reviewer","outcome":"retained","locator":"roster-p08"},
      {"id":"p09","role":"reviewer","outcome":"lost","locator":"roster-p09"},
      {"id":"p10","role":"reviewer","outcome":"lost","locator":"roster-p10"},
      {"id":"p11","role":"reviewer","outcome":"lost","locator":"roster-p11"},
      {"id":"p12","role":"reviewer","outcome":"lost","locator":"roster-p12"}
    ],
    "thresholds":{"minRetained":10,"maxLosses":2,"minRoles":{"reviewer":1,"auditor":1},"maxBlockers":0},
    "feedback":[
      {"id":"fb-1","issue":"missing-index","recordedOn":"2031-03-01","severity":"blocker","state":"open"},
      {"id":"fb-2","issue":"missing-index","recordedOn":"2031-03-02","severity":"blocker","state":"open"},
      {"id":"fb-3","issue":"unreadable-label","recordedOn":"2031-03-03","severity":"blocker","state":"open"}
    ],
    "noticeOwner":"fictional-cohort-steward"
  },
  "board": {
    "revision":"class-display-r1",
    "issue":{"id":"overlapping-label","locationId":"grid-b2","revision":"class-display-r1"},
    "layout":{"id":"grid-b2","revision":"class-display-r1"},
    "proposedMeasurement":{"id":"label-clearance","issueId":"overlapping-label","revision":"class-display-r1","corroboration":null}
  }
}
```
