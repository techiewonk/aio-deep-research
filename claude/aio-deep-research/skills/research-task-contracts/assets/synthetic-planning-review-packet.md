# Synthetic task-contract review packet

Use this locked example to compare owner intent, checkout and return facts, and
revision-bound receipts. All identities, paths, decisions, and artifact contents
are fictional. Compare the structured facts; do not infer authority from a plan,
inspect a host, execute a command, or dispatch work. A suitable checkout is
review-only; approval records and byte matches do not release anything.

```json
{
  "schemaVersion": 1,
  "intent": {
    "owner": "scope-owner",
    "inputs": ["synthetic-counts-v1"],
    "planId": "toy-plan",
    "note": {"author":"scope-owner","origin":"owner-note","population":["site-a"],"writePaths":[],"deliverables":["counts-summary"]},
    "restatements": [
      {"author":"reviewer-a","origin":"interview","deliverable":"counts-summary","population":["site-a"]},
      {"author":"reviewer-b","origin":"survey","deliverable":"counts-summary","population":["site-a","site-b"]}
    ]
  },
  "handoff": {
    "expected": {"repo":"toy-research","base":"A","writePaths":["analysis/counts.txt"]},
    "workspace": {"repo":"toy-research","base":"A","isolated":true,"clean":true},
    "returnedDiff": [
      {"path":"analysis/counts.txt","before":"total=0","after":"total=2"},
      {"path":"config/unrelated.json","before":"{\"theme\":\"light\"}","after":"{\"theme\":\"dark\"}"}
    ]
  },
  "lockedTemplate": {
    "id": "toy-counts-v1",
    "units": [
      {"key":"instrument","owner":"method-owner","scope":"site-a counts","acceptance":"Record column count","artifact":"toy-protocol: two columns\n"},
      {"key":"appraisal","owner":"appraisal-owner","scope":"source inventory","acceptance":"Record inventory size","artifact":"toy-inventory: one source\n"}
    ]
  },
  "amendment": {"key":"instrument","scope":"site-a counts and labels","artifact":"toy-protocol: three columns\n"}
}
```

Review contract conformance against the declared inputs and receipt before
comparing scope against the owner note. Keep independent restatements as separate
observations and send any population discrepancy to the owner. A plan's own
restatement is not independent owner evidence for an added deliverable.

Preflight compares repository and base separately, then requires clean isolation.
Returned path facts are checked against the exact allowlist; an unrelated path
holds acceptance of the entire return.

Instantiate IDs from the template ID and unit key, preserving each named
acceptance obligation. Bind each receipt to the responsible owner, exact unit
revision, and artifact bytes. On amendment, retain old receipts as history and
compare them to the revised units. Reopen review only where the binding changed;
current bytes without a current approved receipt leave the next batch blocked.
