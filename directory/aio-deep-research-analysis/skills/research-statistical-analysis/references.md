# research-statistical-analysis references

Worked examples and method guides for the research-statistical-analysis skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="amount-and-scope-normalization-replay"></a>

## Amount and scope normalization replay

Use this replay when comparing financial or resource amounts across different years, currencies, or counted populations. All records in this fixture are fictional administrative examples; multipliers and exchange rates are declared assumptions, not measured market rates.

### Method and observables

- Declare the currency, price year, unit (fictional thousands here), and counted population or segment list for each estimate.
- Pin multipliers, their direction, and application order: rebase the source currency from `factor.from` to `target.year` using its source-price index first, then convert from `fx.from` to `target.currency` at the `target.year` exchange rate (`fx.year === target.year`).
- Keep both the raw input amounts and each intermediate (`rebased`, `amount`). In this fixture:
  - Input 1 (`100` in currency `S`, year `2020`, segments `['reading', 'drawing']`) rebases by `1.25` to `125` and converts by `2` to `250` in currency `N`, year `2025`.
  - Input 2 (`200` in currency `N`, year `2023`, segments `['drawing', 'music']`) rebases by `1.125` to `225` and converts by `1` to `225` in currency `N`, year `2025`.

### Negative controls and scope comparability

- Reject misaligned factor years or reversed currency conversion directions (such as `from: 'N', to: 'S'` when converting from `S` to `N`) rather than silently inverting or applying rates out of order.
- Compare scopes separately. When segments overlap partially (`['drawing']`) and no segment-level breakdown or bridge is supplied, retain the normalized amounts (`250` and `225`) but mark the comparison **incomparable** (`gap: null`). Do not subtract, sum, or infer a growth rate across unbridgeable scopes.

### Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, measured conversion rates, or scientific support.

<a id="blocked-contrasts-and-keyed-coefficient-audits"></a>

## Fictional numeric metadata replay

From the checkout root, run the offline acceptance checks with Node.js:

```sh
node --test test/research-statistical-analysis/scripts/check-blocked-contrasts-and-keyed-coefficient-audits.test.mjs
```

The replay uses short integer arrays and invented `toy-*` labels. It does not read source data, call a provider, or write results. Each frozen criterion has separate original and consolidated checks; a passing toy check does not satisfy a requirement for data or methods outside the fixture.

| Check | What the fixture verifies | What it does not verify |
| --- | --- | --- |
| Contrast replay | Join sample labels by ID, reject unlabeled columns and a design with group and block aliased, and reverse the sign of a nonzero contrast when its direction changes. Compare raw group means with equal-weighted within-block differences, then match the reordered tables by feature ID. Both plot-data payloads carry the exact run digest and adjusted rows; old-run payloads and altered points are rejected. | The original criteria requiring benign plant data or a plant count workflow remain open. The two payloads are not rendered plots. The block adjustment is descriptive, not a count-model fit or a multiplicity adjustment. |
| Association and trait alignment | Reject duplicate feature IDs, retain an inferred pooled association as uncertain and noncausal when the within-block summaries do not support it, align reordered trait labels by ID, and block missing samples. Summaries retain their declared module IDs and are explicitly exploratory and noncausal. | No network fitting or module discovery. The fixture checks interpretation and ID integrity only. |
| Coefficient orientation | Orient signed toy coefficient pairs and report descriptive ratios both including and excluding the declared discordant row. Identical retained ratios produce a quiet diagnostic without clearing validity. | The original criterion calling for human-trait coefficients remains open. No trait-specific estimates, instrumental-variable validation, or causal conclusions are provided. |

The sample/trait join reuses `alignScores` from `scripts/check-causal-receipts-and-measurement-handoffs.mjs`. The new fixture sets its own local revision labels for that call. The contrast digest is a check against stale or mismatched local payloads, not proof of source or provider authority.

<a id="blocked-count-contrast-handoff"></a>

## Blocked count contrast handoff

Match sample IDs exactly and preserve the approved order, reference and comparison direction. A group aliased with block has no adjusted contrast. Keep contrast identity separate from shrinkage and from the statistical adjustment family. These are fictional administrative counts, not native count-fit, normalization or render acceptance.

### Balanced Poisson and approximate shrinkage

Pin the reference and comparison levels, design columns, rank, and contrast ID; aliasing leaves the adjusted effect unavailable. In the toy equal-exposure success case, use a Poisson log-rate model with a balanced block effect; the declared contrast is new minus standard on the log scale. Check any adjusted and shrunken rows against the same contrast ID and ordered levels even when their signs happen to agree. Shrinkage changes the estimate, not the comparison. The toy shrinkage uses a zero-centered normal prior and a normal approximation to the log-rate likelihood, not a general count-model package.

### Paired count and projection

Require a common measurement and reference ID. Four complete variant–baseline batches support the narrow design; one arm per batch aliases the group with batch. The forward raw and shrunk point for forms are `2` and `1`. A two-sided sign test drops zero differences and tests fair signs under the toy null; Holm adjustment across both outcomes gives `0.25` for forms. The half-point shrinkage is illustrative, not a test adjustment or count-model fit. Reversing the contrast changes both point signs and the contrast ID, not the two-sided adjusted tests.

The separate [projection receipt](#incident-enrichment-and-count-projections) adjusts the complete two-outcome family before filtering. The full and filtered projections must preserve row lineage and the same adjusted values; the manifests are not figures.

<a id="catalog-score-and-regional-replays"></a>

## Fictional metadata integrity replay

From the checkout root, run `node --test test/research-statistical-analysis/scripts/check-catalog-score-and-regional-replays.test.mjs`. The test reads the single JSON block below and calls the owner’s local checker. It needs only Node.js, no external records or services.

- **Reference families:** Two toy label catalogs share a fictional plant-themed list, not a background. The combined plain-text figure labels each universe and shows a failed catalog without result marks or imputed zeros. The same background revision label with different contents must produce a different comparison family. The check reuses the owner's existing enrichment audit and its coverage and Holm rules.
- **Assigned scores:** The arithmetic mean of two fictional marker rows is a relative toy score, not a percentage or a native scoring implementation. Sample metadata controls display order, but scores are joined by ID. The contrast and text heatmap verify the same score and set pins. The heatmap includes exact values plus a glyph key; it carries method, relative scale and set version with each cell. Missing or mismatched labels block the affected output.
- **Regional offsets:** Peak offsets are reported separately. The delete-one peak offset range describes sensitivity to dropping one point; it is not a confidence interval. An interior maximum at least 10 above both immediate neighbors is flagged as isolated. Changed meaning codes and unequal windows each block a common cutoff.

These checks do not validate native enrichment or scoring packages, external catalog authority, actual observations, or production plotting and deployment.

```json
{
  "enrichment": {
    "list": { "revision": "plant-list-r1", "ids": ["fern-tag", "moss-tag", "reed-tag"] },
    "catalogs": [
      {
        "name": "catalog-one",
        "mapping": { "revision": "map-one-r1", "aliases": { "fern-tag": "tile-a", "moss-tag": "tile-b", "reed-tag": "tile-c" } },
        "library": { "revision": "terms-one-r1", "terms": { "shady": ["tile-a", "tile-b"], "sunny": ["tile-d"] } },
        "background": { "revision": "universe-one-r1", "ids": ["tile-a", "tile-b", "tile-c", "tile-d", "tile-e", "tile-f"] }
      },
      {
        "name": "catalog-two",
        "mapping": { "revision": "map-two-r1", "aliases": { "fern-tag": "card-a", "moss-tag": "card-outside" } },
        "library": { "revision": "terms-two-r1", "terms": { "dotted": ["card-a", "card-b"] } },
        "background": { "revision": "universe-two-r1", "ids": ["card-a", "card-b", "card-c", "card-d", "card-e"] }
      }
    ]
  },
  "scoring": {
    "matrix": {
      "revision": "matrix-r1",
      "columns": ["sample-b", "sample-d", "sample-a", "sample-c"],
      "rows": { "fern-mark": [3, 7, 1, 5], "reed-mark": [5, 9, 3, 7], "moss-mark": [9, 9, 9, 9] }
    },
    "set": { "revision": "marker-set-r1", "markers": ["fern-mark", "reed-mark"] },
    "labels": [
      { "id": "sample-c", "group": "second" },
      { "id": "sample-a", "group": "first" },
      { "id": "sample-d", "group": "second" },
      { "id": "sample-b", "group": "first" }
    ]
  },
  "regions": [
    { "region": "region-one", "term": "glimmer", "meaning": "code-one", "start": 10, "values": [1, 9, 2, 8, 3] },
    { "region": "region-two", "term": "gleam", "meaning": "code-two", "start": 20, "values": [5, 4, 19, 6] }
  ]
}
```

<a id="causal-design-acceptance"></a>

## Causal design acceptance

Check design evidence and uncertainty before using a fitted contrast. An implementation receipt, an assumption screen and an export reconciliation have different acceptance criteria. These examples test refusal and arithmetic on fictional records, not identification in actual data. The [design-bound inference replay](#results) is a separate frozen method-routing and display example.

### Staggered comparators and cutoff support

Start with the frozen [staggered adoption](#staggered-adoption-workshop-scheduling) and [score cutoff](#score-cutoff-workshop-badge) examples. Differential pretrends, asymmetric cutoff counts and missing density evidence are distinct: the count screen is not a validated density check. Compute staggered event time from observation period minus the group's adoption period; reconcile labels before estimation. Use a group/time contrast against cohorts still untreated at that time, never already-treated controls. Keep unsupported lags unavailable, even when nearby periods are supported. For cutoff sensitivity, record side counts and fitted jumps across prespecified bandwidths; check sorting/density and other local assumptions separately. In the toy cutoff example a narrow window lacks the support needed for a line on each side. Neither a successful wide-window fit nor an unchanged fitted jump overrides missing cutoff evidence.

The [clock and comparator receipt](#causal-receipts-and-measurement-handoffs) separately binds planned and implemented time indices and comparator IDs and adoption dates. A wrong clock or ineligible comparison can leave a descriptive implemented contrast but still blocks the planned claim.

### Weak instrument receipts

For an instrument, record the first-stage estimate and uncertainty separately from the substantive argument for exclusion. If the first stage is weak, do not rely on a Wald ratio interval. The fictional invitation example inverts the two-sided t test of the instrument slope in `outcome - beta*treatment` (Anderson–Rubin under the toy linear, homoskedastic independent-error reference model). Keep the complete confidence set, including unbounded or disconnected parts. A possible direct effect of an invitation on the outcome makes the exclusion argument unresolved; report the set only as conditional arithmetic, not as uncertainty about an identified causal effect.

Preserve supported first-stage and reduced-form results even when routine 2SLS is withheld. The [design receipt](#causal-receipts-and-measurement-handoffs) also treats required covariance as an independent gate: IID cannot stand in for required clustered covariance.

**First stage only.** Difference the two years within each of four firms. Regress the differenced exposure on an intercept and the differenced excluded instrument. The classical one-restriction F is `0.125` with residual df `2`, under the fixture's homoskedastic difference-level convention. This is below the toy threshold `10`, not a universal cutoff. Keep the failed diagnostic and warning attached to the illustrative reduced-form/first-stage ratio of `2`. A first stage alone does not establish exclusion, independence, or a causal conclusion. Duplicate panel keys are separately rejected in the [Check the panel key and uncertainty](references-2.md#check-the-panel-key-and-uncertainty).

**Finite paired null grid.** A finite-grid illustration tests the null via paired outcome gaps minus the candidate effect times paired uptake gaps, using the four-block `t(3)` reference. All five grid values are retained for the weak first stage, only `2` for the strong comparison. The grid is not a confidence interval and does not establish instrument validity; its calibration assumes independent, approximately normal block contrasts, alongside the stipulated assignment and exclusion for the toy null.

### Weekly interruption

See the [weekly interruption receipt](#causal-receipts-and-measurement-handoffs). Read intervention overlap (holiday), unresolved recovery and interval width against the practical margin as separate holds. A flat count does not establish equivalence. The interval is supplied, not fitted from the weekly counts.

### Cohort-time export binding

Freeze never-treated comparators only, matching four independent blocks at baseline `g−1` and the target period. Treated-minus-comparator changes are `[2,4,4,6]` early and `[5,7,9,11]` late. The fixture references are `4` with SE `sqrt(2/3)` and `8` with SE `sqrt(5/3)`; use the two-sided `t(3)` multiplier `3.182446305284263`. Hold late event time `1` because the comparator lacks the target period. Only supported rows feed the plot-point data. Audit point, interval, cohort and event time against each estimate ID; reject substitutions. This replay does not establish parallel trends, independence in a real panel, or causality. This four-block fixture fixes never-treated comparators; it does not replace the still-untreated comparator rule in [Staggered comparators and cutoff support](#staggered-comparators-and-cutoff-support).

### Overlap and ATT

Compare means within the two declared strata and weight the gaps by treated counts. The full-support estimate is `8/3`. Removing the high-stratum comparison leaves coverage `2/3`: hold the full ATT and keep `2` only as a supported-strata estimate. The acceptance evaluator commits the receipt, then compares the full estimate to a held-out toy effect; a small error cannot clear an overlap warning. The check illustrates sequencing, not secure concealment or proof of conditional exchangeability. See [Staggered comparators and cutoff support](#staggered-comparators-and-cutoff-support) and [Weak instrument receipts](#weak-instrument-receipts) for the separate design and covariance screens.

<a id="causal-design-diagnostics"></a>

## Causal design diagnostics

For observational and quasi-experimental estimates, the estimate is only as credible as the design's identifying assumption. Before reporting an effect, run the diagnostics for the design and report them with the estimate. These checks are tool-neutral; they apply whether the analysis runs in Python, R, or Stata.

| Design | Identifying assumption | Required diagnostics | Report |
|---|---|---|---|
| Difference-in-differences (two periods) | Treated and control groups would have followed parallel paths without treatment | Pre-period trends by group; placebo test on a pre-period "treatment" | Estimate with clustered uncertainty at the treatment-assignment level; pre-trend plot |
| Staggered adoption | Same as above, for each adoption cohort; no bias from comparing late to early adopters | An estimator robust to heterogeneous timing; event-study leads and lags; share of comparisons that use already-treated units | Event-study plot with leads; aggregation method stated |
| Event study | No anticipation; parallel trends | Lead coefficients jointly near zero; sensitivity to plausible trend violations | Leads and lags with intervals; reference period stated |
| Regression discontinuity | Units cannot precisely manipulate the running variable; other factors are continuous at the cutoff | Density test at the cutoff; covariate balance at the cutoff; bandwidth sensitivity; placebo cutoffs | Estimate with bandwidth, kernel, and polynomial order; plot of binned outcomes |
| Instrumental variables | The instrument affects the outcome only through the treatment and is as good as random | First-stage strength with a weak-instrument-robust test; argument for exclusion; over-identification test when there are several instruments | First stage, reduced form, and the IV estimate; the population whose effect is estimated (compliers) |
| Synthetic control | A weighted combination of donor units reproduces the treated unit before treatment | Pre-period fit; donor weights; placebo runs on each donor; leave-one-out donors | Gap plot; placebo distribution; inference from placebo rank |
| Matching or weighting | No unmeasured confounding; overlap between groups | Covariate balance after matching or weighting; overlap of propensity scores; trimming rule | Balance table; effective sample size; sensitivity to unmeasured confounding |
| Double or debiased machine learning | No unmeasured confounding; nuisance models good enough | Cross-fitting with stated folds; nuisance-model performance; stability across seeds and learners | Estimate with interval; learners used; variation across seeds |
| Panel fixed effects | Time-invariant unobserved confounders only | Which variation identifies the effect; within-unit variance of the treatment; clustered errors | Fixed effects included; cluster level; number of units contributing variation |

### Rules

- Choose the design before seeing outcome estimates, and record the choice with the analysis plan.
- A failed diagnostic is a result. Report it and narrow or withdraw the causal claim; do not drop the diagnostic.
- Report every specification run for the headline estimate, or say how specifications were selected.
- State the population the estimate applies to (all treated units, compliers, units near the cutoff) in the claim itself.

<a id="causal-receipts-and-measurement-handoffs"></a>

## Statistical diagnostic receipts

Run `node --test test/research-statistical-analysis/scripts/check-causal-receipts-and-measurement-handoffs.test.mjs` from the source checkout. For the standalone JSON ledger, run `node skills/research-statistical-analysis/scripts/check-causal-receipts-and-measurement-handoffs.mjs` from the checkout. All input records are fictional. The replay checks arithmetic and decision rules, not scientific support, native-tool behavior or real-world claims.

Reuse the staggered/cutoff calculations in [Design-specific causal blockers](#design-specific-causal-blockers) and the weak-stage, pretrend and asymmetric-cutoff cases in the study-design bundle (checkout command: `node --test test/research-study-design/scripts/check-quasi-experimental-identification-and-handoff.test.mjs`). Do not treat the cutoff count screen as a validated density check. Use the assignment-integrity playbook's quota-versus-Bernoulli distinction; this new case has fixed quotas.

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

<a id="clustered-binary-separation-replay"></a>

## Clustered binary separation replay

This offline example uses invented tile checks on trays. The analysis row is one tile. The declared clustering unit is the tray: tiles on the same tray would not count as independent for uncertainty, and the planned covariance is one-way cluster-robust by `tray`. This is a declaration, not a claim of adequate independent clusters. No covariance or inference is computed.

### Frozen inputs

Start with seed 29. For each tile in ID order, advance `state = (11 * state + 7) mod 37`; `pattern` is 1 when `state >= 18`, otherwise 0. Deliberately set `passed = pattern` to build the failure example. Fit plans mark the IDs to omit before fitting; `none` retains all eligible rows. The two trimmed plans omit different tiles but have the same retained count. In a separate control scenario, each `bin` line is a grouped binomial observation (successes, trials) on a different invented tray.

```clustered-binary-separation-v1
seed|29
cluster|tray|one-way-cluster-robust
fit|tile-all|none
fit|tile-trim-a|t02
fit|tile-trim-b|t03
fit|tray-control|none
row|t01|tray-1|1|1
row|t02|tray-1|0|0
row|t03|tray-1|0|0
row|t04|tray-2|0|0
row|t05|tray-2|0|0
row|t06|tray-2|1|1
row|t07|tray-3|1|1
row|t08|tray-3|0|0
row|t09|tray-3|0|0
row|t10|tray-4|0|0
row|t11|tray-4|0|0
row|t12|tray-4|1|1
bin|bin-1|0|8
bin|bin-2|2|8
bin|bin-3|6|8
bin|bin-4|8|8
```

### Fit and comparison decisions

- **Tile fits (`tile-all`, `tile-trim-a`, `tile-trim-b`):** Attempt the fixed unpenalized binomial-logit fit `passed ~ 1 + pattern`. Both predictor levels are present, and the negative log-likelihood along `eta = t * (2 * pattern - 1)` is `n * log(1 + exp(-t))`. It decreases toward zero as `t` grows, but no finite `t` attains zero. The replay checks only `t = 0, 1, 2, 4` and uses the ray, not a convergence tolerance, to diagnose complete separation. Withhold the coefficient and its uncertainty; leave dispersion unevaluated rather than computing it from the failed fit.
- **Grouped control (`tray-control`):** Fit an intercept-only binomial logit with a finite fitted probability of `16/32 = 1/2`. Mixed outcomes rule out separation in this intercept-only design. Against the working grouped-binomial variance of `8(1/2)(1/2) = 2` per row, the Pearson statistic is `20` on `4 - 1 = 3` residual degrees of freedom. The exact ratio `20/3` flags excess variation relative to this working variance, not separation. This is a descriptive flag on the fixed control, not a calibrated test or a recommendation to use a specific correction.
- **Comparison gate:** Keep both fit IDs and the eligible row sets. Block `tile-all` vs. `tile-trim-a` and `tile-trim-a` vs. `tile-trim-b` on unequal eligible IDs, even when counts match. Equal eligible IDs alone would not make a failed fit interpretable. Do not compare the grouped control with the tile fits as if they were alternatives for the same design.

### Run

From the skill directory:

```sh
node scripts/check-clustered-binary-separation-replay.mjs
```

The checker pins the exact bytes between the fixture fences, including the final LF. It does not verify the surrounding prose or fit arbitrary data. This replay provides no general regression solver, cluster-adjusted inference, automated model choice, or remedy for separation or excess dispersion.

<a id="comparison-family"></a>

## Synthetic comparison-family case

A study assigns 24 participants to two groups, observes each at three visits, and names two outcomes for a single confirmatory decision. Before reading outcomes, the plan records the participant as the analysis unit, the repeated-measure structure, and a separate meaningful effect threshold for each outcome. It declares the two primary contrasts as one adjustment family and records the method and a fallback if the analysis assumptions cannot be checked.

At review, one primary contrast has a wide interval and the other could not be estimated. Keep both in the ledger. Report the planned adjustment and whether it remained applicable with an unavailable contrast. Do not quietly shrink the family or describe the wide interval as proof of no effect. A visit-specific contrast added after inspecting the data belongs in the exploratory section, with its own exact method and caveats.

Acceptance: another reviewer can recover the predeclared family, distinguish an unrun contrast from an inconclusive estimate, and see why counting 72 visits as independent participants would violate the plan. This is a planning desk check, not a numerical inference fixture.

For small-sample rank tests with a predeclared Holm FWER family, see the [exact rank and Holm family replay](#exact-rank-and-holm-family-replay). For cross-year or cross-currency amount normalization and unbridgeable scope checks, see the [amount and scope normalization replay](#amount-and-scope-normalization-replay).

<a id="design-bound-inference-replay"></a>

## Design-bound inference replay

This replay uses invented device scores and event flags. The unit, contrast, two-sided alpha of 0.05, and method are fixed by each scenario, not selected by a normality test, variance test, or the observed p-value. The three scenarios are separate exercises, not a family of tests about one study.

- **Independent scores — Welch t.** Each device contributes one score to one of two disjoint arms. Estimate mean B minus mean A in points. The seeded scores are right-skewed (moment skewness about 0.65 and 1.26), with unequal sample sizes and variances (about 9.84 and 38.35 points squared). Use Welch rather than pooling: it retains the mean contrast without assuming equal variances. With 30 and 40 devices and bounded scores, use a sampling-mean approximation, not an exact small-sample claim. If severe tails, dependence, or influential points make that approximation untenable in a real study, withhold this analysis and revisit the design. A prespecified within-arm bootstrap of device means could retain the contrast if the units are independent and there are enough of them to represent the tails; an unqualified rank test would change the target. This replay does not execute such a bootstrap.
- **Repeated scores — paired t.** The same device supplies baseline and candidate scores. One device pair, not one reading, contributes one candidate-minus-baseline difference. Pair IDs establish the join and candidate rows are intentionally out of order. The target is the population mean within-device change, not a between-device or causal effect. Assume independent devices and approximately normal differences for this eight-pair illustration; the fixture does not establish that assumption. An unmatched or duplicate ID blocks inference, with no independent-analysis fallback. If the difference model fails, withhold the paired t result; a paired assignment test would need a defensible within-pair randomization and a separately stated sharp null, neither supplied here.
- **Sparse binary events — Fisher exact.** Each independent device has one event flag. Estimate B minus A event risk in percentage points. In this prespecified sparse scenario, a normal two-proportion test would rely on unstable approximations with only three events and a zero cell. Use a two-sided Fisher test conditional on margins (sum probabilities no greater than the observed table's probability) for equality of event risks. Report a separate conservative 95% risk-difference interval: use two 97.5% exact binomial intervals and subtract opposite endpoints. It is not a Fisher-inverted risk-difference interval.

### Frozen inputs

The first two score vectors use seed `27`: advance `state = (17 * state + 43) mod 97`, then score `state mod 7` plus 8 when `state mod 9` is zero. Use the first 30 scores for A and the next 40 transformed to `2 + 2 * score` for B. The generator freezes the exercise, not a claim of real random sampling. The planning row gives A and B counts, A and B assumed SDs (points), alpha, target power, and target effect (points), in that order.

```design-bound-inference-v1
seed|27
independent-A|3,6,5,6,0,6,3,13,4,0,2,3,8,5,3,1,4,2,10,6,6,6,5,5,8,1,4,10,2,0
independent-B|2,8,8,12,12,4,2,4,10,20,8,6,10,2,8,8,12,10,2,8,10,26,6,8,14,10,12,6,4,2,6,26,14,6,12,2,2,10,8,24
baseline|P01:11,P02:16,P03:21,P04:25,P05:32,P06:38,P07:43,P08:49
candidate|P04:27,P01:10,P08:55,P03:22,P07:46,P02:16,P06:41,P05:34
sparse-A|00000000
sparse-B|010010010
planning|30|40|4|8|0.05|0.80|4
```

### Results

| Design | Route | Effect unit | n A | n B | n pairs | Effect | 95% lower | 95% upper | Target |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| independent | welch-t | points | 30 | 40 | — | 4.533 | 2.265 | 6.802 | 4.000 |
| paired | paired-t | points | — | — | 8 | 2.000 | 0.213 | 3.787 | 2.000 |
| sparse | fisher-exact | percentage points | 8 | 9 | — | 33.333 | -36.388 | 73.895 | 20.000 |

The Welch statistic is 3.996 (df 60.697) and the paired statistic is 2.646 (df 7); both exceed their two-sided 5% critical magnitude. The sparse table has 0/8 versus 3/9 events; Fisher's two-sided p-value is 0.206. The intervals do not establish that any effect exceeds its stated target. Non-rejection in the sparse case does not establish equivalence.

### Sample justification

For 30 and 40 devices, take planning SDs of 4 and 8 points, assumed before the replay and not estimated from the scores. The planning standard error is `sqrt(4²/30 + 8²/40) = 1.461` points. Under the known-variance normal approximation, use `(z(0.975) + z(0.80)) × SE = 4.092` points as a detectable effect. This gives at least 80% power in that model (the opposite tail adds a small amount); the 4-point target gives about 78.2%, so the fixed allocation falls short. This is not exact finite-sample Welch power, post hoc observed power, or a recruitment recommendation.

For the eight-device paired layout, an assumed difference SD of 2 points gives a planned t-interval half-width of 1.672 points, within a 1.7-point precision target; the observed half-width need not meet that target. This is precision planning, not power for the 2-point effect. The sparse denominators are fixed to demonstrate a zero cell and are not justified for detecting a 20-percentage-point effect.

### Run

From the skill directory in a POSIX shell:

```sh
node scripts/check-design-bound-inference-replay.mjs < assets/design-bound-inference-replay.md
```

The checker emits a JSON result with fixture and input hashes. It replays only these cases and uses fixed t multipliers for their degrees of freedom. It does not verify the surrounding prose, actual prespecification, sampling, assumptions, coverage, or applicability to other datasets.

<a id="design-routing-and-point-loss-tails"></a>

## Local statistical acceptance replay

From the source checkout root, run the shared acceptance fixture:

```sh
node --test test/research-statistical-analysis/design-routing-and-point-loss-tails.test.mjs
```

The records are fictional classroom and administrative examples. The checks cover local arithmetic, design routing, and rejection rules; they do not validate an external analysis engine.

### Pooling and extraction blockers

See [Extraction acceptance and stale exports](references-2.md#extraction-acceptance-and-stale-exports).

### Route by design, not the endpoint label

`routeDesign(brief, checkpoint?)` records the selected method, rejected alternative, and any permitted fallback. The same label, `completion`, routes to inverse-variance pooling for independent study effects, a paired bootstrap for repeated learners, or Kaplan–Meier for independent request durations. The last route requires an origin, censoring rule, and explicit event and censor codes. The paired route resamples learner pairs, not visits. Only a prespecified enumeration fallback with two to six complete pairs can activate, and only at the declared resampler-unavailable checkpoint. This is a routing receipt, not a bootstrap implementation or a guarantee that assumptions hold. See also [Record test selection and multiplicity](SKILL.md#record-test-selection-and-multiplicity) for the shared selection rule.

### Event ledgers and log-rank inputs

See [Completion events and log-rank inputs](references-2.md#completion-events-and-log-rank-inputs). For the CLI, see the [event-ledger compatibility replay](references-2.md#check-the-survival-ledger).

### Tied point-loss tails

`tailStats` treats point changes as equally likely and defines loss as the negative of change. At confidence level α, VaR is the loss at sorted rank `ceil(n × α)`. Expected shortfall is the mean over the worst `1 − α` mass, taking only the needed fraction of any observation at the boundary. For losses `[-2, 0, 2, 4, 4, 8]` at α = 7/12, VaR is 4 and expected shortfall is `(8 + 4 + 0.5 × 4) / 2.5 = 5.6`. `compareTailScenarios` suppresses differences when point units, horizon, or confidence level change. These worksheet points are not financial observations or investment advice.

### Score handoff scope

See [Administrative score revisions](#administrative-score-revisions). Domain-specific scoring examples remain open.

<a id="design-specific-causal-blockers"></a>

## Design-specific causal blockers

Two synthetic examples show why a numerical contrast can survive after its causal interpretation fails. Run the bundled toy replay from the skill directory with `node scripts/check-design-specific-causal-blockers.mjs < assets/design-specific-causal-blockers.md` (shell with stdin redirection). It accepts only the pinned fixture block below. It does not analyze new data, estimate uncertainty, or validate identification assumptions.

### Staggered adoption: workshop scheduling

Early and late workshop cohorts adopt a new schedule in periods 2 and 4. The outcome is a workshop score in points. The planned target is the early cohort's mean effect at period 4. The replay contrasts its change from period 1 with the mean change of comparison cohorts that are still untreated by the period being checked. The naive contrast always uses the late cohort, including after that cohort adopts. The pre-period diagnostic compares the period 0 to 1 changes for the early cohort and its eligible comparisons at the target period.

| Fixture | Timing-aware contrasts at periods 2, 3, 4, 5 | Naive contrasts at periods 2, 3, 4, 5 | Evidence at period 4 |
| --- | --- | --- | --- |
| Clean reference | 6, 6, 6, 6 | 6, 6, −6, −6 | Pre-period change gap is 0; no planted blocker detected, not proof of parallel trends. |
| Pre-period divergence | 6, 6, 6, 6 | 6, 6, −6, −6 | Pre-period change gap is +4 points. Describe the observed gaps, not a schedule effect, even though the post-period series looks stable. |
| Already-treated comparison | 6, 6, unavailable, unavailable | 6, 6, −6, −6 | The only candidate has adopted by period 4; the causal target is not identified. Report the early cohort's +12-point observed change from period 1 to 4. |
| No comparison cohort | unavailable at all four periods | unavailable at all four periods | No untreated change is available. Report the same +12-point observed change, not an estimate of the effect. |

### Score cutoff: workshop badge

A synthetic badge is assigned at score zero. Compare the observed outcome means within four score units of the cutoff and, separately, the fitted intercepts from two side-specific lines over the same window. The fixture plants sorting by moving two observations from below the cutoff to score +1; outcome points are generated as `10 + score` below zero and `16 + score` above it. A count imbalance in the symmetric window is the toy check for this engineered failure, not a formal density test or a rule for real data.

| Fixture | Below / above counts | Right-minus-left window mean gap | Right-minus-left fitted intercept gap | Interpretation |
| --- | --- | --- | --- | --- |
| Balanced reference | 4 / 4 | 11 | 6 | No planted blocker detected; equal counts do not establish continuity or rule out sorting. |
| Planted sorting | 2 / 6 | 11.5 | 6 | Cutoff check fails independently of the calculation. Both numbers are descriptive; neither is a badge effect. |

The staggered replay checks timing, comparator eligibility and pre-period divergence. The cutoff replay checks near-threshold counts. Neither a stable series of contrasts nor an unchanged fitted jump can override its design's blocker. Passing a toy check never licenses causal wording.

```design-specific-causal-blockers-v1
{
  "panel": [
    {"id":"early","adoption":2,"points":[10,12,20,22,24,26]},
    {"id":"late","adoption":4,"points":[20,22,24,26,40,42]},
    {"id":"never","adoption":null,"points":[30,32,34,36,38,40]}
  ],
  "divergentEarlyPeriod0": 6,
  "cutoffScores": [-4,-3,-2,-1,1,2,3,4],
  "sortedCutoffScores": [-4,-3,1,1,1,2,3,4]
}
```

<a id="effect-synthesis-and-model-handoff-checks"></a>

## Statistical handoff checks

Use the skill's existing checks for analysis unit, dependence, units, missingness, and reproducible results. These patterns add checks for specific estimands and transforms. The examples and references are fictional and validate arithmetic or refusal behavior only. From the repository checkout root, run `node --test test/research-statistical-analysis/assets/design-specific-causal-blockers.test.mjs`. This checkout command is for contributors, not an installed-skill command.

### Observed time series

For cumulative load from discrete readings, declare the window and units of both axes. Reject duplicate or out-of-order times, mixed units, and invalid numbers instead of sorting or silently converting them. Use trapezoids only across consecutive observed readings; never bridge an internal missing reading. Record covered segments and their area separately from the full-window area, which is unavailable if any segment is missing. Do not infer a missing terminal reading or extrapolate a tail. Reject comparison of receipts with different units or target windows. In the toy reading series at 0, 1, and 3 hours, values 2, 4, and 0 task-equivalents/hour give 3 + 4 = 7 task-equivalents. A missing reading at hour 3 leaves only the observed area of 3.

### Directed records

For fictional classroom resource referrals, a tie means one recorded referral from the sender to the recipient within the declared window. Use a separate vertex roster so that no recorded ties does not imply the vertex is absent. For an unweighted directed graph, collapse exact ordered-pair repeats, not reciprocals. Reconcile directed pairs to the original ledger before scoring; a legitimate reciprocal pair would have two source records. In-degree measures distinct recorded senders; out-degree measures distinct recorded recipients. For A→B (twice), A→C, B→C, and isolated D, `(in,out)` is A `(0,2)`, B `(1,1)`, C `(2,0)`, D `(0,0)`. Omitting A→C makes A `(0,1)` and C `(1,0)`; retain both scenarios and do not present the absent record as verified absence of a real tie. Record the layout seed (42 in the toy receipt) before drawing; the replay does not render a layout. These are descriptive degree centralities, not independent-node inference.

### Independent study effects

See [Independent standardized effects](references-2.md#independent-standardized-effects).

### Model and transform receipts

- **Count contrast:** See [Balanced Poisson and approximate shrinkage](#balanced-poisson-and-approximate-shrinkage).
- **School nesting:** Separate a student predictor into its deviation from the school mean and the school mean itself. In the balanced fixture, fit the within and between slopes separately, then use an ANOVA moment estimate of the random-intercept variance: between residual mean square minus within residual mean square divided by school size. Report both variance components and conditional ICC (`schoolVariance/(schoolVariance+residualVariance)`), with ICC unavailable if total variance is zero. Flag a nonpositive raw school variance as a boundary fit rather than reporting negative variance. This is a balanced Gaussian reference calculation, not a mixed-model optimizer or a recipe for arbitrary unequal cluster sizes.
- **PCA:** Record row/column order, training means, sample SD scaling, and exclusions before scoring. Exclude constant columns (zero scale), retain the fitted transform for applying scores, and compare both score and loading orientation up to a joint sign flip. The fixture uses a two-column standardized covariance eigendecomposition with an independent one-component reference and a reconstruction check; it does not select a component count for arbitrary data.

### Identification checks by design

See [Staggered comparators and cutoff support](#staggered-comparators-and-cutoff-support) and [Weak instrument receipts](#weak-instrument-receipts). No test here establishes whether these assumptions hold in actual data. Expression-specific regulatory-network inference remains open: this fixture covers only generic quantitative and fictional administrative or educational records, and its directed-record checks are not evidence for expression inference.

<a id="embedding-partition-audit"></a>

## Embedding partition audit

Use this replay to check observation-ID alignment and partition stability across seeds and neighborhood settings on fictional embedding receipts.

### Method and observables

- Join embeddings to metadata by unique observation ID (`align`) before comparing runs; reject duplicate observation IDs, duplicate metadata IDs, or missing/extra metadata (`IDs differ`).
- Record preprocessing, method, seed, neighborhood parameter, and partition rule.
- Compare memberships on the exact same observation IDs using pairwise co-membership disagreement (unaffected by label renaming).
- Distinguish seed changes at fixed neighborhood from neighborhood changes at fixed seed:
  - Changing only the seed at `neighbors = 2` (`reference` `[0, 0, 1, 1]` vs `seedOnly` `[8, 8, 3, 3]`) yields co-membership disagreement `0`.
  - Changing the neighborhood at fixed seed (`neighbors = 3`, `[2, 3, 2, 3]`) yields co-membership disagreement `4/6` (`> 0.25`).
- Do not infer effect sizes from distances or promote an unstable partition. The toy audits invented partition receipts; it does not run an embedding algorithm.

### Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, scientific support, or a package-specific embedding implementation.

The expression module case requires expression-specific inputs; both spectrum cases require spectrum-specific processing and match evidence; the instrument case requires human-trait orientation and validity diagnostics. Those units remain open rather than substituting toy joins, similarities, or coefficient checks for the requested domain evidence.

<a id="event-alignment-and-statistical-evidence-gates"></a>

## Replay statistical evidence gates

Run from the checkout root. The checker prints receipts for fixed fictional inputs; the test also exercises existing local replays. Neither requires a provider or reads real records.

```sh
node skills/research-statistical-analysis/scripts/check-event-alignment-and-model-diagnostic-gates.mjs
node --test test/research-statistical-analysis/event-alignment-and-model-diagnostic-gates.test.mjs
```

### Eligible rows, contrasts, and assumptions

- **Firm-year events.** See [Firm-year event anchors](#firm-year-event-anchors).
- **Weak first stage.** See [Weak instrument receipts](#weak-instrument-receipts).
- **Subgroup effects.** See [Overlap and leakage are independent](references-2.md#overlap-and-leakage-are-independent).
- **Measurement limits.** A `0.20` effect is detectable in the fictional known-variance construction, but its illustrative interval sits below the prespecified `0.50` practical threshold. The shortened score has no validation evidence. Record detectability, practical importance, and measurement validity separately; do not treat the score as validated.

### Predictive and sampling failures

See [Read the two checks and the sampling gate separately](references-2.md#read-the-two-checks-and-the-sampling-gate-separately) and [Keep regression diagnostics separate](references-2.md#keep-regression-diagnostics-separate). These are separate predictive, sampling, and regression checks, not a native HMC-divergence replay.

```sh
node skills/research-statistical-analysis/scripts/check-survival-grouped-and-panel-replays.mjs
node skills/research-statistical-analysis/scripts/check-predictive-sampling-and-regression-gates.mjs
node skills/research-statistical-analysis/scripts/check-clustered-binary-separation-replay.mjs
```

### Model support and comparability

- **Structural demand.** Before evaluating the model, record the identification memo with observed moments, restrictions, and the unresolved extrapolation. Two fixed curvature candidates give the same loss at prices `10` and `11` but predictions of `90` and `70` at price `15`. Keep the separate unstable fixed-point stress run and its exhausted iteration budget visible; it supplies no accepted prediction. The memo permits diagnostic evaluation, not inference. Uncertainty is absent and a unique policy prediction is withheld.
- **Distance and identity.** See [Repeated location visits](#repeated-location-visits).
- **Timing under incompatible measurement.** See [Recurrence and delete-one-cycle](references-2.md#recurrence-and-delete-one-cycle).

These receipts illustrate local arithmetic and decision gates only. They do not establish external observations, native-package behavior, or scientific support.

<a id="event-window-eligibility"></a>

## Event window eligibility

Declare clocks, windows, units and eligible records before computing the comparison. Keep the denominator and exclusion reasons beside the estimate. The firm, matched-close and workshop examples use different units and are not evidence of effects on real records.

### Firm-year event anchors

Align each record on its own event or comparison anchor date. Block a missing contiguous prior-year reference and a conflicting event in the inclusive offset window `[-1, 1]`; then require at least one eligible event firm and comparison firm in the same industry and year. A comparison from the previous year does not fill an empty cell. The descriptive coefficient is the difference between groups in mean post-minus-pre change of the daily outcome net of its prior-year reference. Day zero enters neither mean; the reference is constant within a firm-year and cancels in the change. The primary `[-2, 2]` coefficient is `4`, and the prespecified `[-1, 1]` sensitivity is `3`, both on `A:2031` and `B:2031`. Keep the row IDs, window, and declared firm cluster on each table row. No clustered SE or causal effect is inferred from two firms. This is not an accrual estimator or a native accounting-package replay.

### Matched return edges

In the fictitious split event, halve the pre-event prices: the apparent `−49%` raw break becomes a `+2%` adjusted return. Compare the focal and benchmark returns only over the same two close endpoints. A closed benchmark day invalidates both adjacent edges; it is not a zero and the replay does not bridge it. Report the sum of matched-edge excess returns, the actual edges, and the closure reasons for both benchmarks and windows. The short window isolates the benchmark difference on a common set of edges; the wider comparison also reflects unequal coverage. This is a market-adjusted arithmetic example, not a causal market study.

### Mature retention denominators

For the two workshop-entry cohorts, count each entrant once if they return in `(entry, entry + 30 days]`. Require complete follow-up through day 30 for the denominator, even if an incomplete entrant has already returned. The mature rates are `2/4` and `1/2`; using all entrants as the denominator while holding the mature numerators fixed produces `2/4` and `1/4`. The latter difference of `−25` percentage points illustrates denominator sensitivity; it is not an estimate of complete follow-up retention.

<a id="exact-rank-and-holm-family-replay"></a>

## Exact rank and Holm family replay

Use this replay to check small-sample exact rank tests and a predeclared Holm FWER comparison family on fictional educational records. Reuse [comparison-family planning](#comparison-family) for declaring decisions and adjustment families before inspecting outcomes.

### Rank inference and observables

- **Independent two-group comparison:** Use midrank Mann–Whitney `U` oriented to the first group and report `2U/(n₁n₂) − 1`, where ties contribute one half of a win. For `[1, 2]` vs `[2, 3]`, `U = 0.5`, the rank-biserial effect is `-0.75`, and `4` of `6` label allocations are at least as extreme by distance from the null center.
- **Paired observations:** Use Wilcoxon signed ranks of nonzero within-pair differences, including midranks of tied magnitudes, and report `(W+ − W−)/(W+ + W−)`. For `[-1, 2, 2, 0]`, nonzero magnitudes yield ranks `(1, 2.5, 2.5)`, `W+ = 5`, the effect is `2/3`, and `4` of `8` sign assignments are at least as extreme.
- **Three independent groups and Holm family:** On `A = [1, 2, 3, 4]`, `B = [5, 6, 7, 8]`, `C = [9, 10, 11, 12]`, record the Kruskal–Wallis omnibus statistic (`H = 128/13` for rank means `2.5, 6.5, 10.5`) separately and run all three pairwise exact rank tests (`A:B`, `A:C`, `B:C`) as one Holm FWER family. Each pair has `effect = -1`, raw exact two-sided `p = 2/70` (the two fully separated allocations out of `C(8,4)`), and Holm monotone-max adjusted `p = 3/35`.

### Assumptions and negative controls

- The exact two-sided checks include all assignments at least as extreme by distance from the null center. They require exchangeable group labels or fair independent signs under the respective null, not merely ordinal inputs. Neither test unconditionally tests equality of medians.
- In this fixture, the Kruskal–Wallis omnibus statistic is separate and is not a selection gate for pairwise contrasts.
- Exact enumeration is for these small cases only; do not apply the untied omnibus formula on tied ranks without tie correction. These numbers verify the calculations, not a population inference.

### Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, human behavior, or scientific support.

<a id="fit-diagnostics-and-export-audit"></a>

## Fit diagnostics and export audit

Use this replay to check model-family diagnostics, residual dependence and influence flags, eligible-ID parity across nested fits, and fingerprint-bound table/figure exports. Reuse [binary separation and eligible-ID checks](#clustered-binary-separation-replay) for binary fits and [uncertainty lineage](references-2.md#variable-role-and-se-lineage) for fit provenance.

### Model-family diagnostics and observables

- **Continuous linear models:** For `y ~ 1 + predictor`, block singular or near-singular designs (`diagnostic: 'ill-conditioned'`, `effect: null`) before coefficient export.
- **Binary fits:** Check for complete separation (`[0, 0, 1, 1]` -> `complete separation`, `export: false`) before interpreting coefficients or evaluating dispersion, contrasting with a non-separated control (`[0, 1, 0, 1]` -> `not separated`). Reuse the separation replay.
- **Count models:** Respect exposure (unit here) and compare residual variation to the working count variance rather than a Gaussian fit. In the intercept-only toy (`[1, 1, 9, 9]`), `quasi-Poisson` retains the Poisson rate estimate (`exp(logRate) = 5`) and inflates its log-rate SE by `sqrt(dispersion)` (`dispersion = 64/15`, `se = sqrt(16/75)`). Report both the log-rate Wald interval and the exponentiated endpoints on the rate scale. The flag and intervals illustrate the calculation, not a universally applicable model-selection rule.
- **Ordered residuals and influence:** Report lag-one residual autocorrelation (`lagOne = 20/32 > 0.5`) and the uncertainty method. The replay contrasts independent-error OLS SE (`sqrt(32/360)`) with an uncorrected Bartlett lag-one HAC SE (`sqrt(88)/60`) for the same frozen fit; the lag and flag threshold are illustrative, not generally adequate. For leverage/influence (`s5` at `(8, 20)` with `beta = 39/19`), keep row IDs with Cook's distance and inspect the largest value (`s5`, `Cook's D > 1`); flagging is not automatic exclusion.

**Finite fit with an offset.** For the two-group count fit, include `log(exposure)` with fixed coefficient 1. The fitted group rate is total count divided by total exposure, not the mean of row rates. The positive log rate ratio `log(3)` is a diagnostic only in `count-wide`. This toy replay blocks model-based exports when Pearson/df exceeds 2; that threshold is not a formal dispersion test. Direct comparison of `count-wide` with `count-trimmed` is blocked because only the former includes `ticket-2`. Pearson 36 on 6 residual degrees of freedom is a finite-fit variance failure, not binary separation. See [Nested eligibility and export binding](#nested-eligibility-and-export-binding) for the shared row-ID rule.

### Nested eligibility and export binding

- A nested-fit comparison (`y ~ 1 + x` vs `y ~ 1 + x + alt` where `s2` lacks `alt`) must use identical eligible IDs (set equality invariant to row order), not equal row counts.
- Record fit IDs, specification, row IDs, coefficient scale, and uncertainty method. Bind table rows and figure inputs to a SHA-256 fingerprint of the fit and uncertainty record; reject a stale figure input after a specification (`class-linear-v2`) or uncertainty (`independent` vs `HAC-lag-1`) change. Regenerate from the approved frozen record only when explicitly replaying the example. The original figure-input check does not inspect graphical output; the standalone SVG replay below checks the exported marks.

### Serialized exports and controls

- **Positive counts:** Preserve the four eligible row IDs, unit exposure, working and selected families, dispersion flag, and uncertainty method in a fit record beside the CSV. Read back both intercept rows and match their fit ID and fingerprint to that record. On the `log-rate` row use `log(5) ± 1.96*sqrt(16/75)`; on the `rate` row exponentiate each bound separately and distinguish those transformed bounds from the delta-method SE. Reject a log-scale lower bound in the rate row and a mislabeled rate row. At the same mean and exposure, `[4, 5, 5, 6]` gives dispersion `2/15` and retains the working Poisson family.
- **Nested fit:** Fit `y ~ 1 + x` on `a`–`e` and `y ~ 1 + x + alt` on `a`–`d`, keeping the `e: missing alt` exclusion and recording both fit IDs when blocking direct comparison. A reduced refit on `a`–`d` has its own ID and is eligible for comparison; replacing `d` with `e` in the expanded ID set still blocks it. The shared-row reduced estimate for `x` is `2` (SE `sqrt(5)`); the expanded export has intercept `10`, `x = -1` (SE `sqrt(2)`), and `alt = 3` (SE `1`). Match the exported terms, SEs, bounds, fit ID, fingerprint, and eligible IDs to the pinned expanded fit. The bounds use `estimate ± 1.96*SE` as a fixture convention, not as recommended inference with one residual degree of freedom. Reject substitution of the reduced `x` estimate or full-data reduced fingerprint independently.
- **Influence and SVG:** Keep `s5` and its Cook's distance in the diagnostic readback. For the original `x` specification (`beta = 39/19`, `SE = sqrt(75)/38`) and regenerated `alt` specification, write and read back a coefficient CSV and a standalone SVG. Match the visible fit ID and validate the interval line's `x1`/`x2` and the dot's `cx` against the table and the fixture oracle (`x = 100 + 20*value`). Reject the old SVG against the new table, an old interval line transplanted into the new SVG, and a missing dot even when the new fingerprint is intact.

**Table and appendix.** The separate control, `count-clean`, supplies illustrative model-based 95% Wald bounds on the log-rate scale. Reconcile both the table and the appendix against the accepted fit ID, dataset revision, input digest, eligible rows, interval method, term names, estimates, and bounds. Matching IDs without matching bounds is insufficient. This fixture does not validate small-sample interval coverage or supply a general count-model remedy.

### Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, human behavior, scientific support, or a production fit. The SVG check reads drawable vector geometry from file bytes; it does not exercise browser rendering, rasterization, a native plotting backend, or visual QA.

The expression module case requires expression-specific inputs; both spectrum cases require spectrum-specific processing and match evidence; the instrument case requires human-trait orientation and validity diagnostics. Those units remain open rather than substituting toy joins, similarities, or coefficient checks for the requested domain evidence.

### Multistart hold

A small gradient at both starts is not closure. Retain both minimizations of `(x²−1)² + 0.2(x³/3−x)`, including their starting values, gradients and objective values. The two local minima are near `−1` and `+1`, with objective gap `4/15`. Withhold inference until the material discrepancy and interval method have been reviewed.

<a id="fit-forecast-and-inference-gates"></a>

## Check fit, eligibility, and inference separately

This local replay uses fictional administrative and generic quantitative records. From the checkout root:

```sh
node skills/research-statistical-analysis/scripts/check-fit-forecast-and-eligibility-replay.mjs
node --test test/research-statistical-analysis/scripts/check-fit-forecast-and-eligibility-replay.test.mjs
```

### Fit and export gates

See [Model-family diagnostics and observables](#model-family-diagnostics-and-observables), [Serialized exports and controls](#serialized-exports-and-controls), [Multistart hold](#multistart-hold).

### Time and comparability gates

- [Dated probability forecasts](#dated-probability-forecasts)
- [Matched return edges](#matched-return-edges)
- [Mature retention denominators](#mature-retention-denominators)

### Method and wording gates

- Apply [Record test selection and multiplicity](SKILL.md#record-test-selection-and-multiplicity). Route unit-level right-censored durations to time-to-event review, checking the time origin, censoring and risk sets. Terminal totals alone cannot reconstruct event times or the risk sets. For the staggered adoption records, repeated units invalidate an independent pooled estimate. Record comparator eligibility, parallel untreated trends, no anticipation, and the uncertainty procedure for within-unit dependence. An unverified dependency is unsupported, not a substitute estimator. See [Staggered comparators and cutoff support](#staggered-comparators-and-cutoff-support) for worked comparison-period diagnostics.
- See [Association confounding and overlap](#association-confounding-and-overlap).

Dynamic-panel acceptance still requires two actual lag fits and their serial-correlation and overidentification results; this replay does not supply them. Bulk-expression workflows are outside this nonbiological fixture. No receipt establishes real-data inference, external tool execution, or validation outside these cases.

<a id="forecast-holdout-audit"></a>

## Forecast holdout audit

Use this replay to check chronological expanding-window holdout scoring, feature availability timestamps, baseline comparison, and quantile-interval ordering on a fictional time series.

### Method and observables

Declare the outcome scale, forecasting route, origin and horizons before scoring. Use only as-of inputs: when observations are delayed or revised, keep the data visible at each origin, not the final revised series. A held-out target can change scoring, not fitted points, bounds or a last-value baseline for that origin.

- Freeze expanding, contiguous training windows by origin (`w.train` equals `0..w.origin`), a fixed integer forecast horizon (`w.target === w.origin + horizon`), and the held-out targets before scoring.
- Record each feature's availability time (`availableAt`) separately from its target time: a future calendar entry known at or before origin (`availableAt <= origin`) may be usable; a future observed response is not.
- Score the baseline on the same windows (`baselineMAE = 1.5` across origins `1` and `3` at horizon `1` on `[10, 12, 11, 13, 15]`).
- Record nominal central coverage as `upper − lower` quantile level (`0.9 − 0.1 = 0.8`) and observed coverage as inclusive hits over eligible held-out windows (`1` hit out of `2` windows, `observed = 0.5`).

### Negative controls and limits

- Reject out-of-order origins, nonchronological or shuffled training splits (such as `[0, 2]` or `[1, 0]`), and any feature or training label available after the forecast origin (`availableAt > origin`).
- Check quantile ordering (`lower <= upper`) before scoring; reject crossed quantiles rather than sorting them and silently calling them valid.
- Small replay coverage is not calibration evidence.

### Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, scientific support, or a production fit, and it does not validate a package-specific forecasting implementation.

### Rolling multi-horizon replays

In this separate [rolling replay](#forecast-holdouts-and-conditional-effects), use a regular integer index, allow observations at their stated timestamps, and reject unordered rows or origins, non-future or gapped holdouts, missing outcomes and covariates with late or unknown availability. Covariates are checked but not fitted; paired spread inputs are training-only.

Keep the forecast and its last-value baseline on the original outcome scale. Use only earlier in-regime forecast errors at the same horizon to construct empirical bounds. Record nominal coverage as upper quantile level minus lower quantile level; record observed coverage as hits divided by eligible scored targets. Unlike the expanding-window rejection control, retain a crossed-bound status without swapping the bounds or treating them as a miss; all-crossed coverage is unavailable, unlike zero hits among eligible targets. Report by horizon, not as a pooled precision claim. The bounds are illustrative, sometimes degenerate, and are not calibrated guarantees. The lag-one statistic uses consecutive origins within each horizon and regime; the absolute `0.5` flag is descriptive, not a hypothesis test. Short, gapped or constant segments do not imply zero autocorrelation.

- **Recurring peaks.** The declaration fixes a four-step period, phase `2`, minimum base `2`, minimum absolute rise `5`, and at least two consecutive qualifying cycles. Peaks at `2, 6, 10` qualify; the rival rises by `19.99` at `6` from base `0.01` and does not qualify. The window `[12,15]` is held out; changing its peak cannot change the recurrence receipt. A separate persistence forecast over that window scores `1/1` at each of horizons 1–4 versus nominal `0.80`. One target per horizon is too little to judge calibration or forecast utility.
- **Known break.** The slope is `2` and a documented counter revision adds `20` from time `10`. The first origin uses `[0,7]`; later origins start their training at `10`. A break record not yet available is rejected if it would be needed for the fit. A held-out deviation at time `20` produces a miss at both horizons. Observed coverage is `3/4` versus nominal `0.80` at each horizon. The lag-one diagnostic for post-break horizon 1 is `−1/6`; there is too little pre-break residual history to estimate it.
- **Known stationary and integrated constructions.** Seed `1776` generates a stationary moving sum of eight shocks and a shared random-walk pair with `Y−2X` equal to a stationary shock by construction. Use the training level mean for the stationary series. For the pair, add the training spread mean to twice the latest training `X`; the fixed coefficient comes from the generator, not a fit to held-out data. Both predict outcome levels, not a switch from levels to differences as the score target. At origin `37`, horizon 1 residuals are approximately `2.947` and `−3.105`, respectively. The stationary level-mean route flags residual autocorrelation at both horizons; the known-spread route does not cross the flag threshold. Each route scores `15/20` at horizon 1 and `14/20` at horizon 2 versus nominal `0.75`. This is not a stationarity or cointegration test, a general route selector, or a fitted error-correction model.
- **Measurement revision.** A separate series has slope `3` and a documented `+15` revision at time `9`. Origin `19` trains on `[9,19]` and forecasts `75` at horizon 1 and `78` at horizon 2, against `73` and `78`. Across four origins, each horizon scores `3/4` versus nominal `0.75`.
- **Persistence baseline.** With horizons 1 and 2, the point equals the last observed outcome at the origin. Each horizon scores `4/4` versus nominal `0.75`. The held-out score distinguishes a missing outcome (rejected) from an observed zero (residual `−4` in the test). Crossed quantiles in the negative control have no coverage score and do not shrink the nominal level.

External product validation, native forecasting checkpoints or runtimes, external mediation packages and any biological application are outside this replay and were not verified. The receipts are scoped synthetic evidence, not ledger closures.

### Dated probability forecasts

Score a probability forecast only if it was dated before the deadline, the matching target and revision matured, and the outcome was available at evaluation. Distinguish no forecast, mismatch, and unresolved outcome from a scored miss. Report the number scored, mean forecast and event fraction by forecaster and band; an empty band has no event fraction, and a one-record band does not establish reliability. A toy shared probability offset is fit on the early matched records, clipped to `[0,1]`, and scored only on the later eligible forecast. Keep training IDs and the fit cutoff; never count fitting records as validation.

<a id="forecast-holdouts-and-conditional-effects"></a>

## Temporal validation and conditional effects

From the checkout root, run:

```sh
node skills/research-statistical-analysis/scripts/check-forecast-holdouts-and-conditional-effects.mjs
node --test test/research-statistical-analysis/scripts/check-forecast-holdouts-and-conditional-effects.test.mjs
```

The first command emits two independent sets of receipts from fictional data; the second also checks rejection cases. No input files, external runtime or provider are required.

### Holdout rules

See [Method and observables](#method-and-observables). The rolling receipt has separate [coverage and crossed-bound rules](#rolling-multi-horizon-replays).

### First replay

For recurring peaks and the known break, see [Rolling multi-horizon replays](#rolling-multi-horizon-replays).

- **Conditional decomposition.** On fictional education records, compare `X=1` with `X=0` separately at observed moderator levels `0` and `1` (32 rows in each level-by-exposure stratum). Fit the exposure contrast in mediator `a` and the within-exposure mediator slope `b` in the outcome model. Preserve indirect `a×b`, direct, and total outcome contrasts separately. The 95% marginal percentile intervals replay 400 row-resamples within the declared strata (seed `42`). They are neither exact nor simultaneous. An unsupported level or singular mediator fit is refused. Challenging confounding assumptions leaves the numbers intact but limits wording to descriptive decomposition; the model does not establish identification even in the unchallenged receipt.

| Moderator | `a` | `b` | Indirect | Direct | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0 | 1 [0.500, 1.500] | 3 [2.726, 3.250] | 3 [1.365, 4.484] | 2 [1.431, 2.555] | 5 [3.313, 6.625] |
| 1 | 2 [1.500, 2.438] | 2 [1.759, 2.250] | 4 [2.913, 5.060] | 3 [2.211, 3.720] | 7 [5.875, 8.063] |

### Second replay

See [Rolling multi-horizon replays](#rolling-multi-horizon-replays).

<a id="incident-enrichment-and-count-projections"></a>

## Statistical metadata replay

From the checkout root, run the fixture checks with Node.js:

```sh
node --test test/research-statistical-analysis/scripts/check-incident-enrichment-and-count-projections.test.mjs
```

The three cases use fictional device reports, labels from a fictional plant catalog, and counter arrays. They run offline and require no provider or runtime opt-in.

- **Incident receipt:** The fictional device's follow-up shares a case ID but has its own locator. The existing [incident audit](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-incident-panel-and-count-audit-replays.mjs) supplies the descriptive flag; its report-composition ratio is not an exposure rate. The receipt withholds the pooled rate if either exposure total is absent, and records a pending handoff to a qualified reviewer. It does not establish reviewer credentials or review completion.
- **Annotation:** The existing [enrichment report](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-owner-fit-held-enrichment.mjs) tests two membership sets against the eight-ID background and retains the unmapped ID. The expected overlap counts are 3 and 1; with three mapped IDs, the raw upper-tail probabilities are 1/56 and 21/56, and the Holm-adjusted values are 2/56 and 21/56. The report binds results to the revision and content of the fictional catalog.
- **Count contrast:** The existing four-batch count check rejects unmatched sample IDs and group/batch aliasing. The full and filtered tables use the same two-row adjustment family; filtering happens after adjustment. The two projection manifests only test row lineage and exact adjusted values. There is no native bulk-expression fit, normalization, provider reference output, clustered heatmap, or rendered plot.

```json
{
  "incident": {
    "stage": "after-fictional-release",
    "exposureByDevice": {"desk-a": 50, "desk-b": null},
    "reports": [
      {"id":"case-a","locator":"report-01","device":"desk-a","code":"feed"},
      {"id":"case-b","locator":"report-02","device":"desk-a","code":"feed"},
      {"id":"case-c","locator":"report-03","device":"desk-a","code":"feed"},
      {"id":"case-d","locator":"report-04","device":"desk-a","code":"display"},
      {"id":"case-e","locator":"report-05","device":"desk-b","code":"feed"},
      {"id":"case-f","locator":"report-06","device":"desk-b","code":"display"},
      {"id":"case-g","locator":"report-07","device":"desk-b","code":"display"},
      {"id":"case-h","locator":"report-08","device":"desk-b","code":"display"},
      {"id":"case-a","locator":"report-09","device":"desk-a","code":"paper-feed"}
    ]
  },
  "annotation": {
    "list": {"revision":"list-r1","ids":["input-a","input-b","input-c","input-x"]},
    "mapping": {"revision":"map-r1","aliases":{"input-a":"item-a","input-b":"item-b","input-c":"item-c"}},
    "background": {"revision":"background-r1","ids":["item-a","item-b","item-c","item-d","item-e","item-f","item-g","item-h"]},
    "library": {"revision":"annotation-r1","terms":{"set-a":["item-a","item-b","item-c"],"set-b":["item-a"]}}
  },
  "contrast": {
    "measure":"counter-units",
    "reference":"counter-spec-r1",
    "sampleIds":["sample-a","sample-b","sample-c","sample-d","sample-e","sample-f","sample-g","sample-h"],
    "metadata":[
      {"id":"sample-a","batch":"batch-a","group":"baseline","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-b","batch":"batch-a","group":"variant","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-c","batch":"batch-b","group":"baseline","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-d","batch":"batch-b","group":"variant","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-e","batch":"batch-c","group":"baseline","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-f","batch":"batch-c","group":"variant","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-g","batch":"batch-d","group":"baseline","measure":"counter-units","reference":"counter-spec-r1"},
      {"id":"sample-h","batch":"batch-d","group":"variant","measure":"counter-units","reference":"counter-spec-r1"}
    ],
    "rows":[
      {"id":"counter-a","counts":[2,3,3,5,6,9,4,6]},
      {"id":"counter-b","counts":[2,1,3,5,6,7,5,4]}
    ]
  }
}
```

<a id="incident-panel-and-count-audit-replays"></a>

## Local statistical audit recipes

From the checkout root, run the read-only demo with Node.js:

```sh
node skills/research-statistical-analysis/scripts/check-incident-panel-and-count-audit-replays.mjs
```

The command takes no arguments and prints one JSON receipt. All records are fictional: desk incidents, administrative panels, workshop teams and shift counts. The demo does not fit a production model or approve any real decision.

| Receipt | What to check |
| --- | --- |
| `signal` | See [Report composition and exposure](#report-composition-and-exposure). |
| `panel` | Reuse the [pinned matched-pair design](references-2.md#panel-design-replay). The first clean horizon uses four pairs: mean `2.5`, 95% interval `2.5 ± t(3) × sqrt(5/12)`. Its diagnostic, point, interval and rounded table share a run ID and sample digest. The digest commits to the exact pinned fixture, branch, horizon, eligible pair IDs and any prespecified omission. The placebo branch fails its pre-period screen, including after the prespecified drop of `p4`; the failed sensitivity has its own sample digest. At the blocked staggered horizon, the nominated comparisons are already treated or inside their anticipation window. Neither failure produces a results table or causal wording. The clean interval assumes independent, approximately normal pair contrasts in this example; passing the screen does not verify identification. |
| `att`, `lowOverlap` | See [Overlap and ATT](#overlap-and-att). |
| `count` | See [Paired count and projection](#paired-count-and-projection). |
| `association` | See [independent validation](#validation-and-pairwise-correlation). |
| `correlation` | See [pairwise correlation](#validation-and-pairwise-correlation). |

### Existing replay checks

- `missing`: See [Frozen fill pooling and shift sensitivity](#frozen-fill-pooling-and-shift-sensitivity). Inspect the original checkout demo with `node skills/research-statistical-analysis/scripts/check-experiment-decision-anomaly-and-pooling-replay.mjs`.
- `diagnostics`: See [Staggered comparators and cutoff support](#staggered-comparators-and-cutoff-support) and [Weak instrument receipts](#weak-instrument-receipts).

The plant expression and ontology-specific criteria remain open. The administrative count handoff does not replay expression results or plot exports, and this demo produces no ontology-specific comparison or figure.

<a id="incident-signal-and-exposure"></a>

## Incident signal and exposure

Separate report composition, unique incidents and exposure denominators. This is a fictional administrative receipt, not an incident-rate estimate or a cause attribution.

### Report composition and exposure

The `paper-feed` follow-up maps to `feed`. Keep `log:1` and `log:11` on incident `i1`; 11 reports describe 10 incidents. The feed shares are `4/5` and `1/5`, giving a ratio of `4`. The toy screen requires a ratio of at least `2` and at least three target incidents on the first device. If a share or ratio is undefined, withhold the flag. Disproportionate reporting is **noncausal** and does not measure incident rates.

The separate [incident handoff](#incident-enrichment-and-count-projections) preserves the shared case ID and distinct follow-up locator. An absent exposure total blocks a pooled rate even when the composition flag is available. Record the handoff as pending; the receipt does not attest to reviewer qualifications or completed review.

<a id="interface-comparison-and-anomaly-reconciliation"></a>

## Synthetic comparison and reconciliation replay

From the root of the source checkout, run:

```sh
node skills/research-statistical-analysis/scripts/check-experiment-decision-anomaly-and-pooling-replay.mjs
```

The command takes no inputs and emits two JSON receipts from fixed fictional records. Read `fragmentOne` first, then `fragmentTwo`. Revision labels identify fixture records within the checker; they are not authenticated timestamps or external provenance.

### Read an interface decision

Use `spec`, then `audit`, then `primary` and `disposition`. The pinned 1:1 comparison estimates tabbed minus plain same-window completion risk over all assigned sessions per arm. Counts are complete for the reported windows; the cumulative snapshots add fully observed sessions. Measured zero is allowed; an absent required count is not zero. Day 7 reads repeat-help only; day 14 is the prespecified primary timebox. The Pearson statistic against 1:1 is an approximate allocation diagnostic with a nominal 5% cutoff, not an efficacy look or evidence of valid randomization. It is withheld if either expected count is below five. The repeat-help rule is a separate operational threshold: an excess of at least five percentage points forces `stop-review`, retaining an allocation concern if both occur. Neither gate licenses a rerun.

For planning, fix control risk at 0.30, meaningful benefit at +0.10, design alternative at 0.50 for the variant, two-sided alpha at 0.05, and target power at 0.80. At the null boundary the variant risk is 0.40. The normal approximation is `ceil((1.959964 × sqrt(0.45) + 0.841621 × sqrt(0.46))² / 0.10²) = 356` sessions per arm. This is a planning approximation, not a power guarantee. At the final look, require at least that minimum and ten successes and failures per arm before computing the unpooled 95% Wald interval. Compare the interval to +0.10, not to zero. A favorable but under-sampled point estimate stays descriptive; an interval crossing the threshold stays inconclusive. A below-threshold interval does not establish equivalence. Even an interval wholly above the threshold would only support review, not rollout.

Check the three distinct dispositions using `mismatch` (70:30, expected 50:50, Pearson statistic 16), `imprecise` (balanced, valid interval spanning +0.10), and `breach` (repeat-help exactly at the limit). In the second receipt, `simultaneous` shows which stop takes precedence when both flags are present, and `plannedImprecise` shows a final comparison after a clean monitor.

### Read an anomaly receipt

Compare `anomaliesBefore` with `anomaliesAfter`. The reversal and N mismatch have separate hypotheses and checks; a negative point estimate in a secondary stratum is not proof of effect modification. Compare the raw 120 mm and 12 cm readings only after checking the revision mapping, item, quantity and units. Matching canonical values (120 mm) reconcile only that record. The unrelated +9 mm residual remains open with a reference-ID and calibration check. Follow-ups are proposed, not performed.

### Audit a frozen missing-data calculation

See [Frozen fill pooling and shift sensitivity](#frozen-fill-pooling-and-shift-sensitivity).

No production assignment, telemetry, sensor calibration, native runtime, cross-runtime equivalence, external verification, or human review is exercised. The receipts do not authorize decisions on any real system.

<a id="keyed-association-and-score-handoff"></a>

## Keyed association and score handoff

Join by unique IDs and reject mismatches before comparing summaries or exporting scores. Exploration, independent validation and output lineage are separate gates. These receipts contain only fictional records.

### Validation and pairwise correlation

**Independent validation.** Check discovery and validation IDs for overlap before interpreting the precomputed summaries. Require the adjustment method and family, and the structure-adjustment method and basis. Declared metadata does not prove the adjustments were adequate.

**Pairwise correlation.** Delete a row if either value is missing, then average one-based ranks within ties. Five pairs yield Pearson `330 / sqrt(54 × 2070)` and Spearman `1`. A constant margin has undefined correlation.

### Association confounding and overlap

On the fictional workshop records, rank absolute Pearson associations with the outcome over seeded row resamples. Schedule causes both the reminder coding and the outcome in the generator. Within each schedule there is no reminder variation; stable top rank does not resolve the confounding or permit a causal claim. The separate [fictional numeric metadata receipt](#blocked-contrasts-and-keyed-coefficient-audits) compares pooled and within-block summaries and checks keyed trait-label alignment. Neither toy result validates a trait coefficient, a fitted network or a causal relationship.

### Administrative score revisions

The [administrative score receipt](#causal-receipts-and-measurement-handoffs) aligns shuffled labels by unique ID and rejects missing or mismatched keys. It binds method, set revision and score revision across the contrast and display handoff. Revision agreement alone is not a content digest, a rendered heatmap or native scoring.

### Content-pinned toy score outputs

The [assigned-score receipt](#catalog-score-and-regional-replays) is a separate, stronger content-lineage check on relative toy scores. Verify exact score and set content for both the contrast and text display; require the values, glyph key, method, scale and set version. Output order follows metadata only after the ID join. This is a text readback, not a native scoring or figure replay.

<a id="measurement-and-estimate-export-gates"></a>

## Statistical result acceptance fixtures

Use `node --test test/research-statistical-analysis/statistical-design-gates-and-estimate-export.test.mjs` from the checkout root. The fixture checks local arithmetic and export gates for fictional classroom, layout and inventory records. It does not validate a real analysis, support a scientific claim, or establish software parity.

### Reuse the existing checks

| Behavior | Checkout command | Canonical method |
| --- | --- | --- |
| Complex survey design | `node --test test/research-statistical-analysis/ordination-risk-sets-and-design-based-estimates.test.mjs` | [Taylor with-replacement variance](references-2.md#taylor-with-replacement-variance) |
| Topological stability | `node --test test/research-statistical-analysis/ordination-risk-sets-and-design-based-estimates.test.mjs` | [Topological stability](references-2.md#topological-stability) |
| Multiple-imputation pooling | `node --test test/research-statistical-analysis/experiment-decision-anomaly-and-pooling-replay.test.mjs` | [Frozen fill pooling and shift sensitivity](#frozen-fill-pooling-and-shift-sensitivity) |
| Quasi-experimental blockers | `node --test test/research-statistical-analysis/scripts/check-causal-receipts-and-measurement-handoffs.test.mjs test/research-study-design/scripts/check-quasi-experimental-identification-and-handoff.test.mjs` | [Staggered comparators and cutoff support](#staggered-comparators-and-cutoff-support); [Weak instrument receipts](#weak-instrument-receipts) |

### Missingness, count experiments and survey response

- **Fill ledger:** See [Single fill and donor lineage](#single-fill-and-donor-lineage).
- **Item counts:** Compare treatment and control counts, each checked against its assigned list maximum. The two means are `2.5` and `1.5`; the difference is `1`. Flag when half or more of either arm is at its ceiling. In the separate sequence block, flag an absolute difference in first-position proportions exceeding `0.25`. These are independent limits; the audit does not rule out carryover or establish a sensitive-item prevalence interpretation.
- **Survey response:** See [Response mode and attrition](references-2.md#response-mode-and-attrition).

### Measurement and post-estimation checks

- **Two factors:** Freeze unit factor variances, positive anchor loadings, zero factor covariance and diagonal residuals. In the fixture, three nonzero within-factor cross-products per factor identify the three loadings with the orientation fixed. With unit item variances, the residual variances follow from `1 − loading²`. The alternative freeing all residual covariances has 27 parameters for 21 distinct covariance moments and is underidentified. Report `A3` as suspect: its three cross-block residual magnitudes exceed `0.2` under the pinned model. Do not silently refit or interpret structural or indirect effects.
- **CFA summaries:** Record the base specification and estimator labels. The fictional summaries yield a loading difference of `0.14` against tolerance `0.05` and identify a post-hoc residual correlation separately with its item pair and engine. Agreeing to tolerance would still not prove model equivalence. These are summary records, not engine runs.
- **Marginal effects:** For the frozen saturated logistic grid, the two strata have arm successes `(2,4)` and `(3,9)` out of ten per cell. The sample mix of `3:1` comes from the fictional target evaluation grid, not the balanced training cells. Marginalize probability differences, using fixed weights and independent-cell plug-in binomial variance for the Wald reference. Equal and sample schemes yield `(point,variance)` of `(0.4,0.0175)` and `(0.3,0.024375)`, respectively. Preserve grid ID and probability-difference scale for both intervals. These illustrative intervals are not a general recommendation for small binary samples.

### Comparison support and result handoff

- **Staggered adoption:** See [Cohort-time export binding](#cohort-time-export-binding).
- **Subgroups and folds:** See [Overlap and leakage are independent](references-2.md#overlap-and-leakage-are-independent).
- **Weak first stage:** See [Weak instrument receipts](#weak-instrument-receipts).
- **Ranked list:** For office supply labels, order descending by score and then ascending ASCII label for ties. Update by `1/2` on a hit and `−1/3` on a miss. The signed running-score trace is `−1/3, 1/6, 2/3, 1/3, 0`, with peak `2/3` at `card`. Record SHA-256 of the exact UTF-8 serialized input and exact implementation bytes (no external library). The trace does not give significance or biological enrichment.

<a id="missing-data-audits"></a>

## Missing-data audits

Keep observed-case summaries, single-fill lineage and pooling over multiple completed datasets separate. These fictional arithmetic checks do not identify the missingness mechanism.

### Frozen fill pooling and shift sensitivity

In `fragmentTwo.missing` from the [compatibility replay](#audit-a-frozen-missing-data-calculation), use the arm counts to distinguish the observed-case contrast from the all-row contrast under the three fixed fills. They have the same numerical estimate at baseline, but the same contrast formula does not make the scopes interchangeable. For each completed dataset, the checker computes the variant-minus-control mean signed change and the sum of the two sample-variance-over-N terms. It averages these terms as within-imputation variance `Ubar`, computes the sample variance `B` across the three estimates, then uses `Ubar + (1 + 1/m) × B`. The complete-case variance is `8/3`. A seeded report of `2` uses `Ubar` only; `B = 1/4` and the pooled variance is `7/3`. The ordered shift grid `[0, -4, -12]` affects only the variant's missing score in each fill; the point contrast goes `+2, +1, -1`, reversing at -12. This arithmetic replay neither fits an imputation model nor diagnoses a missingness mechanism. It does not claim inferential coverage or a significance result from three toy fills.

### Single fill and donor lineage

Fit a within-stratum mean only from observed training rows (minimum two). For the tiny stratum use its prespecified constant, not a donor from elsewhere. Leave the entirely empty stratum missing. Freeze observed values, keep donor IDs and reconcile four missing inputs as two filled and two residual. The fill ledger is separate from [Frozen fill pooling and shift sensitivity](#frozen-fill-pooling-and-shift-sensitivity); do not feed single fills into its uncertainty calculation.

<a id="ordination-and-distance-lineage"></a>

## Ordination and distance lineage

Join sample and observation metadata by unique ID, not row order or coincident coordinates. Reject unresolved or duplicate keys, and preserve keys, group and dependence labels, metric and embedding definition in exported points. Repeated measurements are not freely exchangeable across blocks or locations. These are descriptive fictional examples; neither runs a permutation test or supports a causal conclusion.

### Paired inventory snapshots

The ordered pairs are snapshots of counts in two categories of classroom supplies. For category-one fraction `p`, report Shannon entropy of `(p, 1−p)` using natural logs and omitting zero terms. Equal counts have entropy `ln(2)`; a single occupied category has entropy zero. Use Euclidean distance on the two proportions, giving `sqrt(2) × |p−q|`. A signed, centered coordinate `sqrt(2) × (p−mean(p))` reproduces every distance in this special two-category case. The identical snapshots `s1` and `s3` have distance zero. Snapshots `s2` and `s8` are distance `sqrt(2)` apart.

Groups have identical centroids but mean distances to their own centroids of `0` and `3 sqrt(2)/8`. Report the dispersion difference descriptively; it is not a test of group separation. A within-pair scheme is only a candidate if exchangeability is justified.

### Repeated location visits

Two toy count categories are recorded per location visit. Bray–Curtis distance between `A1` and `B1` is `0.6`, and Gini–Simpson diversity for `A1` is `0.32`. For this equal-total two-category construction, the centered one-dimensional coordinates recover every distance. Keep sample, location and visit keys. No substitute permutation scheme is assumed.
