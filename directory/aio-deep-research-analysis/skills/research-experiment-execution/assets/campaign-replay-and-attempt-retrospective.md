# Campaign replay and attempt retrospective

Use these synthetic sorting trials to rehearse a resume and a review without launching anything. The bundled `../scripts/check-campaign-and-attempt-retrospective.mjs` exports `replayCampaign(plan, additions, checkpoint?)` and `reviewAttempts(receipts, cause, prevention)` for local Node.js use. Both consume held JSON records; neither verifies provenance, starts work, or authorizes another run.

## Bounded campaign

Freeze the cap, configuration tokens, comparison key, and higher-is-better planning scores. Replay `first`, then pass its returned checkpoint and `resume` back with the original plan. Save the checkpoint in the trusted study record: it binds the normalized plan and carries forward prior captures but does not authenticate them. Retain the first disposition for each configuration; a later equivalent configuration must point to it as a duplicate. Duplicates, infeasible candidates, and pruned candidates do not launch; both failed and completed launches spend a slot. A completion records a feasible run, but it ranks only when its comparison key matches the plan. Planning scores do not count as measurements. Ties are ordered by candidate ID.

```json campaign
{
  "plan": {
    "schemaVersion": 1,
    "id": "sort-campaign",
    "cap": 4,
    "comparison": "toy-list-v1",
    "candidates": [
      {"id":"pruned", "settings":{"order":"up","chunk":"64"}, "plannedScore":100},
      {"id":"sort-a", "settings":{"order":"up","chunk":"4"}, "plannedScore":80},
      {"id":"duplicate", "settings":{"chunk":"4","order":"up"}, "plannedScore":79},
      {"id":"infeasible", "settings":{"order":"up","chunk":"0"}, "plannedScore":78},
      {"id":"failed", "settings":{"order":"up","chunk":"8"}, "plannedScore":77},
      {"id":"noncomparable", "settings":{"order":"up","chunk":"16"}, "plannedScore":76},
      {"id":"sort-b", "settings":{"order":"up","chunk":"2"}, "plannedScore":50},
      {"id":"extra", "settings":{"order":"up","chunk":"3"}, "plannedScore":49}
    ]
  },
  "first": [
    {"id":"pruned", "status":"pruned", "reason":"Redundant pilot at this chunk size."},
    {"id":"sort-a", "status":"completed", "comparison":"toy-list-v1", "observedScore":5},
    {"id":"infeasible", "status":"infeasible", "reason":"Chunk size must be positive."}
  ],
  "resume": [
    {"id":"duplicate", "status":"duplicate", "duplicateOf":"sort-a"},
    {"id":"failed", "status":"failed", "reason":"Input fixture was absent at launch."},
    {"id":"noncomparable", "status":"completed", "comparison":"toy-list-v2", "observedScore":95},
    {"id":"sort-b", "status":"completed", "comparison":"toy-list-v1", "observedScore":7}
  ]
}
```

## Attempt review

Link each observation to a held receipt ID and its affected claims. Record what a safeguard was expected to do and what the receipt actually shows. A successful containment check does not verify a suspected cause or validate a preventive change. Keep prevention open and route its revision and test to an independent verifier; record any eventual closure separately against that verifier's receipt.

The following synthetic receipts arrive newest, oldest, then middle. The expected safeguard result in `hold-02` describes blocking inclusion of a failed attempt, not proving that the input resolver caused the failure.

```json retrospective
{
  "receipts": [
    {"id":"hold-03", "at":"2025-01-01T09:20:00.000Z", "summary":"Revised manifest recorded; no retest held.", "claims":["repeatability"]},
    {"id":"hold-01", "at":"2025-01-01T09:00:00.000Z", "summary":"Pilot launch ended with an absent fixture.", "claims":["throughput","repeatability"]},
    {"id":"hold-02", "at":"2025-01-01T09:10:00.000Z", "summary":"Ranking excluded the failed attempt.", "claims":["throughput"], "safeguard":{"id":"ranking-filter","expected":"excluded","observed":"excluded"}}
  ],
  "cause": {"hypothesis":"Relative path resolved against a changed working directory."},
  "prevention": {"id":"manifest-check", "owner":"pilot-owner", "revision":"manifest-v2", "independentCheck":"Independent verifier retries with a wrong fixture and with the expected fixture on manifest-v2."}
}
```
