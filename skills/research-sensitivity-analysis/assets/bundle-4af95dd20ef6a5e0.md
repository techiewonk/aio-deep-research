# Recorded sensitivity checks

Use the sibling `scripts/check-bundle-4af95dd20ef6a5e0.mjs` for bounded checks on fictional or already recorded inputs. It exports Node functions; it does not run external analyses or update claim state. The commands below run from the checkout root and need only Node.

## Reconcile a frozen specification grid

```sh
node --input-type=module -e "import {freezeGrid,compareReceipts} from './skills/research-sensitivity-analysis/scripts/check-bundle-4af95dd20ef6a5e0.mjs'; const grid=freezeGrid('sorting/signed-count/r1',['all','ordinary','event'],2); const row=(id,estimate)=>({id,status:'estimated',estimate}); const inputs=[['a',[row('all',0),row('ordinary',5),row('event',8),row('morning',12)]],['b',[row('all',2),row('ordinary',8)]]]; console.dir(compareReceipts(grid,inputs.map(([id,rows])=>({id,gridSha256:grid.sha256,rows}))),{depth:null});"
```

- Freeze the ordered cells, absolute tolerance, and comparison context before comparing results. The context key should resolve to the exact specification definitions, metric and orientation, unit, evaluation, and input revisions. The local digest binds the supplied key, IDs, and tolerance; it does not authenticate the receipts or establish when a plan was registered. Use the `preregistered` label only with independent plan-timing evidence; it denotes declared plan membership in the toy example.
- Both supplied receipts must name the same grid digest. Each row records an integer estimate or an explicitly failed attempt with no estimate. An absent row remains `missing`; zero is an estimate. Here `event` is present in the plan but missing in `b`, `ordinary` differs by 3 at tolerance 2, and `morning` remains exploratory. Do not choose between receipts based on their estimates.
- `scoreReplayAnswer(report, rows)` applies the same four checks to each supplied structured answer: cell set, provenance labels, parity, and the per-runtime observations. A wrong label fails the answer even if the other three checks pass. This does not score unrestricted prose, generate answers, or validate live human or model behavior. The sample receipts are fictional; no cross-runtime execution or native parity was established.

## Check proxy dependence and decision flips

```sh
node --input-type=module -e "import {compareProxies,finiteFlip,bracketFlip} from './skills/research-sensitivity-analysis/scripts/check-bundle-4af95dd20ef6a5e0.mjs'; console.log(compareProxies(100,[{id:'count',estimate:90,biases:['sample']},{id:'audit',estimate:160,biases:['observer']},{id:'log',estimate:95,biases:['sample']}])); console.log(finiteFlip([-1,0,1,2],0,[[0,false],[1,false],[2,true]])); console.log(bracketFlip([{point:1.75,decision:false},{point:2,decision:true}],0.25));"
```

Compare proxies only after aligning their estimands and units. Shared recorded bias keys connect proxies into groups, including through chains. Two groups are not evidence of independence. Estimates of 90 and 160 straddle 100; the 95 proxy shares the 90 proxy's bias, and the check emits no pooled estimate.

On the declared integer grid, distance is `|point - baseline|`. A flip occurs at 2, but the run at −1 is absent, so minimality is withheld. If both distance-one cases are observed and retain the baseline decision, 2 is minimal **on that grid**. The continuous check reports the supplied opposite-decision endpoints, observed width and tolerance in the same units. It compares Node numeric values, not exact real-number quantities, and does not extrapolate or prove a unique boundary.

## Keep causal checks attached to the claims they test

Supply `falsificationWorklist(claims, checks)` with exact `claimRevision` keys and a `required` list of `{id, kind}` per revision. Use kinds `pre-trend`, `placebo-timing`, `instrument`, `negative-control`, or `mechanism`. Reference an observed check by `{claimRevision, id, status, evidenceRef}`. A diagnostic can be `passed` or `failed`; a mechanism can `support` only through the recorded status `supports` (otherwise `does-not-support`). An omitted or explicitly `unperformed` check has no evidence reference. Verify the design's required checks separately. A favorable mechanism does not clear a failed negative control, and absence of an instrument diagnostic does not clear the linked estimate. This worklist never grants causal clearance.

```sh
node --input-type=module -e "import {placeboInTime} from './skills/research-sensitivity-analysis/scripts/check-bundle-4af95dd20ef6a5e0.mjs'; console.log(placeboInTime({series:[0,0,1,1,1,1,1,1,4,4],treatment:8,dates:[2,5,7],width:2}));"
```

Time points are zero-based; the treatment or placebo index is the first point of the post window. Apply the same post-minus-pre mean at each supplied date. A placebo must have both full windows before treatment. The observed shift is 3, the eligible placebos are 1 and 0, and date 7 is excluded. The pre-treatment values form a descriptive reference, not a calibrated sampling null: time dependence and date selection are not adjusted. If no date qualifies, report no reference, not a zero effect. A shift outside the reference is not causal assurance.

## Replay only a justified frozen search

```sh
node --input-type=module -e "import {freezeGrid,replayPairedNull} from './skills/research-sensitivity-analysis/scripts/check-bundle-4af95dd20ef6a5e0.mjs'; const g=freezeGrid('paired-sorting/signed-count/r2',['all','ordinary'],2), pairIds=['alpha','beta','gamma']; const row=(id,values)=>({id,status:'estimated',contrasts:values.map((difference,i)=>({pairId:pairIds[i],difference}))}); console.dir(replayPairedNull(g,{assignment:'independent-fair-within-pair-randomization',pairIds,attempts:[row('all',[1,2,3]),row('ordinary',[2,-2,0])]}),{depth:null});"
```

This check is restricted to 2–12 fixed pairs and at most 64 planned cells with common pair membership and fixed, sign-equivariant treatment-minus-control contrasts in comparable units. For the sharp no-effect null under independent fair assignment within each pair, enumerate the `2^n` assignments. Use the same sign for a given pair in **every** cell and recompute the maximum absolute mean over the entire planned grid. All means share a denominator, so the reported histogram uses unrounded absolute sums as keys. The example gives an observed maximum of `6/3` and an inclusive tail fraction of `2/8`. The fraction is exact conditional on the stated toy design, not evidence that another design meets those conditions.

An incomplete grid retains every planned cell, failed attempt (with reason), and exploratory attempt but withholds calibration. Exploratory observations never enter the planned maximum. A malformed contrast or changed pair membership is rejected rather than filled with zero. This is not a replay of arbitrary fitted estimators, a general permutation test, or a substitute for verifying assignment, provenance, or source data outside the checker.
