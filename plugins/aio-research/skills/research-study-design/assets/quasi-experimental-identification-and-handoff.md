# Synthetic quasi-experimental review

Run `node --test test/research-study-design/scripts/check-quasi-experimental-identification-and-handoff.test.mjs` from the repository root. This is a pinned arithmetic replay for invented data, not a design approval or evidence of a causal effect. A clean replay names the target estimand, estimator and uncertainty; it still does not verify identifying assumptions. A failed diagnostic stays in the receipt even if another specification looks reassuring.

## First fragment: DiD, encouragement IV and cutoff RD

- **DiD:** Each independent cluster pair has an adopting cluster and its matched comparison. Outcome columns are periods −1, 0, 1, 2. Adoption is numeric or `null` (never); the staggered branch plants a comparison outcome shift in its anticipation window, while a separate variant plants a pretrend. At each horizon, both the baseline and target need untreated, non-anticipating comparison clusters. The pre-period contrast challenges parallel trends or anticipation. Pair-level SE uses one contrast per independent pair; no unit-period SE or precision is issued for the unsupported target.
- **IV:** Each independent block has equally sized encouragement arms; each row gives `[block, uptake count without, uptake count with, mean Y without, mean Y with]`. The first stage and reduced form are paired differences, and their ratio is the just-identified 2SLS point in this balanced fixture. The squared paired t statistic is a fixture screen, not a universal instrument-strength test. Precision uses a block-level delta SE only on passing strength; randomization does not verify exclusion or monotonicity.
- **RD:** Each block repeats the score grid and row schema `[score, base Y, uptake, baseline covariate]`. A block adds its specified amount to `Y` only at nonnegative scores. The sharp and fuzzy designs use equal-weight block contrasts of side means; fuzzy divides the pooled outcome jump by the uptake jump. Symmetric-window counts, covariate contrast, a disjoint placebo cutoff and a narrower bandwidth probe different threats. These discrete, binned diagnostics do not estimate a continuous density or validate continuity. Report direct and delta-method block SEs for descriptive arithmetic when defined, not a production RD confidence interval.

```quasi-experimental-review-v1
{
  "revision": "counter-replay-r1",
  "did": {
    "timing": "staggered-adoption", "periods": [-1, 0, 1, 2], "adoption": 1,
    "placeboTolerance": 0.5,
    "pairs": [
      ["p1", [9,10,12,14], [19,20,21,22]],
      ["p2", [9,10,13,15], [19,20,21,22]],
      ["p3", [9,10,14,16], [19,20,21,22]],
      ["p4", [9,10,15,17], [19,20,21,22]]
    ],
    "variants": {
      "clean": {"comparisonAdoptions": [null,null,null,null], "anticipation": 0},
      "invalid": {"comparisonAdoptions": [0,0,0,0], "anticipation": 0},
      "staggered": {"comparisonAdoptions": [0,3,3,3], "anticipation": 1, "anticipationShift": 2},
      "placebo": {"comparisonAdoptions": [null,null,null,null], "anticipation": 0, "preShift": -2}
    }
  },
  "iv": {
    "assignment": "randomized-encouragement", "armSize": 10, "minStageF": 10,
    "strong": [["b1",2,6,10,11],["b2",2,8,10,11],["b3",2,6,10,10.6],["b4",2,8,10,11.4]],
    "weak": [["b1",2,3,10,10.4],["b2",2,1,10,9.6],["b3",2,3,10,10],["b4",2,3,10,10.4]]
  },
  "rd": {
    "assignment": "running-variable-cutoff", "threshold": 0, "bandwidth": 2, "narrow": 1,
    "placeboCutoff": -5, "maxCountRatio": 1.25, "balanceTolerance": 0.5, "placeboTolerance": 0.5, "minUptakeJump": 0.25,
    "blocks": [-1,0,0,1],
    "sharp": [[-7,10,0,3],[-6,10,0,3],[-4,10,0,3],[-3,10,0,3],[-2,10,0,3],[-1,10,0,3],[1,14,1,3],[2,14,1,3]],
    "fuzzy": [[-7,10,0,3],[-6,10,0,3],[-4,10,0,3],[-3,10,0,3],[-2,10,0.25,3],[-1,10,0.25,3],[1,14,0.75,3],[2,14,0.75,3]],
    "manipulatedRightRow": [1,14,0.75,6]
  }
}
```

## Second fragment: guarded handoff, weak-IV policy and donor support

- **Routing handoff:** Export the design inputs and both eligibility and holds in a provider-neutral record. A missing adoption field is not `null` (recorded never adoption); missing cutoff sides cannot produce a jump. A donor pool may be present without supporting a matched series.
- **Weak IV:** If the fixture strength screen fails, retain the first stage, reduced form and diagnostic ratio but withhold routine 2SLS inference. Do not claim a weak-IV-robust analysis was run.
- **Robustness:** Replay the planned placebo from −1 to 0 and the sensitivity dropping cluster pair `p4` at horizon 0. Apply the same placebo screen to the sensitivity so stability of the post contrast cannot override the pre-period failure.
- **Donors:** The bounded donor-fit example chooses a single eligible best pre-fit donor (one-hot weights, ties use fixture order). Fit on periods 2–3 and report periods 4–5 separately. The in-time placebo uses periods 0–1 to fit and 2–3 to score, all before adoption; it uses the same widths, loss and eligibility rule, including checking real exposure through the last scored period. Per-candidate placebo gaps are only comparable if the candidate meets the same pre-fit screen. This is a descriptive falsification, not a placebo p-value or general synthetic control solver.

```quasi-experimental-handoff-v1
{
  "revision": "counter-handoff-r2",
  "incompleteTiming": {"comparisonAdoptions": [null,null,null], "anticipation": 0},
  "dropPair": "p4",
  "donor": {
    "design": "donor-pre-fit", "periods": [0,1,2,3,4,5], "treatedAt": 4, "placeboAt": 2, "width": 2,
    "maxRMSE": 0.5, "maxPlaceboGap": 0.5,
    "treated": [10,11,12,13,17,18],
    "donors": [
      {"id": "early", "exposedAt": 3, "values": [10,11,12,13,14,15]},
      {"id": "poor", "exposedAt": null, "values": [4,5,6,7,8,9]},
      {"id": "matched", "exposedAt": null, "values": [10,11,12,13,14,15]}
    ],
    "heldExposure": {"id": "matched", "exposedAt": 5}
  }
}
```
