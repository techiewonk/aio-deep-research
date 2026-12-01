# Sensitivity analysis: three bounded checks

From the checkout root, run the fictional cart-sorting examples with Node.js:

```sh
node skills/research-sensitivity-analysis/scripts/check-joint-sensitivity-envelope-and-experiment-gates.mjs
```

The command prints four synthetic receipts. The script also exports the named checks and fixture builders. These examples complement the recorded primary/alternative handoff; they do not amend a primary result, analysis ledger, or claim status.

## Completed-experiment gate

`confirmatoryGate({ plan, run })` compares a fixed-final plan with supplied records for a simple two-arm, unweighted, one-record-per-unit analysis. Declare the family identifier, unique hypothesis IDs and adjustment label, one final checkpoint, the intended analysis unit IDs and estimand, allocation target and tolerance in basis points, and upper-limit guardrails. Supply the observed family, every analysis look (including stop), actual stop, assigned arm counts, panel IDs and their estimands, unit IDs and denominators, and the guardrail observations. Use consistent checkpoint units and frozen metric and estimand IDs. Allocation compares exact ratios to an inclusive tolerance; it is not a sample-ratio mismatch test.

The example preserves a nominally favorable result (effect `3`, nominal p-value `0.01`) but returns `nonconfirmatory`: the detail population and denominator differ (`4` versus `3`), checkpoint `2` was not declared, and misroutes (`1`) exceed the allowed maximum (`0`). Missing and observed-zero guardrails are distinct. `no-recorded-blockers` is not confirmatory approval: the checker does not authenticate predeclaration or log completeness, determine statistical validity, calculate multiplicity adjustments, support planned interim looks, or authorize a decision. Check those separately rather than filling missing records from favorable results.

## Joint sensitivity receipt

`jointPlan(weights)` and `jointReceipt(weights, scenarios)` use a deterministic two-level, two-factor design. The four coordinates are ordered `(-1,-1), (-1,1), (1,-1), (1,1)`. Supply four joint weights in integer parts per thousand with balanced marginals, then one complete bounded integer response vector per named scenario, nominal first. Record the design, responses, scenario rationale, and source revisions separately. The design hash pins only the serialized design settings, not the response inputs or their provenance.

In the nominal vector `[2,-4,-2,4]`, the balanced factorial contrasts recover an interaction coefficient of `3`, whose variance component under the **balanced** law is `9`. That component is not a variance attribution under the coupled law. Compare the same nominal vector under coupled weights `[480,20,20,480]` and independent weights `[250,250,250,250]`: the 5th to 95th percentile endpoints are `[2,4]` and `[-4,4]`, respectively, using the smallest response whose cumulative mass reaches each cutoff. These are discrete distribution quantiles, not confidence intervals. One-axis checks cannot recover paired mass. The alternative response vector swaps the first-ranked absolute main effect; both factors span ranks `1–2` across the specified scenarios. By the declared rule, measure both together unless one factor is first in every scenario. Rank ranges describe these scenarios only, not sampling uncertainty or probability of a rank.

## Validity envelope and model agreement

`validityEnvelope({ axes, monitor, observations })` takes two ordered numeric axes, a monitoring variable with a unit, an estimand and maximum, and at most one comparable lower/upper interval per grid point. Supply bounds in the declared unit; the estimand identifier must match exactly. A cell passes only when its upper bound is at or below the maximum, fails only when its lower bound is above it, and is uncertain otherwise. A missing observation is unchecked. Record how bounds were obtained and their coverage separately; the checker does not estimate them.

The supplied monitor is sorting delay, maximum `10` seconds per assigned cart. Both single-axis shifts `(1,0)` and `(0,1)` pass, but `(1,1)` fails (`[11,13]`); the two neighboring pass/fail pairs bracket the transitions between tested levels `0` and `1`. The stress interval `[9,11]` at `(1,2)` is uncertain, and the high-high corner `(2,2)` remains unchecked despite passing edge cells `(2,0)` and `(0,2)`. The receipt does not interpolate, assume monotonicity, or claim a continuous failure region.

`modelConvergence` applies the same rules across named model observations on the same grid. The first level of each axis defines the baseline; record model assumptions and a non-baseline stress cell per assumption being investigated. Models `a` and `b` pass at baseline under a shared arrival-mix assumption; `c` fails. Neither agreeing model reports the designated stress cell `(2,2)`. Their agreement is conditional on an unstressed shared assumption, not independent confirmation. Even when both supply a stress result, the checker does not infer model independence.

No external, human, native-tool or cross-runtime verification is claimed.
