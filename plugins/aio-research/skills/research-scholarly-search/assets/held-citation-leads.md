# Check a held citation handoff

Use this offline check after recording citation-chasing routes and reviewing a local bibliography worklist. It checks whether the declared citation keys, record IDs, and versions reconcile to a local BibTeX round-trip receipt. Even a complete handoff leaves every lead **held** and scientific support **not assessed**.

## Record both routes

In this synthetic version 1 ledger, two different routes end at one held candidate. Retain both route records, even when the bibliography reconciles their source IDs to one citation key.

```json
{
  "schemaVersion": 1,
  "routes": [
    { "routeId": "r1", "direction": "backward", "seedId": "seed-a", "seedRevision": "v1", "sourceId": "lead-a", "citationKey": "SyntheticHold", "version": "final" },
    { "routeId": "r2", "direction": "forward", "seedId": "seed-b", "seedRevision": "v2", "sourceId": "lead-b", "citationKey": "SyntheticHold", "version": "final" }
  ]
}
```

`seedRevision` identifies the declared seed snapshot; the checker does not independently verify seeds or citation edges. `sourceId` is the candidate record ID in the reviewed worklist. `version` must match both the route's source record and the record retained for that exact citation key. Use distinct route IDs; relabeling an otherwise identical declaration does not create another route.

## Check the pinned files

Run the local bibliography `round-trip` check on a reviewed worklist and the candidate BibTeX export. Save its JSON output as the receipt (including a mismatch receipt, if produced). Keep the input files unchanged and use the lowercase SHA-256 of each file's **exact bytes**, from your reviewed snapshots. The receipt must name the same worklist and export pins supplied to the checker. A receipt documents local comparison, not external verification or authenticity; use one produced by your own local check.

From the project root, substitute the four recorded digests for the placeholders:

```text
node skills/research-scholarly-search/scripts/check-held-citation-leads.mjs ledger.json LEDGER_SHA256 worklist.json WORKLIST_SHA256 export.bib BIBTEX_SHA256 receipt.json RECEIPT_SHA256
```

- **Exit 0, `complete`:** The declared routes reconcile, and the export matches its reviewed worklist. No lead is promoted.
- **Exit 1, `blocked`:** A reconciliation or round-trip finding remains. For example, removing `SyntheticHold` yields `bibtex-record-missing`; leaving the key in place but changing its version from `final` to `draft` yields `bibtex-field-changed` on `version`.
- **Exit 2:** An input is unreadable, has a stale pin, or violates the input contract. Files must be regular local files of at most 1 MiB. Duplicate JSON members and duplicate or case-colliding receipt keys are rejected.

This checker does not search, access providers, edit input files or manuscripts, or determine whether the bibliography is exhaustive. It consumes a round-trip receipt rather than diagnosing BibTeX syntax itself. Separate malformed-brace versus duplicate-BibTeX-key repair reporting, and a demonstrated unresolved DOI/version conflict with originals unchanged, are outside this check.
