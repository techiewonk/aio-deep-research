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
