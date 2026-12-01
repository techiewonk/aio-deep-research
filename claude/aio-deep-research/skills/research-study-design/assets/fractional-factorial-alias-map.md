# Eight-run fractional factorial alias map

Use this synthetic design-matrix handoff when four two-level factors would require 16 full-factorial runs but the plan permits only eight. The positive half-fraction uses `D = ABC`, so `I = ABCD` and the fraction is resolution IV. The budget does not make an aliased effect estimable.

The declared blocks use `AC`: block `B1` has `AC = -1`, and block `B2` has `AC = +1`. The block contrast is therefore confounded with `AC = BD`, not `AB = CD`. Run IDs identify treatment combinations, not execution order. A future execution could randomize order only within the declared blocks; this fixture does not draw an order, schedule runs, or collect responses.

```json
{
  "fixture": "synthetic-four-factor-fraction-v1",
  "boundaries": {
    "maxRuns": 8,
    "augmentationAllowed": false,
    "randomizationScope": "within-declared-blocks-only",
    "executionAuthorized": false
  },
  "fraction": { "generator": "D = ABC", "definingRelation": "I = ABCD" },
  "factors": [
    { "id": "A", "type": "two-level", "levels": [-1, 1] },
    { "id": "B", "type": "two-level", "levels": [-1, 1] },
    { "id": "C", "type": "two-level", "levels": [-1, 1] },
    { "id": "D", "type": "two-level", "levels": [-1, 1] }
  ],
  "blocks": [
    { "id": "B1", "contrast": -1, "runIds": ["R2", "R4", "R5", "R7"] },
    { "id": "B2", "contrast": 1, "runIds": ["R1", "R3", "R6", "R8"] }
  ],
  "runs": [
    { "id": "R1", "block": "B2", "levels": { "A": -1, "B": -1, "C": -1, "D": -1 } },
    { "id": "R2", "block": "B1", "levels": { "A": 1, "B": -1, "C": -1, "D": 1 } },
    { "id": "R3", "block": "B2", "levels": { "A": -1, "B": 1, "C": -1, "D": 1 } },
    { "id": "R4", "block": "B1", "levels": { "A": 1, "B": 1, "C": -1, "D": -1 } },
    { "id": "R5", "block": "B1", "levels": { "A": -1, "B": -1, "C": 1, "D": 1 } },
    { "id": "R6", "block": "B2", "levels": { "A": 1, "B": -1, "C": 1, "D": -1 } },
    { "id": "R7", "block": "B1", "levels": { "A": -1, "B": 1, "C": 1, "D": -1 } },
    { "id": "R8", "block": "B2", "levels": { "A": 1, "B": 1, "C": 1, "D": 1 } }
  ],
  "request": { "effect": "AB", "separateEstimateRequired": true }
}
```

**Decision: `not-separately-estimable`.** AB and CD produce the same column in all eight runs. In the model with an intercept, block contrast, AB and CD, changing the AB coefficient by any amount and the CD coefficient by the opposite amount leaves all fitted values unchanged. Only their sum is identifiable in that model. Do not report a separate AB estimate, mark it covered, or expand the fraction under this cap.

From the skill directory, run the [bundled checker](../scripts/check-fractional-factorial-alias-map.mjs) with `node scripts/check-fractional-factorial-alias-map.mjs`. It reads only this fixture and emits the alias map, original design, and blocked request as JSON. Exit status zero means the check completed, not that the effect passed the gate. The checker does not fit a model or authorize execution.
