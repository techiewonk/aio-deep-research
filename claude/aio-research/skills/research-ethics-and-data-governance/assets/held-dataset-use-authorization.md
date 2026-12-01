# Held dataset use authorization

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
