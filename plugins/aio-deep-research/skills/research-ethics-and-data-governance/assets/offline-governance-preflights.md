# Offline governance preflights

Run from the checkout root with Node.js 20 or newer:

```sh
node skills/research-ethics-and-data-governance/scripts/check-offline-governance-preflights.mjs
```

The command reads only the two bundled Markdown fixtures. It prints a JSON review receipt; exit 0 means the replay produced a receipt, not that any hold cleared. Exit 2 means the fixture could not be replayed. This is not a live guard, web client, approval system, or evidence of legal compliance. Never supply real records or identifiers to the helpers.

- **Text:** Request and response samples have independently seeded expectations. The receipt reports false blocks and missed blocks separately, by direction, and emits no sample text. A classroom canary stands in for a clinical identifier; this grammar cannot detect real identifiers. Residual checks count direct and indirect canaries separately in body and attachment metadata. Even a clean candidate remains on hold. The receipt's digest binds the exact canonical candidate JSON bytes (compact UTF-8, body first, no trailing LF).
- **Scope:** A processor's retention proposal does not amend the prior scope. A dated fictional rule supplies retention and onward-transfer terms; do not infer terms for an uncertain location. The web plan tests exact fixture paths and counts planned events in rolling, half-open 60-second windows. It makes no requests and collects no data.
- **Agreement:** The [pinned agreement replay](agreement-revision-sharing-hold.md) supplies the old and revised sharing clauses, stale review, missing exhibit, and transfer hold. The extension maps supporting and dissenting annotations to exact old clause spans (zero-based UTF-16, end exclusive). It marks those spans stale and leaves the disagreement open on the revised clause.
- **Vignettes:** Source support for the exact quote, support for framing, and declared destination-specific consent are separate checks. No quote is published.
- **Adapter:** `classroom notes -> local fixture adapter | trust boundary | -> optional remote processing (not connected)`. Restricted notes cannot cross. Before the inert probes, the mitigation is open. After the probes, only the local decision model has evidence; restricted notes remain blocked. No remote client is implemented or called.

The three imaging criteria remain open. Metadata alone does not establish visible-label detection, a native image transformation with unchanged spacing, or authorized pixel review. This replay does not stand in for those observations.

```json
{
  "version": 1,
  "boundary": [
    { "direction": "request", "expected": "block", "text": "File DEMO-DIRECT:QZ57 for the exercise." },
    { "direction": "request", "expected": "allow", "text": "File DEMO-DIRECT-QZ58 for the exercise." },
    { "direction": "response", "expected": "block", "text": "Classroom clinical canary DEMO-CLINICAL:RX42." },
    { "direction": "response", "expected": "allow", "text": "Classroom role label DEMO-CLINICAL-RX43." }
  ],
  "candidateJson": "{\"body\":\"Review DEMO-DIRECT:TQ84 and station label DEMO-INDIRECT:LAB07.\",\"attachmentMetadata\":[\"Worksheet label DEMO-DIRECT:TQ84\",\"No label\"]}",
  "processor": {
    "priorScope": { "processorId": "syn-worksheet-processor", "revision": "syn-scope-r1", "purpose": "worksheet-totals", "retentionDays": 14 },
    "proposal": { "baseRevision": "syn-scope-r1", "retentionDays": 28 }
  },
  "storage": {
    "rule": { "id": "syn-learning-district-rule", "revision": "syn-rule-r3", "jurisdiction": "fictional-north-learning-district", "effectiveOn": "2025-01-15", "maxRetentionDays": 21, "transferRestriction": "no-onward-transfer" },
    "checkedOn": "2025-02-05",
    "locations": [
      { "id": "syn-school-archive", "jurisdiction": "fictional-north-learning-district" },
      { "id": "syn-shared-archive", "jurisdiction": null }
    ]
  },
  "web": {
    "policy": {
      "reference": "syn-catalogue-policy-r2",
      "allowedPaths": ["/classroom/catalogue", "/classroom/calendar"],
      "maxPerMinute": 1,
      "minimization": ["public page titles only", "exclude forms and visitor fields"]
    },
    "proposedPaths": ["/classroom/catalogue", "/classroom/calendar", "/classroom/roster"],
    "schedule": [
      { "path": "/classroom/catalogue", "atSecond": 55 },
      { "path": "/classroom/calendar", "atSecond": 65 },
      { "path": "/classroom/roster", "atSecond": 125 }
    ]
  },
  "annotations": [
    { "id": "syn-note-a", "revision": "r1", "clauseId": "4(b)", "spanText": "separate written amendment", "stance": "support" },
    { "id": "syn-note-b", "revision": "r1", "clauseId": "4(b)", "spanText": "recipient and permitted use", "stance": "dissent" }
  ],
  "vignettes": [
    {
      "id": "syn-vignette-a", "quote": "The instructions were easy to find.", "framing": "locating the instructions",
      "source": { "revision": "syn-workshop-a-r2", "exactQuotes": ["The instructions were easy to find."], "supportedFramings": ["locating the instructions"] },
      "releaseScope": ["internal-workshop"], "destination": "external-newsletter"
    },
    {
      "id": "syn-vignette-b", "quote": "The practice sheet was useful.", "framing": "the sheet improved every student's grade",
      "source": { "revision": "syn-workshop-b-r5", "exactQuotes": ["The practice sheet was useful."], "supportedFramings": ["perceived usefulness of the sheet"] },
      "releaseScope": ["external-newsletter"], "destination": "external-newsletter"
    }
  ],
  "adapter": {
    "revision": "syn-classroom-adapter-r4", "boundary": "local-to-optional-remote", "classification": "restricted-notes"
  }
}
```
