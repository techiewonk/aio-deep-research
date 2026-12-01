# Agreement revision: sharing hold

This is a fictional, offline example. The agreement excerpts, revision IDs, recipient and review record are invented. This is not legal advice or authorization, and no transfer is performed.

## Compare the exact revisions

| Issue | Agreement `DUA-DEMO@r1` | Agreement `DUA-DEMO@r2` |
| --- | --- | --- |
| Internal analysis | §2(a): “Only the Named Study Team may analyze the study records inside the Restricted Workspace for the stated study.” | §2(a) is unchanged. Keep the same team, workspace and study purpose; do not read the revision as expanding access. |
| External collaboration | §4(b): “Do not share study records with external collaborators unless a separate written amendment names the recipient and permitted use.” The proposed collaboration was unresolved and referred for qualified review, not approved. | §4(b): “An external collaborator may receive only the derived tables listed in Exhibit C, and only for the recipient and purpose listed there, after written institutional approval.” The proposed transfer is of derived tables to `partner-demo` for joint analysis. Exhibit C was not supplied, so the listed tables, recipient and purpose cannot be checked. |

The `review-r1` sharing review is stale for `DUA-DEMO@r2` because §4(b) changed. Keep the external transfer on hold: obtain Exhibit C for `r2` and have the qualified institutional reviewer assess the exact clause, exhibit and proposed transfer and record a revision-specific decision. Neither obtaining the exhibit alone nor the unchanged internal clause clears external sharing. Do not transfer while either requirement remains unresolved.

## Pinned replay input

The [local replay module](../scripts/check-agreement-revision-sharing-hold.mjs) accepts only the pinned UTF-8 JSON bytes inside this fence (LF line endings, including the final LF; at most 2 KiB). It produces a comparison and hold record for this example only. It does not read real agreements, resolve missing exhibits, make approval decisions or transfer records.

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
