# Statistical diagnostic receipts

Run `node --test test/research-statistical-analysis/scripts/check-causal-receipts-and-measurement-handoffs.test.mjs` from the source checkout. For the standalone JSON ledger, run `node skills/research-statistical-analysis/scripts/check-causal-receipts-and-measurement-handoffs.mjs` from the checkout. All input records are fictional. The replay checks arithmetic and decision rules, not scientific support, native-tool behavior or real-world claims.

Reuse the staggered/cutoff calculations in [Design-specific causal blockers](design-specific-causal-blockers.md) and the weak-stage, pretrend and asymmetric-cutoff cases in the study-design bundle (checkout command: `node --test test/research-study-design/scripts/check-quasi-experimental-identification-and-handoff.test.mjs`). Do not treat the cutoff count screen as a validated density check. Use the assignment-integrity playbook's quota-versus-Bernoulli distinction; this new case has fixed quotas.

| Receipt | What to pin before replay | When to withhold |
|---|---|---|
| Staggered adoption | Planned and implemented time index, adopter, comparator IDs and comparator adoption dates; retain the implemented descriptive contrast in a standalone receipt with the frozen input digest. | Reject a mismatched clock or comparison, and identify the receipt field and any ineligible comparison IDs. |
| Instrument / cutoff | Keep exclusion rationale separate from strength; require density evidence separately from cutoff counts. Record required covariance alongside what the backend supports; retain supported first-stage and reduced-form results. | Missing exclusion evidence, missing density evidence or unsupported covariance each blocks the affected inference. Never silently downgrade clustered covariance. |
| Weekly interruption | Set interruption, baseline and recovery windows, concurrent-change flags, precision interval and a practical equivalence margin. | Flat is inconclusive if the intervention window overlaps a holiday, recovery is unresolved or the interval is too wide for the practical margin. The interval here is a supplied fictional input, not computed from the weekly counts. |
| Calibration | Pin the reference scope, revision, observed proxy and observed target in the calibration slice. Use piecewise linear interpolation only within support for matching scope. | Withhold an out-of-range estimate; do not promote an estimate to an observation or the calibration slice to a population. |
| Allocation | Count rows once at the prespecified randomization unit after applying frozen preassignment exclusions. Compare against exact quotas for this fixed-quota fixture. | Hold all outcome interpretation on mismatch. |
| Event and bin audit | Deduplicate by event ID, then apply the cut; retain each count. Compare each histogram's shape and exact edges independently. | Do not fit incompatible arrays. Toy columnar events and binned references are plain JSON; no native reader is exercised. |
| Survey | For each pooled cycle, record the eligible sample's required weight, strata and PSU identifiers; check that the external measure defines the same construct. | Report weight/design and construct failures separately. No population-level inference. |
| Score handoff | Join scores to labels by unique ID; pin method, set revision and score revision for both contrast and display inputs. | Withhold the handoff on unmatched IDs or a stale revision. This is an administrative-score example, not a biological scoring replay. |
| Classification metrics | Pin aggregate true/false counts and each assumed base rate. Use `sensitivity = TP/(TP+FN)`, `specificity = TN/(TN+FP)` and `LR+ = sensitivity/(1−specificity)`. For assumed rate `p`, `PPV = sensitivity·p / [sensitivity·p + (1−specificity)·(1−p)]`; this assumes the class-conditional rates transfer. Retain both denominators and mark division by zero undefined. | Do not substitute zero or infinity for an undefined reported ratio. No individual advice. |
| Reference mixture | Pin a two-channel, two-reference matrix and an exact convex-mixture observation; report determinant and residual. | Withhold fractions for a singular matrix or fractions outside the simplex. This bounded exact example is not a general noisy-mixture fitter. |

The score receipt covers only the ID and revision contract. The plant-expression and rendered-score example remains open: this packet uses administrative and generic quantitative records only and does not render scores.

```analysis-05-v1
{
  "revision":"fictional-admin-r1",
  "did":{"periods":[0,1,2,3],"target":3,"plan":{"clock":"term","comparison":"never-treated","ids":["archive"]},"rows":{"early":{"at":2,"points":[10,11,14,17]},"late":{"at":3,"points":[20,21,22,28]},"archive":{"at":null,"points":[30,31,32,33]}},"implementations":{"clean":{"clock":"term","ids":["archive"]},"clock":{"clock":"upload-order","periods":[0,1,3,2],"ids":["archive"]},"cohort":{"clock":"term","ids":["late"]}}},
  "iv":{"designRevision":"encouragement-plan-r1","requiredCovariance":"cluster","clusterUnit":"branch","strengthScreen":10,"blocks":[[0.4,0.8],[0.6,1.2],[0.4,0.8],[0.6,1.2]],"cases":{"exclusion":{"exclusion":null,"covariances":["cluster"]},"covariance":{"exclusion":"assumed-in-fixture-design","covariances":["iid"]}}},
  "rd":{"cutoff":0,"scores":[-2,-1,1,2],"densityEvidence":null},
  "weekly":{"rows":[{"week":1,"window":"baseline","count":2},{"week":2,"window":"interruption","count":2,"concurrent":"holiday"},{"week":3,"window":"recovery","count":2}],"expectedRecoveryWeeks":2,"interval":[-3,3],"margin":1},
  "proxy":{"calibrationRevision":"archive-cal-r1","scope":"training-cards","slice":[[1,12],[3,8],[5,4]],"queries":[2,5,6]},
  "allocation":{"unit":"registration","planned":[50,50],"batches":[["C",1,70],["T",71,100],["T",101,101]],"exclusions":["r101"]},
  "events":{"revision":"counter-export-r1","referenceRevision":"reference-r1","min":2,"rows":[["e1",2],["e2",5],["e1",2],["e3",1]],"edges":[2,4,6],"backgrounds":{"compatible":{"edges":[2,4,6],"bins":[1,2]},"edges":{"edges":[2,3,6],"bins":[1,2]},"shape":{"edges":[2,4,6],"bins":[1]}}},
  "survey":{"cycles":[{"id":"c1","required":"exercise-weight","applied":"all-visit-weight","strata":"stratum","psu":"cluster"},{"id":"c2","required":"exercise-weight","applied":"exercise-weight","strata":"stratum","psu":"cluster"}],"construct":"practice-completion","external":"registration-intent"},
  "scores":{"method":"weighted-workshop-score","setRevision":"rubric-r2","scoreRevision":"score-r4","columns":[["b",7],["a",4]],"labels":{"clean":[["a","X"],["b","Y"]],"missing":[["a","X"]],"mismatched":[["a","X"],["c","Y"]]},"contrast":{"setRevision":"rubric-r2","scoreRevision":"score-r4"},"render":{"setRevision":"rubric-r2","scoreRevision":"score-r4"}},
  "metrics":{"tp":8,"fn":2,"tn":10,"fp":0,"baseRates":[0.2,0.7]},
  "mixture":{"clean":{"refs":[[2,1],[1,3]],"observed":[1.25,2.5]},"ambiguous":{"refs":[[2,1],[2,1]],"observed":[2,1]}}
}
```
