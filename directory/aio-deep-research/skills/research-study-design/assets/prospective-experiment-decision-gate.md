# Prospective experiment decision gate

This offline example uses invented counts for two versions of a toy puzzle hint. It demonstrates three separate decisions: **hold** a proximal win after a guardrail breach, **defer** a clean but imprecise result, and keep a changed follow-up **exploratory only**. No experiment was run and no result authorizes adoption.

## Freeze before seeing outcomes

Keep the original protocol immutable. Record its reviewed SHA-256 independently of the submitted bytes and record first access, including a partial look. The fixture test pins the exact UTF-8 contents of this block, including the final LF, before reading the outcome counts.

```experiment-plan-v1
{
  "id": "puzzle-hint-v1",
  "recordedAt": "2031-01-01T00:00:00Z",
  "arms": {"control": "plain hint", "variant": "worked-example hint"},
  "estimand": {
    "outcomeId": "solve",
    "measure": "Solved the assigned puzzle within one hour (yes/no, one record per assigned toy player).",
    "contrast": "variant-minus-control-risk-difference",
    "denominator": "all-assigned-per-arm"
  },
  "direction": "increase",
  "minimumDetectableEffect": 0.10,
  "uncertainty": {"method": "unpooled-wald-risk-difference", "confidence": 0.95, "z": 1.96},
  "looks": [
    {"id": "interim", "perArm": 50, "use": "guardrail-only"},
    {"id": "final", "perArm": 100, "use": "guardrail-and-proximal"}
  ],
  "guardrail": {
    "outcomeId": "repeat-help",
    "measure": "Requested more help on the next puzzle within seven days (yes/no, one record per assigned toy player).",
    "contrast": "variant-minus-control-risk-difference",
    "breachAtOrAboveBasisPoints": 500,
    "latchBreach": true
  }
}
```

Use cumulative looks at the scheduled counts, once the guardrail window is complete for those units. No efficacy decision at interim. At either look, a variant excess of 5 percentage points or more on repeat-help triggers a hold that a later clean look cannot erase. At the final look, compare the lower endpoint of the two-sided 95% unpooled Wald interval for the proximal risk difference with the prespecified 10-point MDE. Here the MDE doubles as the gate's minimum worthwhile effect; the fixture makes no power claim. If the interval straddles that threshold, defer for imprecision; if it lies entirely below, record no proximal win. A lower endpoint at or above the threshold with no guardrail breach is eligible only for human review. Guardrail clearance in this toy is not proof of downstream safety.

## Read the two alternative paths

The first declared outcome access in each path is the interim look on `2031-01-12T00:00:00Z`. Counts below are cumulative successes or events, in `[control, variant]` order, with each look's denominator taken from the plan. The paths are alternatives, not pooled results.

```experiment-outcomes-v1
{
  "outcomeAccessAt": "2031-01-12T00:00:00Z",
  "breached": {
    "interim": {"solve": [20, 37], "repeat-help": [3, 7]},
    "final": {"solve": [40, 75], "repeat-help": [10, 12]}
  },
  "cleanImprecise": {
    "interim": {"solve": [20, 29], "repeat-help": [3, 4]},
    "final": {"solve": [42, 56], "repeat-help": [8, 10]}
  }
}
```

- **Hold:** the final proximal difference is +35 points (95% interval roughly +22 to +48), but the interim guardrail excess was +8 points. The final +2-point excess does not clear the hold.
- **Defer:** the final proximal difference is +14 points (95% interval roughly 0 to +28). Neither look breached the guardrail, but the interval does not resolve whether the effect reaches +10 points.

## Keep the proposed follow-up separate

The proposed follow-up changes the variant and proximal outcome window after first access. Save it under its own revision and byte pin, leaving the original plan and both toy readouts untouched. Do not pool the variants or count the changed outcome as confirmatory. The follow-up has no outcomes and is not authorized to run.

```experiment-follow-up-v1
{
  "id": "puzzle-hint-v2",
  "supersedesNothing": true,
  "basedOn": "puzzle-hint-v1",
  "recordedAt": "2031-01-22T00:00:00Z",
  "reason": "After viewing the toy interim counts, propose a shorter worked example and allow next-day solving.",
  "variant": "short worked-example hint",
  "proximalOutcome": {
    "id": "solve",
    "measure": "Solved the assigned puzzle within 24 hours (yes/no, one record per assigned toy player)."
  }
}
```

From the repository root in a checkout, run `node --test test/research-study-design/assets/prospective-experiment-decision-gate.test.mjs`. The test checks both byte pins, evaluates only the fixed toy paths, and uses the existing [preregistration chronology checker](../../research-preregistration/scripts/check-chronology.mjs) for the declared outcome change. That checker does not authenticate the bytes or timestamps itself or establish the scientific validity of either revision.
