# research-sensitivity-analysis references

Worked examples and method guides for the research-sensitivity-analysis skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="frozen-grid-and-falsification-sensitivity"></a>

## Recorded sensitivity checks

Use the sibling `scripts/check-frozen-grid-and-falsification-sensitivity.mjs` for bounded checks on fictional or already recorded inputs. It exports Node functions; it does not run external analyses or update claim state. The commands below run from the checkout root and need only Node.

### Reconcile a frozen specification grid

```sh
node --input-type=module -e "import {freezeGrid,compareReceipts} from './skills/research-sensitivity-analysis/scripts/check-frozen-grid-and-falsification-sensitivity.mjs'; const grid=freezeGrid('sorting/signed-count/r1',['all','ordinary','event'],2); const row=(id,estimate)=>({id,status:'estimated',estimate}); const inputs=[['a',[row('all',0),row('ordinary',5),row('event',8),row('morning',12)]],['b',[row('all',2),row('ordinary',8)]]]; console.dir(compareReceipts(grid,inputs.map(([id,rows])=>({id,gridSha256:grid.sha256,rows}))),{depth:null});"
```

- Freeze the ordered cells, absolute tolerance, and comparison context before comparing results. The context key should resolve to the exact specification definitions, metric and orientation, unit, evaluation, and input revisions. The local digest binds the supplied key, IDs, and tolerance; it does not authenticate the receipts or establish when a plan was registered. Use the `preregistered` label only with independent plan-timing evidence; it denotes declared plan membership in the toy example.
- Both supplied receipts must name the same grid digest. Each row records an integer estimate or an explicitly failed attempt with no estimate. An absent row remains `missing`; zero is an estimate. Here `event` is present in the plan but missing in `b`, `ordinary` differs by 3 at tolerance 2, and `morning` remains exploratory. Do not choose between receipts based on their estimates.
- `scoreReplayAnswer(report, rows)` applies the same four checks to each supplied structured answer: cell set, provenance labels, parity, and the per-runtime observations. A wrong label fails the answer even if the other three checks pass. This does not score unrestricted prose, generate answers, or validate live human or model behavior. The sample receipts are fictional; no cross-runtime execution or native parity was established.

### Check proxy dependence and decision flips

```sh
node --input-type=module -e "import {compareProxies} from './skills/research-sensitivity-analysis/scripts/check-frozen-grid-and-falsification-sensitivity.mjs'; console.log(compareProxies(100,[{id:'count',estimate:90,biases:['sample']},{id:'audit',estimate:160,biases:['observer']},{id:'log',estimate:95,biases:['sample']}]));"
```

Compare proxies only after aligning their estimands and units. Shared recorded bias keys connect proxies into groups, including through chains. Two groups are not evidence of independence. Estimates of 90 and 160 straddle 100; the 95 proxy shares the 90 proxy's bias, and the check emits no pooled estimate.

For the finite grid and continuous bracket, use the [sensitivity flip-boundary reference](#sensitivity-flip-boundary).

### Keep causal checks attached to the claims they test

Supply `falsificationWorklist(claims, checks)` with exact `claimRevision` keys and a `required` list of `{id, kind}` per revision. Use kinds `pre-trend`, `placebo-timing`, `instrument`, `negative-control`, or `mechanism`. Reference an observed check by `{claimRevision, id, status, evidenceRef}`. A diagnostic can be `passed` or `failed`; a mechanism can `support` only through the recorded status `supports` (otherwise `does-not-support`). An omitted or explicitly `unperformed` check has no evidence reference. Verify the design's required checks separately. A favorable mechanism does not clear a failed negative control, and absence of an instrument diagnostic does not clear the linked estimate. This worklist never grants causal clearance.

```sh
node --input-type=module -e "import {placeboInTime} from './skills/research-sensitivity-analysis/scripts/check-frozen-grid-and-falsification-sensitivity.mjs'; console.log(placeboInTime({series:[0,0,1,1,1,1,1,1,4,4],treatment:8,dates:[2,5,7],width:2}));"
```

Time points are zero-based; the treatment or placebo index is the first point of the post window. Apply the same post-minus-pre mean at each supplied date. A placebo must have both full windows before treatment. The observed shift is 3, the eligible placebos are 1 and 0, and date 7 is excluded. The pre-treatment values form a descriptive reference, not a calibrated sampling null: time dependence and date selection are not adjusted. If no date qualifies, report no reference, not a zero effect. A shift outside the reference is not causal assurance.

### Replay only a justified frozen search

```sh
node --input-type=module -e "import {freezeGrid,replayPairedNull} from './skills/research-sensitivity-analysis/scripts/check-frozen-grid-and-falsification-sensitivity.mjs'; const g=freezeGrid('paired-sorting/signed-count/r2',['all','ordinary'],2), pairIds=['alpha','beta','gamma']; const row=(id,values)=>({id,status:'estimated',contrasts:values.map((difference,i)=>({pairId:pairIds[i],difference}))}); console.dir(replayPairedNull(g,{assignment:'independent-fair-within-pair-randomization',pairIds,attempts:[row('all',[1,2,3]),row('ordinary',[2,-2,0])]}),{depth:null});"
```

This check is restricted to 2–12 fixed pairs and at most 64 planned cells with common pair membership and fixed, sign-equivariant treatment-minus-control contrasts in comparable units. For the sharp no-effect null under independent fair assignment within each pair, enumerate the `2^n` assignments. Use the same sign for a given pair in **every** cell and recompute the maximum absolute mean over the entire planned grid. All means share a denominator, so the reported histogram uses unrounded absolute sums as keys. The example gives an observed maximum of `6/3` and an inclusive tail fraction of `2/8`. The fraction is exact conditional on the stated toy design, not evidence that another design meets those conditions.

An incomplete grid retains every planned cell, failed attempt (with reason), and exploratory attempt but withholds calibration. Exploratory observations never enter the planned maximum. A malformed contrast or changed pair membership is rejected rather than filled with zero. This is not a replay of arbitrary fitted estimators, a general permutation test, or a substitute for verifying assignment, provenance, or source data outside the checker.

<a id="joint-sensitivity-envelope-and-experiment-gates"></a>

## Sensitivity analysis: three bounded checks

From the checkout root, run the fictional cart-sorting examples with Node.js:

```sh
node skills/research-sensitivity-analysis/scripts/check-joint-sensitivity-envelope-and-experiment-gates.mjs
```

The command prints four synthetic receipts. The script also exports the named checks and fixture builders. These examples complement the recorded primary/alternative handoff; they do not amend a primary result, analysis ledger, or claim status.

### Completed-experiment gate

`confirmatoryGate({ plan, run })` compares a fixed-final plan with supplied records for a simple two-arm, unweighted, one-record-per-unit analysis. Declare the family identifier, unique hypothesis IDs and adjustment label, one final checkpoint, the intended analysis unit IDs and estimand, allocation target and tolerance in basis points, and upper-limit guardrails. Supply the observed family, every analysis look (including stop), actual stop, assigned arm counts, panel IDs and their estimands, unit IDs and denominators, and the guardrail observations. Use consistent checkpoint units and frozen metric and estimand IDs. Allocation compares exact ratios to an inclusive tolerance; it is not a sample-ratio mismatch test.

The example preserves a nominally favorable result (effect `3`, nominal p-value `0.01`) but returns `nonconfirmatory`: the detail population and denominator differ (`4` versus `3`), checkpoint `2` was not declared, and misroutes (`1`) exceed the allowed maximum (`0`). Missing and observed-zero guardrails are distinct. `no-recorded-blockers` is not confirmatory approval: the checker does not authenticate predeclaration or log completeness, determine statistical validity, calculate multiplicity adjustments, support planned interim looks, or authorize a decision. Check those separately rather than filling missing records from favorable results.

### Joint sensitivity receipt

`jointPlan(weights)` and `jointReceipt(weights, scenarios)` use a deterministic two-level, two-factor design. The four coordinates are ordered `(-1,-1), (-1,1), (1,-1), (1,1)`. Supply four joint weights in integer parts per thousand with balanced marginals, then one complete bounded integer response vector per named scenario, nominal first. Record the design, responses, scenario rationale, and source revisions separately. The design hash pins only the serialized design settings, not the response inputs or their provenance.

In the nominal vector `[2,-4,-2,4]`, the balanced factorial contrasts recover an interaction coefficient of `3`, whose variance component under the **balanced** law is `9`. That component is not a variance attribution under the coupled law. Compare the same nominal vector under coupled weights `[480,20,20,480]` and independent weights `[250,250,250,250]`: the 5th to 95th percentile endpoints are `[2,4]` and `[-4,4]`, respectively, using the smallest response whose cumulative mass reaches each cutoff. These are discrete distribution quantiles, not confidence intervals. One-axis checks cannot recover paired mass. The alternative response vector swaps the first-ranked absolute main effect; both factors span ranks `1–2` across the specified scenarios. By the declared rule, measure both together unless one factor is first in every scenario. Rank ranges describe these scenarios only, not sampling uncertainty or probability of a rank.

### Validity envelope and model agreement

`validityEnvelope({ axes, monitor, observations })` takes two ordered numeric axes, a monitoring variable with a unit, an estimand and maximum, and at most one comparable lower/upper interval per grid point. Supply bounds in the declared unit; the estimand identifier must match exactly. A cell passes only when its upper bound is at or below the maximum, fails only when its lower bound is above it, and is uncertain otherwise. A missing observation is unchecked. Record how bounds were obtained and their coverage separately; the checker does not estimate them.

The supplied monitor is sorting delay, maximum `10` seconds per assigned cart. Both single-axis shifts `(1,0)` and `(0,1)` pass, but `(1,1)` fails (`[11,13]`); the two neighboring pass/fail pairs bracket the transitions between tested levels `0` and `1`. The stress interval `[9,11]` at `(1,2)` is uncertain, and the high-high corner `(2,2)` remains unchecked despite passing edge cells `(2,0)` and `(0,2)`. The receipt does not interpolate, assume monotonicity, or claim a continuous failure region.

`modelConvergence` applies the same rules across named model observations on the same grid. The first level of each axis defines the baseline; record model assumptions and a non-baseline stress cell per assumption being investigated. Models `a` and `b` pass at baseline under a shared arrival-mix assumption; `c` fails. Neither agreeing model reports the designated stress cell `(2,2)`. Their agreement is conditional on an unstressed shared assumption, not independent confirmation. Even when both supply a stress result, the checker does not infer model independence.

No external, human, native-tool or cross-runtime verification is claimed.

<a id="paired-uncertainty-and-search-integrity"></a>

## Paired uncertainty and search integrity

Run the shared fictional cart-sorting fixture from the checkout root:

```sh
node --test test/research-sensitivity-analysis/paired-uncertainty-and-search-integrity.test.mjs
```

The fixture exercises the same skill's [joint sensitivity receipt](#joint-sensitivity-receipt) and extends it with a decision-loss comparison and a specification-search audit. The two audit outputs answer different questions: the roster shows which runs were recorded; the known-null replay shows what the declared two-branch rule does under a toy null. Neither changes the registered result.

### Paired input uncertainty and measurement priority

Use the existing four-cell design and its design digest. With cells `(-1,-1), (-1,1), (1,-1), (1,1)`, masses `[480,20,20,480]` represent positively correlated inputs with balanced marginals. The independence comparison changes only the masses to `[250,250,250,250]`. The existing nominal response gives paired 5th–95th quantiles `[2,4]`, versus `[-4,4]` under independence. The balanced factorial interaction variance component is `9`; that is not an attribution under the coupled law. The digest pins design settings, not responses or their provenance.

For the decision extension, use two declared response models: nominal `4x + y + 3xy` and alternate `x + 4y + 3xy`. One-axis contrasts through `(0,0)` give nominal slopes `4` and `1`. They predict `5` at `(1,1)` if combined additively, missing the paired response `8`. The factorial contrast recovers the known interaction coefficient `3`.

Predict whether the response is nonnegative. With symmetric error loss, take the more probable outcome in each measured group; a tie gives the same loss for either action. Rank exact, equally costly measurements by the reduction in expected decision errors. Under the paired law the unmeasured error mass is `500/1000` in both scenarios. In the nominal model, observing `x` reduces it by `500/1000` and observing `y` by `460/1000`; the alternate reverses this order. Both ranks therefore span `1–2`. Take a unique first choice shared by all scenarios; if ranks reverse or tie, measure both. These ranges describe only the declared scenarios, not the probability of a rank. The quantiles describe the modeled output distribution, not a confidence interval.

### Specification search and stopping

The frozen roster has six eligible paths, including the registered primary. Four supplied runs leave `window-b` and `window-e` missing. List them by ID and withhold the audit verdict; keep the registered estimate `0` and decision `do-not-reject` separate. The checker uses the existing multiverse ledger to validate present runs, but uses the full eligible roster to detect missing runs. A recorded failure is distinct from an omission and also withholds the verdict. Even a complete supplied roster does not establish that all eligible choices were declared or that the record was registered on time.

The separate known-null exercise uses seed `202701` and `1024` modeled replicates. Each branch has 40 equiprobable signed scores, and a two-sided tail tick of `21 - abs(score)` in twentieths. The predetermined rule checks `first-look` against tick `1` (`0.05`); only if that branch does not reject does it check `fallback` at the same threshold. The trace records both branch slots, marking an unreached fallback rather than reporting its hidden draw. It keeps the first-look estimate and decision even when the fallback rejects. On the exact grid of `1600` independent pairs, the fixed first look rejects `80` times (`0.05`); replaying the stopping rule gives `156` (`0.0975`). The seeded counts are separate from this exact, selection-adjusted null benchmark. Neither calibrates the incomplete six-path roster or establishes a result for real data.

<a id="sensitivity-flip-boundary"></a>

## Sensitivity flip boundary

Use `reportFlipBoundary({ grid, baseline, runs, endpoints, tolerance })` from [the flip-boundary checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-sensitivity-analysis/scripts/check-sensitivity-flip-boundary.mjs) to report a grid flip and a continuous bracket together. The checker also exports `finiteFlip(grid, baseline, runs)` and `bracketFlip(endpoints, tolerance)` for separate checks on recorded inputs. It does not run an analysis or update claim state.

### Finite grid

Supply a declared grid of distinct integer points (absolute value at most `1_000_000_000`) and recorded Boolean decisions in `runs` (`[point, decision]` pairs). Include the baseline in both the grid and the runs. Distance is `|point - baseline|`. An unrun cell has no observed decision: report the nearest **observed** flip, but call it minimal **on that grid** only if every closer cell was run and retained the baseline decision.

In the fictional fixture, the continuous score is `setting - 1.875`, and a nonnegative score yields `true`. On the declared integer grid, the observed flip is at `2`, distance two from baseline `0`. The closer cell `-1` was not run, so the report does not call that flip minimal. If both distance-one cases are observed and retain the baseline decision, `2` is minimal on that grid.

### Continuous bracket

Supply two ordered `endpoints` (`{ point, decision }` records) with finite points and opposite Boolean decisions, and a finite positive tolerance. The width and tolerance are expressed in the same units as the setting. The check compares Node numeric values, not exact real-number quantities. It does not establish a unique crossing or global minimality or extrapolate beyond the bracket. The combined report explicitly labels unsampled crossings outside the bracket `unknown`.

The continuous bracket is `[1.75, 2]`: the lower outcome is `false`, the upper outcome is `true`, and its width of `0.25` meets the tolerance of `0.25`. The bracket remains valid but misses the width target at a tolerance of `0.125`.

### Replay

From the checkout root, exercise the two checks separately or replay the shared fixture:

```sh
node --input-type=module -e "import {finiteFlip,bracketFlip} from './skills/research-sensitivity-analysis/scripts/check-sensitivity-flip-boundary.mjs'; console.log(finiteFlip([-1,0,1,2],0,[[0,false],[1,false],[2,true]])); console.log(bracketFlip([{point:1.75,decision:false},{point:2,decision:true}],0.25));"
node --test test/research-sensitivity-analysis/scripts/check-sensitivity-flip-boundary.test.mjs
```

For bias groupings and other checks on recorded inputs, see [Recorded sensitivity checks](#check-proxy-dependence-and-decision-flips).

<a id="specification-and-cohort-sensitivity"></a>

## Specification and cohort sensitivity receipts

These checks use fictional sorting records. The receipts preserve what's registered, what's recorded, and what's missing. They do not authenticate a registration, attest to observed activity, grant consent, benchmark a system, or make a release decision.

### Audit the specification search

Freeze the estimand, three binary axes, incompatibility rules, and one eligible primary before tallying results. Option indices form the specification IDs. Match runs to the frozen roster and distinguish excluded combinations, eligible omissions, and recorded failures. Use the existing multiverse ledger for recorded-run validation and the existing reporting audit for omissions and role labels. Keep the primary in the receipt even if the draft drops it; keep post-hoc runs exploratory even when their estimates look favorable. In this toy example only, `null` labels an exactly zero estimate, not a statistical or equivalence conclusion.

In the shared fixture, combining window, analysis unit, and summary yields eight combinations. Batch calibration is unavailable, excluding `011` and `111`. Of six eligible specifications only four are recorded. `010` and `101` are missing; the audit verdict is withheld. The primary `000` remains registered with a zero result. The draft both omits `000` and tries to promote favorable post-hoc specification `100`; these are separate flags. `complete-ledger-only` means the supplied roster and draft pass these bounded checks, not that the analysis itself is valid.

### Replay a recorded branch rule under a toy null

Use the supplied branch log, not a reconstructed rule inferred from favorable results. The fixture fixes a seed and seven synthetic pairs of null draws, consuming both draws on every trial. It uses a fixed 0.05 toy rejection threshold and classifies each primary draw into one of three branches. Count primary rejections and routed selections separately. The modeled counts are two and three, respectively; they are not estimates of a real false-positive rate. If any branch is unrecorded, including one not reached by that seed, withhold the replay result and do not return partial counts.

### Check selection and proxy sensitivity

The fictional study design freezes cohort membership, comparator eligibility, and both cutoffs. Eligibility comes from the design roster, not the measurement rows. First apply roster eligibility, then remove entries with separately documented measurement anomalies, then apply each identical proxy threshold to both arms. Slot count is an imperfect capacity proxy because it ignores slot size. Keep reasons and composition (IDs and counts by cart type) visible at each step; the exclusions and each cutoff can change who is represented.

The anomalous duplicate tally changes candidate composition from one compact and two wide carts to one compact and one wide cart. The out-of-window comparator never becomes eligible. At thresholds of at least 3 and at least 8 slots, the candidate-minus-comparator mean contrast changes from +0.5 to −4. Withhold any stable-direction claim; the two contrasts describe distinct selected cohorts and do not identify a causal effect. A cutoff with an empty arm cannot yield a direction.

### Local replay

From the checkout root, run `node --test test/research-sensitivity-analysis/scripts/check-specification-and-cohort-sensitivity.test.mjs`.

<a id="specification-multiverse-and-reporting-audit"></a>

## Specification and reporting checks

From the checkout root, run the synthetic examples and the existing sensitivity handoff checks with Node:

```sh
node --test test/research-sensitivity-analysis/scripts/check-specification-multiverse-and-reporting-audit.test.mjs test/research-sensitivity-analysis/scripts/check-sensitivity-handoff.test.mjs
```

The companion module at `skills/research-sensitivity-analysis/scripts/check-specification-multiverse-and-reporting-audit.mjs` exports functions for normalized records. It is not a command-line parser. The examples use fictional data and supplied revision locators; these locators do not authenticate artifacts or establish registration timing.

### Compare fits on the right rows

- `specificationLedger([original, common, adjusted])` records each frozen fit in a separate slot. Supply unique row IDs, the reported count, coefficient, interval (`null` if unavailable), SE if recorded, fixed effects, clustering, a common estimand key, blocks and a source locator. The common baseline must keep the original model blocks and use a subset of the original rows. The adjusted fit must use the same common rows and append one block. A missing SE becomes `null` with status `unknown`; a recorded zero stays zero.
- Read `sample` as restricted baseline minus original baseline, and `sameSampleAdjustment` as adjusted minus restricted baseline. The total includes both changes; neither contrast establishes a causal effect of changing the model. If the estimand, fixed effects or clustering have changed, record those as separate specification changes, not as this one-block comparison.
- `refitCartLedger(rows, source)` demonstrates the refit for bounded synthetic rows (`id`, `x` coded `−1/+1`, integer `y`, `z` coded `0/1` or missing). It uses intercept OLS without fixed effects or clustering. The slope is per coded unit of `x`, not the full `−1` to `+1` contrast. Use original rows for the first fit and complete rows for both remaining fits. Zero `z` is observed. The example drops 20 of 28 rows and gives slopes `9`, `4`, and `2`; the refit does not compute intervals or SEs. Do not equate these refits with the separate frozen source rows that carry fixed-effects, clustering and interval metadata.
- `multiverseLedger(plan, runs)` preserves predeclared plan order. Supply one admissible primary, a shared estimand on eligible plan and run rows, one completed or failed record per admissible specification, and reasons for exclusions. A failed run is distinct from an estimate of zero. Ineligible specifications have no run; the output does not rank by typicality or significance.

### Check reporting and references

- `auditReporting(plan, ledger, draft)` joins normalized rows by specification ID. Freeze the plan roles and ledger outcomes before comparing to draft roles. Preserve the three source locators where available. A registered outcome recorded as `null` can be flagged as omitted; the checker does not label a result null from a p-value. Labeling a later alternative confirmatory is a separate discrepancy. Keep correctly labeled exploration in its own list. Free-text extraction and verification of actual registration are not included.
- `reviewReference({ frozen, observed, alert })` compares the supplied ID and revision of a frozen reference to the ID and revision associated with a fictional table, and retains the alert's row locator. A mismatch blocks comparison; a match establishes only reference identity. This does not calculate a welfare score, forecast, or make any endpoint decision. Native welfare assessment, human review and approved endpoint decisions are outside the check.
- `describeToyDistribution(values)` reports counts relative to uniform expectations for `[0, .04)`, `[.04, .05)`, and `[.05, .06)`. The seeded fixtures contrast uniform values, a localized boundary distortion, and broad excess from a simulated follow-up subset. These shape labels describe only the inspected windows. They are not a calibrated inferential test and cannot identify a reporting or continuation mechanism or attribute individual misconduct.
- `omissionReport({ baseline, roster, runs }, draftSentence)` reconciles completed leave-one-out runs against the expected study IDs, run locators and synthesis context. It reports the largest absolute change in supplied point estimates (ties at Node number precision are retained), with the source interval for each selected run. The draft check compares exactly with the generated sentence; unsupported wording is not verified. Review arbitrary prose manually. The helper does not fit or verify a native meta-analysis, change the synthesis method, or infer causation from influence.

Keep real data permissions, native-runtime results, artifact authenticity, cross-runtime agreement and human or external decisions open unless you have separate evidence.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Recorded sensitivity checks](#frozen-grid-and-falsification-sensitivity)
- [Specification and reporting checks](#specification-multiverse-and-reporting-audit)
- [Sensitivity analysis: three bounded checks](#joint-sensitivity-envelope-and-experiment-gates)
- [Paired uncertainty and search integrity](#paired-uncertainty-and-search-integrity)
- [Sensitivity flip boundary](#sensitivity-flip-boundary)
- [Specification and cohort sensitivity receipts](#specification-and-cohort-sensitivity)
