# research-software-selection references

Worked examples and method guides for the research-software-selection skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="compute-cost-crossover-fixture"></a>

## Synthetic compute cost crossover

Hosted costs less at 500 jobs/month. Local costs less at 2,000 jobs/month, but its 94% accuracy fails the fixed 95% floor, so hosted is the only eligible option at the higher workload. These invented records illustrate a comparison method; they are not quotes, benchmarks, or purchasing advice.

### Priced comparison

Both options process the same synthetic job definition over a one-month accounting period. Accuracy is the percent of jobs with a correct result on the same labeled workload for both options. The 95% floor is inclusive and fixed before either workload is compared. A failed or unknown accuracy cannot pass the gate.

The modeled monthly cost is the fixed charge (USD cents/month) plus the workload (jobs/month) times the variable rate (USD cents/job). Local uses 12,000 cents/month plus 2 cents/job; hosted uses 2,000 cents/month plus 12 cents/job. The modeled costs tie at `(12,000 − 2,000) / (12 − 2) = 1,000 jobs/month`. This is a cost intersection, not a quality or adoption threshold.

| Jobs/month | Local USD/month | Hosted USD/month | Raw cheaper option | Local / hosted accuracy | Cheapest among quality passes |
| ---: | ---: | ---: | --- | --- | --- |
| 500 | 130.00 | 80.00 | Hosted | 95% / 96% | Hosted |
| 2,000 | 160.00 | 260.00 | Local | 94% / 95% | Hosted (local vetoed) |

```json
{"kind":"toy-compute-cost-v1","qualityFloorPct":95,"pricing":{"local":{"fixedUsdCentsPerMonth":12000,"variableUsdCentsPerJob":2},"hosted":{"fixedUsdCentsPerMonth":2000,"variableUsdCentsPerJob":12}},"workloads":[{"jobsPerMonth":500,"accuracyPct":{"local":95,"hosted":96}},{"jobsPerMonth":2000,"accuracyPct":{"local":94,"hosted":95}}]}
```

### Unknown charge

If the local monthly fixed charge is unknown, its modeled cost and the cost intersection are unknown, not zero. This withholds the raw comparison at both workloads. At 500 jobs/month both options pass, but there is no established cheapest eligible option. At 2,000 jobs/month hosted is the sole quality pass; that does not establish it is cheaper than local. Unmodeled real costs such as operator time and transfer fees are not assumed zero and these records do not establish real total cost of ownership.

```json
{"kind":"toy-compute-cost-v1","qualityFloorPct":95,"pricing":{"local":{"fixedUsdCentsPerMonth":null,"variableUsdCentsPerJob":2},"hosted":{"fixedUsdCentsPerMonth":2000,"variableUsdCentsPerJob":12}},"workloads":[{"jobsPerMonth":500,"accuracyPct":{"local":95,"hosted":96}},{"jobsPerMonth":2000,"accuracyPct":{"local":94,"hosted":95}}]}
```

To recompute, parse either JSON record and pass it to `checkComputeCostCrossoverFixture` in the [offline checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-software-selection/scripts/check-compute-cost-crossover-fixture.mjs). It returns the cost estimates in USD cents/month, the raw cheaper option if determinable, each quality gate status, and the cheapest among passes if determinable. It uses no provider data or network access.

<a id="migration-metadata-parity-hold"></a>

## Migration hold on metadata mismatch

Use this local replay when a replacement reproduces the headline numbers but might change what they mean. Declare the required statistics and metadata before reviewing the runs. Keep the original output bytes and active-study version pin separate from the candidate output. A failed check holds cutover; even complete parity only makes the candidate eligible for review.

### Pinned toy comparison

Both toy revisions use the UTF-8 input `[1,3,5]` with no trailing newline. The required statistics are the observation count and arithmetic mean, compared exactly (zero tolerance). Both runs must satisfy the declared metadata contract: `measure: elapsed-time`, `unit: seconds`, and `inputSha256` equal to the input digest below. Matching metadata values do not establish parity if both violate the contract. The replacement reports `minutes` without converting the values.

| Run | Version | Count | Mean | Unit |
|---|---|---:|---:|---|
| Original | `toy-old-v1` | 3 | 3 | `seconds` |
| Candidate | `toy-new-v2` | 3 | 3 | `minutes` |

| Evidence | SHA-256 |
|---|---|
| Input | `cfc87d00440d503b95b27223bdd7c42be2f142aba4da12e534f051c68b843b13` |
| Original output | `41fb772f357bab19b6b4e3b8c4d6057b448372290861616cdc283f2b183f5be5` |
| Candidate output | `d847f2333506d2d5a9020854ae1988e34336c40da217d2ddbccdaff22b425963` |

**Decision: hold.** The statistics match, but the unit fails the metadata contract. Keep `toy-study` on `toy-old-v1` with the original output digest above; retain the candidate separately for diagnosis. Neither output is overwritten.

**Rollback proposal (not executed).** The toy study maintainer owns the hold and the rollback. No rollback is needed while the study remains on its original pin. If a later authorized switch fails, restore the original version and output reference and verify the original output digest before resuming. To reconsider the hold, the maintainer must rerun the corrected candidate against the pinned input, verify both statistics and required metadata, and obtain separate cutover approval. This fixture assigns no real owner and moves no data.

### Replay locally

From the repository root, run `node --test test/research-software-selection/migration-metadata-parity-hold.test.mjs`. The test uses only built-in Node modules and in-memory synthetic outputs. It checks the unit mismatch, missing metadata, matching metadata without authorization, and altered original bytes. It does not exercise a live adapter, switch a study, or rehearse an actual rollback.

For what a review-only parity receipt can support after this check, see the separate [staged migration example](#staged-migration).

<a id="option-scorecard-sensitivity"></a>

## Toy option scorecards and sensitivity checks

These five local fixtures use invented options, revisions, observations, costs, and evidence labels. They show how assumptions can change a ranking, not which actual tool, design, or baseline to adopt. A `toy:` label identifies an input within the example; it is not an external citation, a quote, or a verified receipt. Evaluate one scope at a time; scores are not comparable across scopes.

Pipe the contents of one JSON block to `node skills/research-software-selection/scripts/check-option-scorecard-sensitivity.mjs` from the repository root. The [checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-software-selection/scripts/check-option-scorecard-sensitivity.mjs) reports exact fractions, eligibility, and the ordered tiers for the primary and each named case. A successful run means the record was parsed and evaluated, not that every option passed.

- Declare units, positive fixed reference ceilings, and weights summing to 100 before scoring. For a value `x` and reference `r`, utility is `(r-x)/r` for lower-is-better and `x/r` for higher-is-better. Score is the sum of `weight/100 × utility`. These ceilings do not move with observations, vetoes, or scenario values. Read observations in metric declaration order, skipping any ledger-derived metric.
- Check format and exact round-trip tokens before ranking. A missing or different format is unsupported; a supported format that loses or changes a required token is lossy. Also veto any observed result below a declared inclusive floor. A diagnostic raw score can still be shown for a vetoed option. A missing metric (`null`) never earns a zero utility or a partial score; leave the option unranked unless a known failure already vetoes it.
- Within one option, equal amounts for the same charge ID are reports of one bill; retain both references and count it once. Contradictory amounts for the same ID are invalid. Show the known subtotal with an unknown total if any distinct charge is unknown. Reported subtotals do not stand in for unmeasured work.
- Apply each case to the same primary, changing only its declared weights, one observation, or one reconciled charge. Preserve the original values and evidence labels. Order eligible options by exact score, then by more independent successful replays; if any tied option's replay count is unknown, keep the score tier unresolved. Equal replay counts also remain tied; alphabetical display within a tier is not a preference.

### Tool chains: overlap, export, and cost/latency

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

### Calibration: uncertain benefit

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

### Collection designs: uncertain recruitment cost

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

### Designs: normalize cost and precision on separate scales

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

### Baselines: veto first, then break an exact tie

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

<a id="pinned-api-stored-response-and-reuse-evidence"></a>

## Software selection evidence replay

From the repository checkout root, run:

```sh
node --test test/research-software-selection/scripts/check-pinned-api-stored-response-and-reuse-evidence.test.mjs
```

The replay uses fictional in-memory records only. A fixture match does not verify an installed package, model runtime, vendor claim, license or permission, deployed library, or recovery action. The checker performs no candidate imports, serving, candidate acquisition, or native execution. Each requirement has separate original and consolidated tests.

### Pinned API and stored response

| Check | Fixture outcome |
| --- | --- |
| Import and call | `paper-desk` at `desk-r1` lists `tidy`. `stamp` has evidence only at `desk-r2`; it is blocked at `desk-r1`. |
| Signature | `tidy(text): text` matches at `desk-r1`. `fold` is absent from the extract, and the extract does not substantiate `tidy(number): text`. Neither is allowed by the fixture. |
| Stored preflight | Hash the inert UTF-8 payload and compare it with the expected SHA-256. Check the quantization label and structured reply separately. A digest mismatch blocks fixture readiness even when the stored reply and label pass. The label is metadata, not an inspection of a model format. |
| Projected memory | Toy total = 10 MiB weights + 2 MiB per token for cache + 4 MiB headroom. Against a 20 MiB budget, 2 tokens fit at 18 MiB and 4 tokens exceed at 22 MiB. The supplied 17 MiB peak stays separate; no measurement is performed. |

Missing memory evidence remains unknown; an invalid supplied peak fails validation. A supplied zero that passes validation is reported as zero, not as an unknown peak. An absent symbol means absent from the frozen extract, not proven absent from a real package.

### Compatibility, decision, and reuse

| Check | Fixture outcome |
| --- | --- |
| Library compatibility | Losing support for `toy-lib-1` holds rollout even when rows still match. Changing key `desk-2` to `desk-3` also holds rollout. The held rollback export must match the baseline rows by key and content, and the add-on must match `toy-addon-1`; no restore is attempted. |
| Decision note | `Desk policy` (`policy-r4` §2.1) specifies 7 days; `Tray contract` (`tray-r2` §4(b)) specifies 30 days for the same toy index. The note quotes both and labels the consequence as inferred. Which clause governs is an unresolved question for the fixture owner, not an automatic choice. |
| Paper-to-code reuse | An exact frozen match on paper revision, technique, repository, revision, file, and a recorded locator ranks before unverified leads. The example pins `desk-sort` at `sort-r1`, `src/sort.txt`, Example 2. A paper-only lead is unverified; the replay does not fetch or inspect candidate files. |

<a id="scoped-capability-and-adoption-receipts"></a>

## Offline software selection receipts

From the repository checkout root, run `node --test test/research-software-selection/scripts/check-scoped-capability-and-adoption-receipts.test.mjs`. The shared replay exercises `scripts/check-scoped-capability-and-adoption-receipts.mjs` within this skill using bounded, fictional records. `toy:` locators label evidence inside the fixture; they are not fetched or independently verified. The checker neither runs candidate software nor verifies live permission, reachability, package registries, or performance.

### Qualify only the supplied capability and scope

Bind the declared capability, read, and restricted-data check to the same revision, account, and market. A declaration alone is unqualified. A successful reply from the wrong account or market is still a successful reply, but its total is not used. An in-scope reply that counts eight instead of seven fails reconciliation. An in-scope reply that reconciles at seven still needs a separate receipt showing denial of a restricted toy record. A fixture pass does not grant authority or establish live enforcement.

Match pinned dependencies by exact namespace, name, and revision; report the local manifest locator. The two `tray-sort` packages belong to different namespaces. An absent or ambiguous pin does not resolve; registry evidence stays unverified. For the tool inventory, attach evidence to the exact field, value, and revision: the license note does not substantiate the export claim, nor does an export note at the wrong revision.

### Separate mock connectivity from mock execution

A configured endpoint without a bound read-only success receipt is unreachable **in this record**. A supplied mock probe can show a version and successful tool response yet still lack a required package. Even a probe with that package is not sufficient: require a separate toy run tied to the same probe and runtime pin, with both the known statistic and the matching export. This procedure does not observe a native session, tool inventory, or analysis.

### Preserve two known stereochemical identities

Use the two allowlisted spellings of benign alanine enantiomers only. They are not equal: identity here is exact spelling of the allowlisted stereospecific token, not canonical equivalence across different encodings. Preserve complete input bytes separately, including line endings. Row numbers are one-based; `?` is the fixture's deliberately malformed row and receives no identity. Other unrecognized spellings are unsupported, not asserted to be chemically invalid. This is not a general structure validator and performs no chemistry.

### Reopen when the decision basis changes

- **Storage:** At the pinned workload of 20 rows per run, the tray and rack fit but the tray costs fewer fictional credits. More than 20 rows per run reopens the choice for the fixture steward, not an automatic migration.
- **Forecasting:** Compare both half-open backtest windows. If the updated train window extends past the test start, it is not a clean forward split. A feature available after its prediction time is separate leakage evidence. Window changes or leakage invalidate the comparison and reopen adoption.
- **Discovery:** Within one held monthly snapshot, mark first sightings relative to the held prior list, activity without a matched release note, and confirmed releases only when the exact tool, revision, and date match the supplied evidence. Record the unavailable source rather than inferring absence. Popularity counts and relevance labels are separate.
- **Constrained adoption:** Reuse the existing pair comparison for error and normalized time on the frozen task basis. Record both fictional costs and the pinned baseline fallback. A same-basis data-use failure blocks adoption even if the candidate is faster, cheaper, and has fewer errors. Missing or mismatched evidence holds the decision. The input times are invented; the replay does not measure a human workflow or establish data-use authority.
- **Estimator interfaces:** Compare a shared estimator call with caller-side parameter assembly. Two callers reproduce the same pinned reference table with both interfaces. Count listed planned edits for each caller and option; these counts are not measured migration time. A reference mismatch holds the decision regardless of the number of edits.

<a id="scorecard-gates-and-preferences"></a>

## Synthetic scorecard gates and preferences

Use these worked records to separate hard requirements, criterion-level evidence, and tradeable preferences. They are not software measurements or recommendations. To replay, pass one compact JSON line from below on standard input to `node skills/research-software-selection/scripts/check-scorecard-gates-and-preferences.mjs` from the repository root. The receipt includes a SHA-256 of the input bytes, including any trailing newline. The checker accepts up to 8 KiB of UTF-8 and at most four toy options or elicitation criteria per record. `toy:` references and revisions identify synthetic evidence only.

### Rank measured tradeoffs

Runtime tuples are `[value, unit, source]`, with integer seconds (`s`) or minutes (`min`); other measurements are `[value, source]`. Use `null` for unmeasured values. Convert runtime to seconds first, then use `1 − seconds / timeRef` for time and `accuracy / 100` for accuracy. The references stay fixed across options and weight cases. Weights are integer percentages in time/accuracy order. A receipt reports each ranked option's utility and weighted contribution as exact fractions. A tie stays a tie in these records; no replay counts are supplied to break it.

Here, `swift` contributes `2/5` from time and `3/10` from accuracy; `steady` contributes `3/10` and `2/5`. They tie at `7/10`. `pending` has no runtime and stays unranked.

```json
{"kind":"toy-gated-ranking-v1","scope":"mixed-runtime","basis":"toy:batch-a-r1","timeRef":300,"floor":null,"gate":null,"objective":null,"errorBasis":null,"weights":[50,50],"alternate":null,"options":[{"id":"swift","revision":"toy:swift-r1","runtime":[60,"s","toy:swift-clock"],"accuracy":[60,"toy:swift-labels"]},{"id":"steady","revision":"toy:steady-r1","runtime":[2,"min","toy:steady-clock"],"accuracy":[80,"toy:steady-labels"]},{"id":"pending","revision":"toy:pending-r1","runtime":[null,"min","toy:pending-not-timed"],"accuracy":[100,"toy:pending-labels"]}]}
```

### Separate memory failure from unknown memory

The same inclusive 64 MiB cap applies to each option. `edge` passes at the cap and is the only scored option. `over` fails at 65 MiB. `unknown` has no measurement; the reason for withholding a score differs from a measured failure. The checker reports the hard-gate reason first and does not score an option whose hard gate fails or is unknown. Its supplied observations remain visible in the receipt.

```json
{"kind":"toy-gated-ranking-v1","scope":"memory-cap","basis":"toy:cap-batch-r1","timeRef":120,"floor":null,"gate":{"metric":"memory","limit":64,"stakeholder":"operator","source":"toy:cap-policy"},"objective":null,"errorBasis":null,"weights":[50,50],"alternate":null,"options":[{"id":"edge","revision":"toy:edge-r1","runtime":[1,"min","toy:edge-clock"],"accuracy":[80,"toy:edge-labels"],"gateValue":[64,"toy:edge-memory"]},{"id":"over","revision":"toy:over-r1","runtime":[0,"s","toy:over-clock"],"accuracy":[100,"toy:over-labels"],"gateValue":[65,"toy:over-memory"]},{"id":"unknown","revision":"toy:unknown-r1","runtime":[0,"s","toy:unknown-clock"],"accuracy":[100,"toy:unknown-labels"],"gateValue":[null,"toy:unknown-memory-log"]}]}
```

### Compare a pair without changing a ranking

The pair shares a controlled basis. Error is tied at 8%; runtime is unresolved because `dune` was not timed. The receipt retains each observation, revision, and evidence limit. It has no overall score or rank.

```json
{"kind":"toy-pair-v1","scope":"pair-evidence","basis":"toy:pair-batch-r1","options":[{"id":"cove","revision":"toy:cove-r1","error":[8,"toy:cove-errors"],"runtime":[1,"min","toy:cove-clock"]},{"id":"dune","revision":"toy:dune-r1","error":[8,"toy:dune-errors"],"runtime":[null,"s","toy:dune-not-timed"]}]}
```

### Avoid counting complementary criteria twice

For the same binary cases, measured error and accuracy sum to 100%. Error (percent, lower is better) stays in the evidence but not in the score. Time (seconds, lower is better) and accuracy (percent, higher is better) are the only weighted metrics. The same-case basis must be declared; complementary numbers alone do not establish that two measurements used identical cases.

```json
{"kind":"toy-gated-ranking-v1","scope":"redundant-metrics","basis":"toy:binary-batch-r1","timeRef":200,"floor":null,"gate":null,"objective":null,"errorBasis":"toy:binary-batch-r1","weights":[50,50],"alternate":null,"options":[{"id":"birch","revision":"toy:birch-r1","runtime":[40,"s","toy:birch-clock"],"accuracy":[50,"toy:birch-labels"],"error":[50,"toy:birch-errors"]},{"id":"cedar","revision":"toy:cedar-r1","runtime":[100,"s","toy:cedar-clock"],"accuracy":[75,"toy:cedar-labels"],"error":[25,"toy:cedar-errors"]}]}
```

### Keep retention outside the tradeoff

The analyst prefers speed. The steward requires at least 30 days of retention. Changing time and accuracy weights reverses `brook` and `glade`, but cannot rescue `sprint`, which fails the retention requirement despite its time and accuracy.

```json
{"kind":"toy-gated-ranking-v1","scope":"retention-gate","basis":"toy:archive-batch-r1","timeRef":300,"floor":null,"gate":{"metric":"retention","limit":30,"stakeholder":"steward","source":"toy:retention-policy"},"objective":{"stakeholder":"analyst","prefer":"time","source":"toy:analyst-preference"},"errorBasis":null,"weights":[80,20],"alternate":[20,80],"options":[{"id":"brook","revision":"toy:brook-r1","runtime":[1,"min","toy:brook-clock"],"accuracy":[60,"toy:brook-labels"],"gateValue":[30,"toy:brook-retention"]},{"id":"glade","revision":"toy:glade-r1","runtime":[120,"s","toy:glade-clock"],"accuracy":[90,"toy:glade-labels"],"gateValue":[60,"toy:glade-retention"]},{"id":"sprint","revision":"toy:sprint-r1","runtime":[0,"s","toy:sprint-clock"],"accuracy":[100,"toy:sprint-labels"],"gateValue":[29,"toy:sprint-retention"]}]}
```

### Withhold weights until judgments are resolved

Judgment entries are `[more important, less important, source]`. The draft preserves the `a > b > c > a` cycle and all three unanswered comparisons involving `d`. Weights remain null. Do not convert ordinal comparisons into weights: the resolved elicitation supplies every pair and a separate positive point allocation in criterion order. The checker releases normalized points only when every judgment agrees with that allocation. The elicitation receipt does not apply these weights to a ranking.

```json
{"kind":"toy-elicitation-v1","scope":"elicitation-draft","basis":"toy:elicitation-r1","stakeholder":"analyst","criteria":["a","b","c","d"],"judgments":[["a","b","toy:draft-ab"],["b","c","toy:draft-bc"],["c","a","toy:draft-ca"]],"points":null}
```

```json
{"kind":"toy-elicitation-v1","scope":"elicitation-resolved","basis":"toy:elicitation-r2","stakeholder":"analyst","criteria":["a","b","c","d"],"judgments":[["a","b","toy:resolved-ab"],["a","c","toy:resolved-ac"],["a","d","toy:resolved-ad"],["b","c","toy:resolved-bc"],["b","d","toy:resolved-bd"],["c","d","toy:resolved-cd"]],"points":[[4,"toy:point-a"],[3,"toy:point-b"],[2,"toy:point-c"],[1,"toy:point-d"]]}
```

### Trace a four-option reversal

With 80% on time, `linen` ranks above `silk`; with 80% on accuracy, the order reverses. `linen` meets the inclusive accuracy floor at 60%. `fray` is vetoed below the floor and `woven` remains unranked without runtime, under both sets of weights. Gate and missingness rules are not adjustable weights. This uses the same scoring and sensitivity logic as the [synthetic option scorecard](#option-scorecard-sensitivity).

```json
{"kind":"toy-gated-ranking-v1","scope":"four-option-sensitivity","basis":"toy:fabric-batch-r1","timeRef":240,"floor":60,"gate":null,"objective":null,"errorBasis":null,"weights":[80,20],"alternate":[20,80],"options":[{"id":"linen","revision":"toy:linen-r1","runtime":[60,"s","toy:linen-clock"],"accuracy":[60,"toy:linen-labels"]},{"id":"silk","revision":"toy:silk-r1","runtime":[2,"min","toy:silk-clock"],"accuracy":[90,"toy:silk-labels"]},{"id":"fray","revision":"toy:fray-r1","runtime":[0,"s","toy:fray-clock"],"accuracy":[59,"toy:fray-labels"]},{"id":"woven","revision":"toy:woven-r1","runtime":[null,"s","toy:woven-not-timed"],"accuracy":[100,"toy:woven-labels"]}]}
```

<a id="software-adoption-and-suitability"></a>

## Offline software-selection decisions

Use these examples to review supplied fictional records. The helpers do not run candidate software, look up licenses or benchmarks, resolve evidence locators, or grant deployment permission. A record marked eligible or shortlisted merits review, not adoption. The fixtures use invented costs, timestamps, training sources and observations.

### Debugging leads

Use the [version-matched debugging evidence guide](#version-matched-debugging-evidence) for pinning, judging a lead, and binding proof to a known answer. This bundle separately replays a newer official guide that mismatches both version and platform: it is rejected and remains unverified. The bundle also derives a known answer by counting nonempty comma-separated tokens in a toy string; that result says nothing about another tool or environment.

### Adoption and rollback

Call `adoptionDecision` in `scripts/check-software-adoption-and-suitability.mjs` with the owner, cost ceiling in fictional credits, key-error ceiling, per-case fidelity floor, uncertainty note and two pinned tools. Compare the same case IDs. Each carries fidelity, key-error and unsafe-override observations. For example, under a 20-credit ceiling a 9-credit fallback with 85% fidelity misses a 90% floor even if the 18-credit primary clears it. Two unsafe overrides still trigger manual review when average fidelity is 100%. Advisory-only is a proposed mode; neither option is enabled. Reconsider only after the owner reviews both pins on the same cases with complete evidence and all gates met.

### Alternatives and weighting

Call `alternativesDecision` with a timestamped frozen rubric, a declared alternate weighting and three proposals. Keep each timestamp and receipt; label incumbent exposure before scoring. Exclude exposed or unknown-independence proposals from both rankings. In the sample the two eligible proposals score `[95, 50]` and `[60, 90]`; changing `[75, 25]` to `[25, 75]` promotes the runner-up. No winner is reported for a tie or fewer than two eligible proposals. Distinct timestamps and receipt labels do not prove actual independent generation.

### Pinned suitability

Call `suitabilityDecision` with a device, toy license allowlist, quality floor, two pinned candidates and benchmark rows. Tie each result to artifact **and** revision, recording scope and locator beside the revision's training source. A missing benchmark leaves quality unknown; it is not zero. A known incompatible license rejects the candidate even with missing quality. A measured zero fails a positive floor without becoming unknown. An external-validation claim backed only by internal results is unsupported even if a different revision has an external result. A recorded scope label is not independent validation.

From the checkout root, run `node --test test/research-software-selection/software-adoption-and-suitability.test.mjs test/research-software-selection/scripts/check-version-matched-debug-evidence.test.mjs`.

<a id="software-selection-readiness-and-reference-fixtures"></a>

## Offline software selection checks

From the repository root, run `node --test test/research-software-selection/offline-software-selection-checks.test.mjs`. The shared fixture supplies small fictional records to a pure checker and reuses the existing option scorecard for weight sensitivity. It does not install or execute candidate software or contact services. The checks assume the fixture's record shapes, unique IDs and date format; they are not validators for arbitrary exports or adapters.

| Check | What to record before evaluation | Expected fixture decision or finding |
|---|---|---|
| Module boundary | Pin the supplied graph revision and declare the dependency rule. Raw-data code reads and normalizes rows; analysis code aggregates them. | Analysis may import `read-rows`; `read-rows → summarize` is the reverse import and blocks readiness. A different graph revision or an unaccepted rule leaves readiness unassessed. The accepted rule is part of the fictional input, not an authority claim. |
| Resource shortlist | List the dataset, model and demo separately. Resolve the demo's declared runtime and exact model ID and revision against the supplied catalog. | `tile-demo` wants runtime 2 and model revision `r2`; the ledger only lists runtime 1 and revision `r1`. Reject without running it. |
| Molecular mass reference | For the single allowed formula `H2O`, use fixed toy weights 1.008 and 15.999 Da, a separately stipulated reference of 18.02 Da, and absolute tolerance 0.01 Da. | Compare the computed average formula mass with the reference. `H2(` is a parse failure and has no descriptor value. This checks only the stated arithmetic and fixture parser. |
| Library migration and rollback | Compare stable bibliography IDs, citation keys, collection identities, attachment paths and digests, annotation links, and a separately held export and add-on pin. | Equal IDs and collection counts conceal the lost `archive` group and `note-a`. `pdf-a` moved without changing digest; `pdf-b` changed digest with `note-b` still attached. `entry-a` changed key. The held export and add-on pin each match the baseline; no real rollback is performed. |
| Literature handoff | Pin the publication version in the search result and the artifact kind accepted by extraction. | Draft `r1` must not be handed off for published `r2`; a matching version and kind allow a mock handoff. Real provider availability remains untested. |
| Motion reference | For toy pixel frames 0.25 s apart, search for an exact 2 × 2 patch within ±1 pixel on both axes. Image coordinates increase right and down. | Displacement `(1, −1)` yields `(4, −4)` px/s within `1e-9` px/s. A seeded flat region gives low confidence and no velocity. The spacing is a fixture input, not a timing measurement. |
| Weight sensitivity | Declare fixed utility scales, runtime/maintainability weights and the required export token. Use the same observations under both weight sets. | The 80/20 weights favor `swift`; 20/80 favor `steady`. The `lossy` option has the highest raw score but fails the export gate in both cases. Runtime and maintainability values are stipulated, not observed. |
| Provenance | Supply the rename mapping, tag and release records, and explicit limits on time coverage. Match on canonical project and version while retaining the original names. | Join `toy-tiles` and `toy-grid` for `r1`; retain separate tag and release dates. Label the uncovered interval unknown, not inactive. |
| Connector declaration | Declare allowed operations and required return field types. Compare metadata only. | Reject a numeric `id` instead of a string and the undeclared `write` operation. The fixture does not register or invoke a connector. |

### Staged migration

Carry forward the decision and active-study pin from the [metadata parity check](#pinned-toy-comparison). Record export compatibility, a proposed notice date, a rollback owner, and follow-up. Only a compatible export and a review-only parity receipt with that plan support proposing a staged cutover for future work. A hold receipt, an incompatible export, or an incomplete plan blocks staging. In either case, defer the active study; nothing is switched, sent, or restored. The library migration and rollback check above independently compares the held export and add-on pin against the library baseline.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Offline software-selection decisions](#software-adoption-and-suitability)
- [Software selection evidence replay](#pinned-api-stored-response-and-reuse-evidence)
- [Offline software selection checks](#software-selection-readiness-and-reference-fixtures)
- [Offline software selection receipts](#scoped-capability-and-adoption-receipts)

<a id="version-matched-debug-evidence"></a>

## Version-matched debugging evidence

A troubleshooting note is a lead, not a compatibility result. Review only supplied offline records. Record the tool, exact version, revision, and platform of the failing run; then assess each note on two separate axes: source authority and fit to that pin. Reject a mismatched workaround even when it comes from an official source and quotes the same error. Retain an exact match as a lead, even if it comes from the community.

Before checking compatibility, write down a small fixture's input and independently known answer. Keep compatibility **unverified** unless a local receipt names the same note, exact pin, fixture ID and input, reports the exact expected output, and points to the observation in the local log. Preserve the note locator and the proof locator separately. A passing receipt verifies only that fixture, not general compatibility or the accuracy of other notes. If the receipt is missing, differs, or has no proof locator, keep the exact note as a lead without claiming a pass.

The [offline checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-software-selection/scripts/check-version-matched-debug-evidence.mjs) exports `checkVersionMatchedDebugEvidence` for the record below. It compares data only: it does not run a candidate or a workaround, contact a service, or open locators. The reviewer is responsible for checking that the supplied receipt and its locator represent a genuine local observation. Use exact `major.minor.patch` versions and full lowercase 40-hex revisions in these records. Locators name a supplied log and a single numbered line (`name.log#L12`).

### Synthetic example: signed difference

Both notes report `sample order not recognized`. The official workaround is for an obsolete version. The community note matches the target. The known answer for input `candidate=2; baseline=5` is `-3` (candidate minus baseline), not `3`. The following are invented offline records; their locators are illustrative, not file links.

```json
{
  "target": {"tool":"toy-delta","version":"2.1.0","revision":"1111111111111111111111111111111111111111","platform":"linux-x64"},
  "notes": [
    {
      "authority":"official",
      "pin":{"tool":"toy-delta","version":"1.9.0","revision":"2222222222222222222222222222222222222222","platform":"linux-x64"},
      "locator":"official-notes.log#L7",
      "excerpt":"sample order not recognized; use baseline first"
    },
    {
      "authority":"community",
      "pin":{"tool":"toy-delta","version":"2.1.0","revision":"1111111111111111111111111111111111111111","platform":"linux-x64"},
      "locator":"community-notes.log#L12",
      "excerpt":"sample order not recognized; label candidate and baseline"
    }
  ],
  "fixture":{"id":"signed-difference","input":"candidate=2; baseline=5","expected":"-3"},
  "receipt":{
    "noteLocator":"community-notes.log#L12",
    "pin":{"tool":"toy-delta","version":"2.1.0","revision":"1111111111111111111111111111111111111111","platform":"linux-x64"},
    "fixtureId":"signed-difference",
    "input":"candidate=2; baseline=5",
    "observed":"-3",
    "locator":"toy-fixture.log#L3"
  }
}
```

| Note locator | Authority | Fit | Decision | Compatibility |
|---|---|---|---|---|
| `official-notes.log#L7` | Official | Version and revision mismatch | Reject | Unverified |
| `community-notes.log#L12` | Community | Exact | Retain | Verified for this fixture: expected and observed `-3` at `toy-fixture.log#L3` |

Omit `receipt` or change its observed output to `3`: the community note remains relevant and retained, but compatibility is unverified and there is no passing proof.
