# Toy option scorecards and sensitivity checks

These five local fixtures use invented options, revisions, observations, costs, and evidence labels. They show how assumptions can change a ranking, not which actual tool, design, or baseline to adopt. A `toy:` label identifies an input within the example; it is not an external citation, a quote, or a verified receipt. Evaluate one scope at a time; scores are not comparable across scopes.

Pipe the contents of one JSON block to `node skills/research-software-selection/scripts/check-option-scorecard-sensitivity.mjs` from the repository root. The [checker](../scripts/check-option-scorecard-sensitivity.mjs) reports exact fractions, eligibility, and the ordered tiers for the primary and each named case. A successful run means the record was parsed and evaluated, not that every option passed.

- Declare units, positive fixed reference ceilings, and weights summing to 100 before scoring. For a value `x` and reference `r`, utility is `(r-x)/r` for lower-is-better and `x/r` for higher-is-better. Score is the sum of `weight/100 × utility`. These ceilings do not move with observations, vetoes, or scenario values. Read observations in metric declaration order, skipping any ledger-derived metric.
- Check format and exact round-trip tokens before ranking. A missing or different format is unsupported; a supported format that loses or changes a required token is lossy. Also veto any observed result below a declared inclusive floor. A diagnostic raw score can still be shown for a vetoed option. A missing metric (`null`) never earns a zero utility or a partial score; leave the option unranked unless a known failure already vetoes it.
- Within one option, equal amounts for the same charge ID are reports of one bill; retain both references and count it once. Contradictory amounts for the same ID are invalid. Show the known subtotal with an unknown total if any distinct charge is unknown. Reported subtotals do not stand in for unmeasured work.
- Apply each case to the same primary, changing only its declared weights, one observation, or one reconciled charge. Preserve the original values and evidence labels. Order eligible options by exact score, then by more independent successful replays; if any tied option's replay count is unknown, keep the score tier unresolved. Equal replay counts also remain tied; alphabetical display within a tier is not a preference.

## Tool chains: overlap, export, and cost/latency

`reed` and `flint` have equal correctness and opposite cost and latency advantages. The two `curation` rows for `reed` document one charge from two toy reports, so its cost is 30 credits, not 50. `moss` has a known subtotal of 12 and unknown upgrade effort priced in credits, so it does not rank. Primary scores are `reed` 0.705, `flint` 0.675. Giving latency more weight puts `flint` first (0.775 versus 0.585). Holding the original weights, a curation charge of 25 ties the options at 0.675; doubling the primary charge from 20 to 40 makes `flint` first (0.675 versus 0.585).

For two separate export fault probes, leave the primary fixture unchanged and work on copies: remove `annotation` from `reed`'s supported-format snapshot to veto `reed` as lossy, or change just `flint`'s format to `toy-text` to veto `flint` as unsupported. Good numeric scores cannot override either veto. The signed `-7` token must survive unchanged as well.

```json
{
  "kind": "toy-option-scorecard-v1", "scope": "chain-export-and-upkeep", "basis": "toy:signed-row-trial-r1",
  "metrics": [
    {"id":"cost","unit":"credits","direction":"min","ref":100,"input":"ledger"},
    {"id":"latency","unit":"milliseconds","direction":"min","ref":100,"input":"observation"},
    {"id":"correctness","unit":"percent","direction":"max","ref":100,"input":"observation"}
  ],
  "weights": [60,15,25], "floors": [],
  "exportContract": {"format":"toy-row","tokens":["row-4","-7","annotation"]},
  "options": [
    {"id":"reed","revision":"toy:reed-r3","observations":[[60,"toy:reed-timing"],[90,"toy:reed-checks"]],"charges":[["license",10,"toy:reed-license"],["curation",20,"toy:reed-work-log"],["curation",20,"toy:reed-bill-copy"]],"export":{"format":"toy-row","tokens":["row-4","-7","annotation"]},"replay":[2,"toy:reed-reruns"]},
    {"id":"flint","revision":"toy:flint-r2","observations":[[20,"toy:flint-timing"],[90,"toy:flint-checks"]],"charges":[["license",20,"toy:flint-license"],["curation",25,"toy:flint-work-log"]],"export":{"format":"toy-row","tokens":["row-4","-7","annotation"]},"replay":[2,"toy:flint-reruns"]},
    {"id":"moss","revision":"toy:moss-r1","observations":[[10,"toy:moss-timing"],[100,"toy:moss-checks"]],"charges":[["license",12,"toy:moss-license"],["upgrade",null,"toy:moss-upgrade-not-measured"]],"export":{"format":"toy-row","tokens":["row-4","-7","annotation"]},"replay":[1,"toy:moss-reruns"]}
  ],
  "cases": [
    {"id":"latency-emphasis","change":{"kind":"weights","weights":[20,55,25]}},
    {"id":"curation-crossover","change":{"kind":"charge","option":"reed","field":"curation","observation":[25,"toy:curation-break-even"]}},
    {"id":"double-curation","change":{"kind":"charge","option":"reed","field":"curation","observation":[40,"toy:curation-stress"]}}
  ]
}
```

## Calibration: uncertain benefit

The effort logs record 4 and 2 hours. The toy estimate for `panel` spans 50–80 benefit points, with 80 as the primary value; `pulse` stays at 50. At equal weights the formula is `(1 - hours/10)/2 + benefit/200`. Primary favors `panel` (0.70 versus 0.65); the 70-point crossover gives both 0.65; the 50-point lower bound favors `pulse` (0.65 versus 0.55). Keep the primary and the lower-bound result together instead of overwriting the primary estimate.

```json
{
  "kind": "toy-option-scorecard-v1", "scope": "calibration-benefit", "basis": "toy:calibration-log-r1",
  "metrics": [
    {"id":"effort","unit":"hours","direction":"min","ref":10,"input":"observation"},
    {"id":"benefit","unit":"benefit-points","direction":"max","ref":100,"input":"observation"}
  ],
  "weights": [50,50], "floors": [], "exportContract": null,
  "options": [
    {"id":"panel","revision":"toy:panel-r1","observations":[[4,"toy:panel-effort-log"],[80,"toy:panel-benefit-high"]],"charges":[],"export":null,"replay":[1,"toy:panel-reruns"]},
    {"id":"pulse","revision":"toy:pulse-r1","observations":[[2,"toy:pulse-effort-log"],[50,"toy:pulse-benefit-estimate"]],"charges":[],"export":null,"replay":[1,"toy:pulse-reruns"]}
  ],
  "cases": [
    {"id":"benefit-crossover","change":{"kind":"observation","option":"panel","field":"benefit","observation":[70,"toy:benefit-break-even"]}},
    {"id":"lower-benefit-bound","change":{"kind":"observation","option":"panel","field":"benefit","observation":[50,"toy:panel-benefit-low"]}}
  ]
}
```

## Collection designs: uncertain recruitment cost

Compare two hypothetical collection designs using credits and precision points, not sales or conversion metrics. Retain both conditional preferences: `split` leads at the primary 40-credit recruitment estimate (0.75 versus 0.70); `single` leads at the high 70-credit estimate (0.70 versus 0.60). At 50 credits they tie at 0.70. The fixture labels the primary estimate, crossover calculation, and high-cost scenario separately.

```json
{
  "kind": "toy-option-scorecard-v1", "scope": "collection-recruitment", "basis": "toy:recruitment-budget-r1",
  "metrics": [
    {"id":"recruitment","unit":"credits","direction":"min","ref":100,"input":"observation"},
    {"id":"precision","unit":"precision-points","direction":"max","ref":100,"input":"observation"}
  ],
  "weights": [50,50], "floors": [], "exportContract": null,
  "options": [
    {"id":"single","revision":"toy:single-r2","observations":[[20,"toy:single-recruitment-estimate"],[60,"toy:single-precision-probe"]],"charges":[],"export":null,"replay":[1,"toy:single-reruns"]},
    {"id":"split","revision":"toy:split-r2","observations":[[40,"toy:split-recruitment-estimate"],[90,"toy:split-precision-probe"]],"charges":[],"export":null,"replay":[1,"toy:split-reruns"]}
  ],
  "cases": [
    {"id":"recruitment-crossover","change":{"kind":"observation","option":"split","field":"recruitment","observation":[50,"toy:recruitment-break-even"]}},
    {"id":"high-recruitment-cost","change":{"kind":"observation","option":"split","field":"recruitment","observation":[70,"toy:split-recruitment-high"]}}
  ]
}
```

## Designs: normalize cost and precision on separate scales

Define precision as a toy higher-is-better index; do not substitute interval width, for which lower is better. Normalize cost by 200 credits and precision by 20 points. `mesh` has utilities 0.80 and 0.50; `lattice` has 0.50 and 0.90. Cost/precision weights 70/30 put `mesh` first (0.71 versus 0.62); 20/80 put `lattice` first (0.82 versus 0.56). No observations change.

```json
{
  "kind": "toy-option-scorecard-v1", "scope": "design-cost-and-precision", "basis": "toy:design-probe-r1",
  "metrics": [
    {"id":"cost","unit":"credits","direction":"min","ref":200,"input":"observation"},
    {"id":"precision","unit":"precision-points","direction":"max","ref":20,"input":"observation"}
  ],
  "weights": [70,30], "floors": [], "exportContract": null,
  "options": [
    {"id":"mesh","revision":"toy:mesh-r2","observations":[[40,"toy:mesh-cost-log"],[10,"toy:mesh-precision-probe"]],"charges":[],"export":null,"replay":[1,"toy:mesh-reruns"]},
    {"id":"lattice","revision":"toy:lattice-r3","observations":[[100,"toy:lattice-cost-log"],[18,"toy:lattice-precision-probe"]],"charges":[],"export":null,"replay":[1,"toy:lattice-reruns"]}
  ],
  "cases": [{"id":"precision-emphasis","change":{"kind":"weights","weights":[20,80]}}]
}
```

## Baselines: veto first, then break an exact tie

Normalize time with `1 - seconds/100`, accuracy with `percent/100`, and precision with `points/100`. `chalk` has the highest primary raw score (0.898), but its 69-point precision fails the 70-point minimum. `ink` and `graphite` both have raw score 0.760. `graphite` ranks first only because it has three independent successful replays to `ink`'s two. The accuracy-heavy case ranks `ink` first (0.85 versus 0.73); the time-heavy case ranks `graphite` first (0.79 versus 0.67). Where `graphite`'s accuracy was not measured, it is unranked; no other primary observation changes.

```json
{
  "kind": "toy-option-scorecard-v1", "scope": "baseline-precision-floor", "basis": "toy:baseline-replay-r1",
  "metrics": [
    {"id":"time","unit":"seconds","direction":"min","ref":100,"input":"observation"},
    {"id":"accuracy","unit":"percent","direction":"max","ref":100,"input":"observation"},
    {"id":"precision","unit":"precision-points","direction":"max","ref":100,"input":"observation"}
  ],
  "weights": [40,40,20], "floors": [["precision",70]], "exportContract": null,
  "options": [
    {"id":"chalk","revision":"toy:chalk-r1","observations":[[10,"toy:chalk-timing"],[100,"toy:chalk-checks"],[69,"toy:chalk-precision"]],"charges":[],"export":null,"replay":[5,"toy:chalk-reruns"]},
    {"id":"ink","revision":"toy:ink-r2","observations":[[40,"toy:ink-timing"],[90,"toy:ink-checks"],[80,"toy:ink-precision"]],"charges":[],"export":null,"replay":[2,"toy:ink-reruns"]},
    {"id":"graphite","revision":"toy:graphite-r3","observations":[[20,"toy:graphite-timing"],[70,"toy:graphite-checks"],[80,"toy:graphite-precision"]],"charges":[],"export":null,"replay":[3,"toy:graphite-reruns"]}
  ],
  "cases": [
    {"id":"accuracy-emphasis","change":{"kind":"weights","weights":[10,70,20]}},
    {"id":"time-emphasis","change":{"kind":"weights","weights":[70,10,20]}},
    {"id":"accuracy-unmeasured","change":{"kind":"observation","option":"graphite","field":"accuracy","observation":[null,"toy:graphite-accuracy-not-measured"]}}
  ]
}
```
