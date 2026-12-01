# Research governance handoffs

Replay four local checks using invented workshop-registration metadata. From the checkout root:

```sh
node skills/research-ethics-and-data-governance/scripts/check-research-flow-and-governance-handoffs.mjs
```

The command reads only the case below and prints a JSON review record. The [sibling checker](../scripts/check-research-flow-and-governance-handoffs.mjs) also exports one function per handoff. Inputs describe findings already recorded for this exercise. Use opaque IDs, synthetic timestamps and fictional evidence locators; do not supply real records or read or upload material named by a locator. No output authorizes action, verifies evidence, makes legal or compliance determinations, or changes access.

- **Data flow** (`mapResearchFlow`): map importer edges to the raw holding area and redacted review desk. The redacted export crosses a trust boundary and stays blocked for missing control evidence and owner; the raw edge is documented, not authorized. Controls must cite the map revision.
- **Incident** (`prepareIncidentHandoff`): keep timestamped facts, vendor custody and unknown exposure separate. Assign the escalation role; the notification role is unassigned. The institutional disposition is required, notification is pending and nothing was sent.
- **Privacy** (`preparePrivacyHandoff`): index cited caller-supplied rules and evidence by item, with explicit review authority, remediation owners and deadlines. The deletion exception stays uncertain, verification stays open, and the processor exhibit is missing. The proposed transfer's reviewed inventory does not substitute for missing processor terms. For linkage, escalate the unresolved re-identification risk without reopening the documented mitigated access risk. For missing items, cite the record that documents the gap, not an invented copy of the missing item. A due date is supplied metadata, not a computed legal deadline.
- **Agreement** (`reviewAgreementPackage`): compare supplied excerpts by clause ID and preserve their exact revision, locator and words. The ambiguous onward-sharing annotation, retention clause not found in the supplied inventory, absent active-revision exhibit and omitted subgroup exception produce separate follow-ups for qualified review. Exception codes and ambiguity are supplied by the caller; the checker cannot infer them from prose. The prior revision's annotation does not carry forward and the two reviewers' current disagreement goes to a separate unresolved adjudication record. No referral is sent. The [existing revision-sharing example](agreement-revision-sharing-hold.md) also demonstrates the transfer-exhibit hold.

## Fictional case

```json
{
  "flow": {
    "revision": "syn-map-r3",
    "nodes": [
      { "id": "importer", "kind": "importer", "boundary": "workshop-restricted", "anchor": { "source": "syn-checkout", "revision": "syn-map-r3", "locator": "demo/importer#read-registration" } },
      { "id": "raw-hold", "kind": "raw", "boundary": "workshop-restricted", "anchor": { "source": "syn-checkout", "revision": "syn-map-r3", "locator": "demo/importer#route-raw" } },
      { "id": "redacted-desk", "kind": "redacted", "boundary": "workshop-review", "anchor": { "source": "syn-checkout", "revision": "syn-map-r3", "locator": "demo/importer#route-redacted" } }
    ],
    "edges": [
      { "id": "raw-route", "from": "importer", "to": "raw-hold", "owner": "records-steward", "control": { "source": "syn-checkout", "revision": "syn-map-r3", "locator": "demo/controls#restricted-hold" } },
      { "id": "redacted-export", "from": "importer", "to": "redacted-desk", "owner": null, "control": null }
    ]
  },
  "incident": {
    "exportId": "syn-workshop-export",
    "severity": "triage-pending",
    "timeline": [
      { "id": "reported", "at": "2031-02-01T09:25:00Z", "fact": "The training records desk logged a mistaken grant.", "evidence": { "source": "syn-ticket", "revision": "r1", "locator": "event-2" } },
      { "id": "granted", "at": "2031-02-01T09:00:00Z", "fact": "An access grant for the vendor-held workshop export was recorded in error.", "evidence": { "source": "syn-grant-log", "revision": "r2", "locator": "entry-18" } }
    ],
    "custody": [
      { "holder": "syn-workshop-vendor", "at": "2031-02-01T09:25:00Z", "evidence": { "source": "syn-custody-note", "revision": "r1", "locator": "holder-at-report" } }
    ],
    "unknowns": [
      { "id": "download-status", "issue": "Whether the mistaken grant was used to download the export is unknown.", "evidence": { "source": "syn-ticket", "revision": "r1", "locator": "download-status" } },
      { "id": "exposure-scope", "issue": "The scope of any exposure is not established.", "evidence": { "source": "syn-ticket", "revision": "r1", "locator": "exposure-scope" } }
    ],
    "escalationOwner": "training-records-steward",
    "notificationOwner": null,
    "institutionalAuthority": "institutional-privacy-office"
  },
  "privacy": [
    {
      "id": "syn-deletion", "activity": "deletion-request", "authority": "institutional-privacy-office",
      "owner": "rights-coordinator", "dueAt": "2031-02-10T17:00:00Z", "processor": "syn-workshop-vendor",
      "rules": [
        { "id": "rights-rule", "evidence": { "source": "syn-workshop-policy", "revision": "r4", "locator": "section-3" } },
        { "id": "processor-rule", "evidence": { "source": "syn-workshop-policy", "revision": "r4", "locator": "section-4" } }
      ],
      "items": [
        { "id": "verification", "kind": "verification", "state": "open", "owner": "rights-coordinator", "dueAt": "2031-02-04T17:00:00Z", "ruleIds": ["rights-rule"], "evidence": { "source": "syn-request-log", "revision": "r1", "locator": "verification-pending" } },
        { "id": "exception", "kind": "retention-exception", "state": "uncertain", "owner": "retention-steward", "dueAt": "2031-02-08T17:00:00Z", "ruleIds": ["rights-rule", "processor-rule"], "evidence": { "source": "syn-request-log", "revision": "r1", "locator": "exception-question" } },
        { "id": "exhibit", "kind": "processor-exhibit", "state": "missing", "owner": "vendor-liaison", "dueAt": "2031-02-06T17:00:00Z", "ruleIds": ["processor-rule"], "evidence": { "source": "syn-attachment-index", "revision": "r2", "locator": "exhibit-not-listed" } }
      ]
    },
    {
      "id": "syn-transfer", "activity": "transfer-review", "authority": "institutional-privacy-office",
      "owner": "transfer-steward", "dueAt": "2031-02-11T17:00:00Z", "processor": "syn-workshop-vendor",
      "rules": [ { "id": "processor-rule", "evidence": { "source": "syn-workshop-policy", "revision": "r4", "locator": "section-4" } } ],
      "items": [
        { "id": "inventory", "kind": "inventory", "state": "current", "owner": "transfer-steward", "dueAt": "2031-02-06T17:00:00Z", "ruleIds": ["processor-rule"], "evidence": { "source": "syn-transfer-inventory", "revision": "r3", "locator": "reviewed-summary" } },
        { "id": "terms", "kind": "processor-terms", "state": "missing", "owner": "vendor-liaison", "dueAt": "2031-02-09T17:00:00Z", "ruleIds": ["processor-rule"], "evidence": { "source": "syn-attachment-index", "revision": "r2", "locator": "terms-not-listed" } }
      ]
    },
    {
      "id": "syn-linkage", "activity": "linkage-review", "authority": "institutional-privacy-office",
      "owner": "linkage-steward", "dueAt": "2031-02-12T17:00:00Z", "processor": null,
      "rules": [ { "id": "linkage-rule", "evidence": { "source": "syn-workshop-policy", "revision": "r4", "locator": "section-5" } } ],
      "items": [
        { "id": "access", "kind": "access-risk", "state": "mitigated", "owner": "linkage-steward", "dueAt": "2031-02-09T17:00:00Z", "ruleIds": ["linkage-rule"], "evidence": { "source": "syn-linkage-controls", "revision": "r2", "locator": "review-5#access-control" } },
        { "id": "residual", "kind": "reidentification-risk", "state": "unresolved", "owner": "privacy-liaison", "dueAt": "2031-02-10T17:00:00Z", "ruleIds": ["linkage-rule"], "evidence": { "source": "syn-linkage-controls", "revision": "r2", "locator": "review-5#residual-control-gap" } }
      ]
    }
  ],
  "agreement": {
    "id": "syn-workshop-agreement", "activeRevision": "r2", "priorRevision": "r1",
    "expectedClauses": ["reuse", "sharing", "retention"], "suppliedExhibits": [], "qualifiedReviewer": "institutional-agreement-reviewer",
    "revisions": [
      { "id": "r1", "clauses": [ { "id": "sharing", "locator": "section-3(b)", "text": "No workshop summaries may be passed onward.", "ambiguous": false, "exceptions": [], "exhibits": [] } ] },
      { "id": "r2", "clauses": [
        { "id": "reuse", "locator": "section-2(a)", "text": "The training team may reuse workshop summaries internally except those for the guest cohort.", "ambiguous": false, "exceptions": ["guest-cohort"], "exhibits": [] },
        { "id": "sharing", "locator": "section-3(b)", "text": "Workshop summaries may be passed to suitable groups as described in Exhibit W.", "ambiguous": true, "exceptions": [], "exhibits": ["exhibit-w"] }
      ] }
    ],
    "paraphrases": [ { "clauseId": "reuse", "text": "The training team may reuse workshop summaries internally.", "exceptions": [] } ],
    "annotations": [
      { "id": "historic-note", "reviewer": "reviewer-a", "revision": "r1", "clauseId": "sharing", "position": "prohibited" },
      { "id": "current-note-a", "reviewer": "reviewer-a", "revision": "r2", "clauseId": "sharing", "position": "scope-unclear" },
      { "id": "current-note-b", "reviewer": "reviewer-b", "revision": "r2", "clauseId": "sharing", "position": "refer-to-exhibit" }
    ]
  }
}
```
