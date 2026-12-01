# research-ethics-and-data-governance references

Worked examples and method guides for the research-ethics-and-data-governance skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="agreement-revision-sharing-hold"></a>

## Agreement revision: sharing hold

This is a fictional, offline example. The agreement excerpts, revision IDs, recipient and review record are invented. This is not legal advice or authorization, and no transfer is performed.

### Compare the exact revisions

| Issue | Agreement `DUA-DEMO@r1` | Agreement `DUA-DEMO@r2` |
| --- | --- | --- |
| Internal analysis | §2(a): “Only the Named Study Team may analyze the study records inside the Restricted Workspace for the stated study.” | §2(a) is unchanged. Keep the same team, workspace and study purpose; do not read the revision as expanding access. |
| External collaboration | §4(b): “Do not share study records with external collaborators unless a separate written amendment names the recipient and permitted use.” The proposed collaboration was unresolved and referred for qualified review, not approved. | §4(b): “An external collaborator may receive only the derived tables listed in Exhibit C, and only for the recipient and purpose listed there, after written institutional approval.” The proposed transfer is of derived tables to `partner-demo` for joint analysis. Exhibit C was not supplied, so the listed tables, recipient and purpose cannot be checked. |

The `review-r1` sharing review is stale for `DUA-DEMO@r2` because §4(b) changed. Keep the external transfer on hold: obtain Exhibit C for `r2` and have the qualified institutional reviewer assess the exact clause, exhibit and proposed transfer and record a revision-specific decision. Neither obtaining the exhibit alone nor the unchanged internal clause clears external sharing. Do not transfer while either requirement remains unresolved.

### Pinned replay input

The [local replay module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-ethics-and-data-governance/scripts/check-agreement-revision-sharing-hold.mjs) accepts only the pinned UTF-8 JSON bytes inside this fence (LF line endings, including the final LF; at most 2 KiB). It produces a comparison and hold record for this example only. It does not read real agreements, resolve missing exhibits, make approval decisions or transfer records.

```json
{
  "agreementId": "DUA-DEMO",
  "prior": {
    "revision": "r1",
    "internal": { "id": "2(a)", "text": "Only the Named Study Team may analyze the study records inside the Restricted Workspace for the stated study." },
    "sharing": { "id": "4(b)", "text": "Do not share study records with external collaborators unless a separate written amendment names the recipient and permitted use." }
  },
  "revised": {
    "revision": "r2",
    "internal": { "id": "2(a)", "text": "Only the Named Study Team may analyze the study records inside the Restricted Workspace for the stated study." },
    "sharing": { "id": "4(b)", "text": "An external collaborator may receive only the derived tables listed in Exhibit C, and only for the recipient and purpose listed there, after written institutional approval." },
    "requiredExhibit": { "id": "Exhibit C", "status": "missing" }
  },
  "priorReview": { "id": "review-r1", "revision": "r1", "externalUse": "unresolved" },
  "proposal": { "recipient": "partner-demo", "use": "joint-analysis", "material": "derived-tables" },
  "qualifiedReviewer": "institutional-data-use-reviewer"
}
```

<a id="deidentification-handoff"></a>

## Synthetic de-identification handoff case

A data steward receives a proposed export with names removed. A summary, generated inside the restricted environment, shows that an exact visit timestamp and a rare category could still identify someone when combined. The export has no approval for its proposed recipients.

Do not release the export. Record the issue without quoting any row, and return the proposal to the steward. Any revised transformation needs a fresh review tied to the exact input, rules, output, recipients, and intended use. Retain linkage keys only in their separately approved environment. A changed recipient list reopens review even when the bytes are unchanged.

This case demonstrates a blocked handoff. It does not implement de-identification, establish legal compliance, or estimate re-identification risk.

<a id="held-access-review-freshness"></a>

## Held access review: synthetic export freshness

This exercise checks a record, not an access system. Use the two invented exports below. Do not obtain live exports, include real identifiers or records, change access, or treat the result as approval or proof that access changed.

### Declare the review context before checking exports

- Authorized export source: `syn-register`. Declared approver: `syn-steward`. Declared independent reviewer: `syn-auditor`.
- Expected current export: `syn-export-b`. Its capture must be at or after `2026-05-02T00:00:00Z` and at or before the assessment time `2026-05-03T00:00:00Z`. The earlier export must predate the cutoff and have a distinct ID. Do not fall back to it if the current export fails.
- Pin the exact bytes of each export independently of the candidate evidence. Each fixture is the compact UTF-8 JSON line between fences plus one LF; the Markdown fences are excluded. A digest binds bytes, not source authenticity or reviewer identity.

The local `checkHeldAccessReview(earlierBytes, laterBytes, context)` helper in [the bundled script](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-ethics-and-data-governance/scripts/check-held-access-review-freshness.mjs) accepts both fixtures as buffers (up to 16 KiB each and 16 entries each for grants and approvals). Use this context:

```js
{
  authorizedSourceId: 'syn-register',
  approverId: 'syn-steward',
  reviewerId: 'syn-auditor',
  currentExportId: 'syn-export-b',
  currentNotBefore: '2026-05-02T00:00:00Z',
  checkedAt: '2026-05-03T00:00:00Z',
  earlierSha256: 'ae98710a71fd5342c2ec81b4a520a38f91234c66ece8413e274360b04d6fe271',
  laterSha256: '44dd4d66ed5155b7e3069badab65d694f3c74b5610ef435d24119a44d4f16cca',
}
```

### Earlier export (stale)

```json
{"version":1,"exportId":"syn-export-a","sourceId":"syn-register","exportedAt":"2026-05-01T12:00:00Z","approvals":[{"grantId":"syn-g2","subjectId":"syn-subject-2","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","approverId":"syn-steward","approvedAt":"2026-04-10T11:00:00Z"},{"grantId":"syn-g3","subjectId":"syn-subject-3","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","approverId":"syn-steward","approvedAt":"2026-04-10T11:00:00Z"}],"grants":[{"grantId":"syn-g1","subjectId":"syn-subject-1","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":null},{"grantId":"syn-g2","subjectId":"syn-subject-2","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":{"revokedBy":"syn-operator","revokedAt":"2026-04-29T12:00:00Z","review":{"reviewerId":"syn-operator","exportId":"syn-export-a","reviewedAt":"2026-05-01T13:00:00Z"}}},{"grantId":"syn-g3","subjectId":"syn-subject-3","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":{"revokedBy":"syn-operator","revokedAt":"2026-04-30T12:00:00Z","review":{"reviewerId":"syn-auditor","exportId":"syn-export-a","reviewedAt":"2026-05-01T13:00:00Z"}}}]}
```

### Later export (current)

```json
{"version":1,"exportId":"syn-export-b","sourceId":"syn-register","exportedAt":"2026-05-02T12:00:00Z","approvals":[{"grantId":"syn-g2","subjectId":"syn-subject-2","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","approverId":"syn-steward","approvedAt":"2026-04-10T11:00:00Z"},{"grantId":"syn-g3","subjectId":"syn-subject-3","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","approverId":"syn-steward","approvedAt":"2026-04-10T11:00:00Z"}],"grants":[{"grantId":"syn-g1","subjectId":"syn-subject-1","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":null},{"grantId":"syn-g2","subjectId":"syn-subject-2","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":{"revokedBy":"syn-operator","revokedAt":"2026-04-29T12:00:00Z","review":{"reviewerId":"syn-operator","exportId":"syn-export-b","reviewedAt":"2026-05-02T13:00:00Z"}}},{"grantId":"syn-g3","subjectId":"syn-subject-3","scopeId":"syn-held","grantedBy":"syn-operator","grantedAt":"2026-04-10T12:00:00Z","revocation":{"revokedBy":"syn-operator","revokedAt":"2026-04-30T12:00:00Z","review":{"reviewerId":"syn-auditor","exportId":"syn-export-b","reviewedAt":"2026-05-02T13:00:00Z"}}}]}
```

### Expected receipt

1. Flag `syn-g1` as an unapproved grant in both exports: approval must match the exact grant tuple, come from the declared approver, and predate or coincide with the grant. A subsequent revocation does not approve the grant.
2. Flag `syn-g2` as self-review in both exports. The reviewer must be declared and distinct from the subject, grantor and revoker. The review annotation accompanies the export: it names that exact export ID and is dated no earlier than its capture and no later than the assessment.
3. Record synthetic revocation evidence only for `syn-g3`, from `syn-export-b` and `syn-auditor`. The independent review of the earlier export remains historical. An omitted grant, an active grant, or a missing review does not establish revocation. The receipt binds accepted evidence to the current export ID and digest; it is not a completion or authorization claim.

<a id="held-dataset-use-authorization"></a>

## Held dataset use authorization

Keep the combined manifest on hold when any required dataset lacks a matching, permitted license disposition. Track that dataset's owner and decision separately; the other owner's permission is not transferable.

This original toy fixture uses two invented CSV rows, two fictional owners, and two proposed runs. The run and claim IDs are placeholders, not executed work or scientific results. The exact pin for each decision includes dataset ID, revision, SHA-256 of its decoded UTF-8 CSV bytes (including the final LF), owner ID, and requested scope ID. `snapshots` select distinct decision records without changing the proposed manifests or their dependencies.

| Snapshot | `solo-plan` and `solo-claim` | `combined-plan`, `combined-claim-a`, and `combined-claim-b` |
| --- | --- | --- |
| `held` (default) | Declared scope matches | Blocked: `license-unresolved`; follow up with `owner-slate` |
| `cleared` | Declared scope matches | Declared scope matches, based on a separate simulated disposition |
| `revoked` | Unchanged | Blocked: `license-revoked`; follow up with `owner-slate` |

From the repository root, run the bundled checker. Omit the snapshot argument for the initial hold, or pass `cleared` or `revoked` to see the other hypothetical outcomes.

```sh
node skills/research-ethics-and-data-governance/scripts/check-held-dataset-use-authorization.mjs held
```

The checker pins the raw JSON block below (LF line endings, including the final LF before the closing fence). It returns exit `0` when all proposed uses match the declared permissions, `1` with a receipt when any proposed run is blocked, and `2` with no receipt if it cannot verify the fixture or the snapshot argument is invalid. A scope match is not permission to act: the checker does not establish identity, validate legal terms, obtain data, run a model, or authorize training. In real work, ask the responsible owner for a recorded decision about the exact revision, bytes, and use; keep dependent runs and claims on hold pending confirmation.

```json
{
  "datasets": [
    {"datasetId":"toy-copper","revision":"v1","ownerId":"owner-copper","sha256":"f92d8a93e51ba335e3b388b772fdb9fd39d50017353040719c85c4ee1727d438","csv":"tile,corners\nsquare,4\n"},
    {"datasetId":"toy-slate","revision":"v1","ownerId":"owner-slate","sha256":"590f265913ec83227a39d2d05958c3ce913db10949a0757dd1704a3be107a38d","csv":"tile,corners\npentagon,5\n"}
  ],
  "decisions": [
    {"decisionId":"copper-permit","datasetId":"toy-copper","revision":"v1","ownerId":"owner-copper","scopeId":"toy-plan-review-v1","sha256":"f92d8a93e51ba335e3b388b772fdb9fd39d50017353040719c85c4ee1727d438","license":"permitted"},
    {"decisionId":"slate-hold","datasetId":"toy-slate","revision":"v1","ownerId":"owner-slate","scopeId":"toy-plan-review-v1","sha256":"590f265913ec83227a39d2d05958c3ce913db10949a0757dd1704a3be107a38d","license":"unresolved"},
    {"decisionId":"slate-permit","datasetId":"toy-slate","revision":"v1","ownerId":"owner-slate","scopeId":"toy-plan-review-v1","sha256":"590f265913ec83227a39d2d05958c3ce913db10949a0757dd1704a3be107a38d","license":"permitted"},
    {"decisionId":"slate-revoke","datasetId":"toy-slate","revision":"v1","ownerId":"owner-slate","scopeId":"toy-plan-review-v1","sha256":"590f265913ec83227a39d2d05958c3ce913db10949a0757dd1704a3be107a38d","license":"revoked"}
  ],
  "snapshots": {
    "held": ["copper-permit","slate-hold"],
    "cleared": ["copper-permit","slate-permit"],
    "revoked": ["copper-permit","slate-revoke"]
  },
  "runs": [
    {"runId":"solo-plan","scopeId":"toy-plan-review-v1","datasets":["toy-copper"],"claims":["solo-claim"]},
    {"runId":"combined-plan","scopeId":"toy-plan-review-v1","datasets":["toy-copper","toy-slate"],"claims":["combined-claim-a","combined-claim-b"]}
  ]
}
```

<a id="held-governance-evidence"></a>

## Held governance evidence

Use these two offline exercises to check what a synthetic governance record supports. Use only invented policy text, identifiers, and grants. The [local checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-ethics-and-data-governance/scripts/check-held-governance-evidence.mjs) does not verify authority, certify compliance, contact a storage service, or change access.

### Trace a changed reporting deadline

Pass two fictional `{ revision, text }` records and one control to `reviewReportingDeadline(prior, revised, control)`:

```js
const prior = { revision: 'syn-r1', text: 'Synthetic policy\nSubmit the incident report within 30 days.\n' };
const revised = { revision: 'syn-r2', text: 'Synthetic policy\nSubmit the incident report within 7 days.\n' };
const control = { id: 'syn-control', mappedTo: { revision: 'syn-r1', start: 17, end: 59 } };
```

Each revision must use the single clause shown, with a deadline of 1–999 days and matching final newline conventions. The two revision IDs must differ and the mapping must point to the entire old clause, not just the deadline. Span offsets are zero-based UTF-16 code units, with an exclusive end. In this example the checker marks `syn-control` stale at `syn-r1` `[17, 59)` and attaches one open review action to `syn-r2` `[17, 58)`. It quotes both clauses and leaves `complianceCertified` false. An open action is not a remapped control.

### Distinguish a public grant from missing inheritance evidence

Use the compact UTF-8 JSON line below plus exactly one LF (exclude the fences) as the `Buffer` passed to `reviewAccessBoundary(bytes, fixtureApproval)`:

```json
{"version":1,"exportId":"syn-export","datasetId":"syn-set","classification":"restricted","grants":[{"grantId":"syn-public-storage","kind":"direct","principal":"public"},{"grantId":"syn-inherited-storage","kind":"inherited","parentId":"syn-parent"}]}
```

Use the independently declared approval for this fictional fixture. Do not compute a replacement pin from candidate bytes that failed verification.

```js
const fixtureApproval = {
  exportId: 'syn-export',
  sha256: 'ddc5a1e9dca126293ef738bf12ab03ee1b5cb2725533128af405062854236310',
};
```

The v1 format accepts up to 8 KiB and 1–16 grants with distinct synthetic grant IDs. It represents only explicit public grants and inherited grants whose parent policies are not exported. It rejects unexpected fields, duplicate keys, and mismatched pins. The pin binds exact fixture bytes, not source authenticity or real authorization.

The receipt marks `syn-public-storage` **exposed** because the supplied row explicitly grants public access. It marks `syn-inherited-storage` **unknown** because the referenced parent policy was not exported. Unknown is not evidence of either public or private access. Neither finding describes live state. Do not supply credentials or make a remote request to resolve the exercise.

### Verify locally

From the repository root, run `node --test test/research-ethics-and-data-governance/scripts/check-held-governance-evidence.test.mjs`. Invalid inputs throw without producing a receipt.

<a id="offline-governance-preflights"></a>

## Offline governance preflights

Run from the checkout root with Node.js 20 or newer:

```sh
node skills/research-ethics-and-data-governance/scripts/check-offline-governance-preflights.mjs
```

The command reads only the two bundled Markdown fixtures. It prints a JSON review receipt; exit 0 means the replay produced a receipt, not that any hold cleared. Exit 2 means the fixture could not be replayed. This is not a live guard, web client, approval system, or evidence of legal compliance. Never supply real records or identifiers to the helpers.

- **Text:** Request and response samples have independently seeded expectations. The receipt reports false blocks and missed blocks separately, by direction, and emits no sample text. A classroom canary stands in for a clinical identifier; this grammar cannot detect real identifiers. Residual checks count direct and indirect canaries separately in body and attachment metadata. Even a clean candidate remains on hold. The receipt's digest binds the exact canonical candidate JSON bytes (compact UTF-8, body first, no trailing LF).
- **Scope:** A processor's retention proposal does not amend the prior scope. A dated fictional rule supplies retention and onward-transfer terms; do not infer terms for an uncertain location. The web plan tests exact fixture paths and counts planned events in rolling, half-open 60-second windows. It makes no requests and collects no data.
- **Agreement:** The [pinned agreement replay](#agreement-revision-sharing-hold) supplies the old and revised sharing clauses, stale review, missing exhibit, and transfer hold. The extension maps supporting and dissenting annotations to exact old clause spans (zero-based UTF-16, end exclusive). It marks those spans stale and leaves the disagreement open on the revised clause.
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

<a id="research-flow-and-governance-handoffs"></a>

## Research governance handoffs

Replay four local checks using invented workshop-registration metadata. From the checkout root:

```sh
node skills/research-ethics-and-data-governance/scripts/check-research-flow-and-governance-handoffs.mjs
```

The command reads only the case below and prints a JSON review record. The [sibling checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-ethics-and-data-governance/scripts/check-research-flow-and-governance-handoffs.mjs) also exports one function per handoff. Inputs describe findings already recorded for this exercise. Use opaque IDs, synthetic timestamps and fictional evidence locators; do not supply real records or read or upload material named by a locator. No output authorizes action, verifies evidence, makes legal or compliance determinations, or changes access.

- **Data flow** (`mapResearchFlow`): map importer edges to the raw holding area and redacted review desk. The redacted export crosses a trust boundary and stays blocked for missing control evidence and owner; the raw edge is documented, not authorized. Controls must cite the map revision.
- **Incident** (`prepareIncidentHandoff`): keep timestamped facts, vendor custody and unknown exposure separate. Assign the escalation role; the notification role is unassigned. The institutional disposition is required, notification is pending and nothing was sent.
- **Privacy** (`preparePrivacyHandoff`): index cited caller-supplied rules and evidence by item, with explicit review authority, remediation owners and deadlines. The deletion exception stays uncertain, verification stays open, and the processor exhibit is missing. The proposed transfer's reviewed inventory does not substitute for missing processor terms. For linkage, escalate the unresolved re-identification risk without reopening the documented mitigated access risk. For missing items, cite the record that documents the gap, not an invented copy of the missing item. A due date is supplied metadata, not a computed legal deadline.
- **Agreement** (`reviewAgreementPackage`): compare supplied excerpts by clause ID and preserve their exact revision, locator and words. The ambiguous onward-sharing annotation, retention clause not found in the supplied inventory, absent active-revision exhibit and omitted subgroup exception produce separate follow-ups for qualified review. Exception codes and ambiguity are supplied by the caller; the checker cannot infer them from prose. The prior revision's annotation does not carry forward and the two reviewers' current disagreement goes to a separate unresolved adjudication record. No referral is sent. The [existing revision-sharing example](#agreement-revision-sharing-hold) also demonstrates the transfer-exhibit hold.

### Fictional case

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

<a id="study-governance-metadata"></a>

## Study governance metadata review

Run the bundled fixture from the checkout root:

```sh
node skills/research-ethics-and-data-governance/scripts/check-study-governance-metadata.mjs
```

The checker reads only this frozen fictional fixture. It emits one review receipt (`1` for open review findings; `2` without a receipt if the input or command is invalid). A fixture digest pins the JSON text after newline normalization; it does not authenticate the referenced records. Use the receipt to route work, not to establish compliance, approval, access, or release. No live sources, raw records, images, media, or transfer actions are used.

- **AI use:** Preserve the supplied provision reference, date and obligation note by scenario. Keep the research-only prototype separate from deployment, even when they share a model. Operator evidence belongs to its scenario, not to the model in general. Refer open actor, user scope or classification questions to counsel; the fictional provision is not a legal source for real decisions.
- **Observation provenance:** Record frozen export and filters; preserve quality and license metadata even for excluded records. Do not reconstruct or emit coordinates for obscured records. A restricted photo is omitted, not downloaded. Reporting coverage is not a determination of species absence.
- **Animal welfare:** Record an administrative alternatives rationale and welfare reviewer, with replacement, reduction and refinement notes for discussion. Missing items remain open. No procedures or approvals are included.
- **Dataset controls and residual risk:** Trace high-severity missing control evidence through exact dataset revision and each project's proposed run. A control cited in one project is not inherited by another. Link each risk to its rule, test evidence, owner and retest trigger; an approved recipient list does not override a failed review. For a separate revocation replay, use the [held dataset use authorization](#held-dataset-use-authorization) checker with the `revoked` snapshot.
- **Medical image release:** This packet does not inspect native image files, labels, private tags or geometry. Keep image release open for actual inspection by the responsible steward; metadata alone is not evidence of image findings.

```json
{
  "fixtureId": "toy-governance-v1",
  "ai": {
    "provisions": [{"id":"training-policy-7","source":"fictional training policy §7 rev. 2","date":"2026-04-10","obligation":"Document who operates the proposed classroom service and who would use it."}],
    "scenarios": [
      {"id":"prototype","mode":"research-only","model":"toy-indexer","classification":"unresolved","operator":"workshop-team","actorRole":null,"users":"exercise authors","evidence":["prototype-notes-v1"],"provisionIds":["training-policy-7"]},
      {"id":"district-plan","mode":"deployment","model":"toy-indexer","classification":"unresolved","operator":"district-office","actorRole":null,"users":null,"evidence":["district-plan-v2"],"provisionIds":["training-policy-7"]},
      {"id":"library-plan","mode":"deployment","model":"toy-indexer","classification":"unresolved","operator":"library-office","actorRole":"proposed operator","users":"workshop facilitators","evidence":["library-plan-v1"],"provisionIds":["training-policy-7"]},
      {"id":"unassigned-plan","mode":"deployment","model":"toy-indexer","classification":"unresolved","operator":null,"actorRole":null,"users":"museum educators","evidence":["unassigned-plan-v1"],"provisionIds":["training-policy-7"]}
    ]
  },
  "observations": {
    "export":"toy-observation-export-v2",
    "filters":{"region":"practice-grid","start":"2026-04-01","end":"2026-04-30","quality":"research-grade"},
    "reportingEffort":"Incomplete voluntary reporting; no uniform survey effort recorded.",
    "records":[
      {"id":"card-a","quality":"research-grade","license":"toy-open-record","location":{"visibility":"obscured","region":"practice-grid","coordinates":[11,22]},"photo":{"ref":"restricted-photo-a","license":"toy-no-redistribution","redistributable":false}},
      {"id":"card-b","quality":"casual","license":"toy-open-record","location":{"visibility":"open","region":"practice-grid","coordinates":[33,44]},"photo":null}
    ]
  },
  "welfare":{"proposal":"classroom-welfare-drafting-exercise-v1","alternativesRationale":null,"welfareReviewer":null,"replacement":"Discuss use of archival teaching material.","reduction":null,"refinement":null},
  "datasets": {
    "sources":[{"id":"toy-lesson-index","revision":"v2","owner":"curriculum-steward"}],
    "controls":[
      {"id":"index-scope-a","datasetId":"toy-lesson-index","revision":"v2","project":"exercise-a","severity":"high","status":"missing","rule":"training-register-v1#scope","evidence":null},
      {"id":"index-scope-b","datasetId":"toy-lesson-index","revision":"v2","project":"exercise-b","severity":"high","status":"recorded","rule":"training-register-v1#scope","evidence":"toy-scope-note-v1"}
    ],
    "runs":[
      {"id":"exercise-a-plan","project":"exercise-a","inputs":[{"id":"toy-lesson-index","revision":"v2"}]},
      {"id":"exercise-b-plan","project":"exercise-b","inputs":[{"id":"toy-lesson-index","revision":"v2"}]}
    ]
  },
  "risks":[
    {"id":"recipient-scope","owner":"access-steward","rule":"training-access-rule-v1#independent-review","control":"recipient-list-check","recipientListDisposition":"approved-in-fixture","test":{"evidence":"toy-access-review-v2","result":"failed"},"retestTrigger":"New independent review of the exact list revision"},
    {"id":"measurement-drift","owner":"exercise-coordinator","rule":"training-measurement-plan-v2#drift","control":"pilot-drift-check","test":{"evidence":"toy-pilot-notes-v1","result":"inconclusive"},"retestTrigger":"Repeat pilot when the rubric revision is frozen"}
  ]
}
```

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Study governance metadata review](#study-governance-metadata)
- [Offline governance preflights](#offline-governance-preflights)
- [Research governance handoffs](#research-flow-and-governance-handoffs)
- [Synthetic governance review receipts](#versioned-governance-receipt-envelope)

<a id="versioned-governance-receipt-envelope"></a>

## Synthetic governance review receipts

The research ethics and data governance owner already records the authority, scope and decision for a declared revision. Its handoff guidance already reserves release decisions for a steward. This companion checks six gaps not addressed by that scope check: screening a fixture note, comparing safety-sheet metadata, reopening system reviews, assembling a versioned ethics draft, reconciling a narrative's source claims, and routing unresolved privacy items.

Run from the checkout root in PowerShell:

```powershell
'{"version":1,"kind":"sensitive-note","input":{"candidateId":"syn-note-a","revision":"syn-r2","note":"Try reader@example.example at 09:40 [cohort:map-club]. An unrelated 09:41 mark is present."}}' | node skills/research-ethics-and-data-governance/scripts/check-versioned-governance-receipt-envelope.mjs
```

The command reads one compact UTF-8 JSON object (`JSON.stringify` format, optional final newline, max 64 KiB). The envelope is `{version:1, kind, input}`. It prints one fictional-review receipt and exits 0 even if the receipt has holds; malformed input exits 2 with no receipt and a generic error. The module also exports each reviewer. Do not submit live notes, credentials, patient or participant records, linkage keys, or real approvals. Use `syn-` tokens for IDs and revisions; source locators are `{document, revision, clause}` and refer to fixture records only.

| `kind` | Input and interpretation |
| --- | --- |
| `sensitive-note` | `{candidateId, revision, note}`. Looks for fictional `.example` email tokens and a valid `HH:MM` immediately followed by `[cohort:label]`. A time alone is not a match. Receipts contain category, zero-based end-exclusive UTF-16 spans and candidate ID/revision plus a SHA-256 of the note's UTF-16LE code units, but no matching text. Use spans to review the exact candidate in the fixture's own context. Even zero findings leaves the release hold in place. This is not a de-identification detector for live material. |
| `safety-sheets` | `{inventory, sheets}`. Each row has `id`, opaque `group` and `source`; sheet rows add `revision` (possibly null). Pair by ID, flag missing metadata and conflicting labels, and refer to an authorized safety reviewer. Do not infer compatibility or storage directions from either label. |
| `impact-register` | `{systems, proposals}`. System rows carry `id`, `owner`, `revision`, `assessedScope`, `disposition`, `reviewedOn` and `decisionSource`. Proposals carry `id`, `baseRevision`, `revision` and `proposedScope`. Scopes carry `use`, `groups` and `controls` (`{group,control,source}` rows); each group needs a linked control. Changing scope reopens only the affected system and records a pending decision on its proposed revision with the existing owner. Keep historical dispositions separate. |
| `ethics-packet` | `{protocol, materials, requiredForms, institutional, previousCompleteness, approvalStatus, checkedOn}`. Assemble and locate the `dataFlow`, `burden` and `analysis` draft sections under `protocol.sections`; each has a `summary` and `source`. Use a `protocol.revision` and its clause rows `{kind,material,value,source}`. Each material `{kind,form,statements,source}` is a consent, recruitment or notice draft; its structured statements bind by protocol clause ID via `{clause,value,source}`. Supply the currently required institutional form for each relevant kind via `{kind,revision,source}`. Review the actual materials outside the tool before deriving the structured values; the tool does not interpret wording. |
| `safety-narrative` | `{caseId, onset, seriousness, attributions}`. `onset` is a locator or null, `seriousness` is `{classification,source}` and each attribution is `{claim,source}`. Classifications and claims are synthetic tokens, not a clinical coding system. Preserve both source claims if they conflict. Report the source's seriousness separately and defer causality and sign-off to qualified review. |
| `privacy-handoffs` | `{checkedOn,routes,items}`. Supply owner tokens for `rights`, `linkage`, and `processor`. Each item `{id,kind,state,dueOn,residualRisk,evidence}` carries a source locator list and an administrative due date; no legal timeline is inferred. Rights states: `unverified` or `unresolved`; linkage: `proposed` or `high-risk`; processor: `exception-uncertain`. Return an open institutional handoff, never carry out a deletion or linkage. |

### Versioned packet checks

- Use synthetic codes for `withdrawal` and `processor`, the tiers `minor` / `moderate` / `substantial` for `risk`, days for `retention`, and inclusive integer `[min,max]` for `age`. For `benefit` use `none-promised`, `possible`, `implied` or `guaranteed`; for `recruiter` use `independent`, `grader` or `supervisor`. Explicitly record any implicit promise or dual role when preparing fixture inputs.
- Supply `institutional.retentionRule` as `{days,source}` or null. Use its exact source to check retention statements, and leave a missing rule pending. Supply `institutional.review` as `{dueOn,owner,source}` or null; the fixture review window is 30 calendar days inclusive, not an institutional rule. All dates are `YYYY-MM-DD`.
- Provide `previousCompleteness` as `{protocolRevision,source}` or null. A protocol revision change invalidates that completeness record, not the separately supplied `approvalStatus` (`absent`, `pending`, `recorded-approved`, `recorded-exempt`). The receipt neither verifies nor carries forward real approval. Review the located missing/stale forms and clause differences with the supplied protocol, drafts and local rule. The draft stays internal and collection stays blocked regardless of script exit code.

Coverage is limited to supplied metadata and configured rules. A missing source is a gap, not evidence of absence. This workflow does not certify compliance, grant approval or exemption, perform transfers, or substitute for human review.
