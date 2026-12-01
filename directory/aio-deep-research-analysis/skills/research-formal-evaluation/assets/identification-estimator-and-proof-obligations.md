# Formal evaluation: bounded identification and worked cases

From the checkout root, replay the new assertions and the matching existing checks together:

```sh
node --test test/research-formal-evaluation/scripts/check-identification-estimator-and-scope.test.mjs test/research-formal-evaluation/exchange-equilibrium-and-rotation-gradient.test.mjs test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/scripts/check-proof-continuation-and-receipt-triage.test.mjs test/research-formal-evaluation/proof-axiom-inventory-and-amortized-cost.test.mjs
```

All cases use fictional data and local arithmetic. The new fixture is proposed, not run for this handoff. A toy proof receipt is not a native tool result.

## Identification and estimator obligations

- **`3a68a09d` — Partial identification.** The estimand is the mean binary outcome in a fixed five-record roster. Observe `1, 0, 1, ?, ?`. With `m` the missing-record mean, the full mean is `(3/5)(2/3) + (2/5)m`. The proposed point substitutes `2/3` for `m`; that equality is not supported and fails for the compatible completion `(0,0)`. Enumerate both unknown outcomes without extra assumptions: the sharp set is `{2/5, 3/5, 4/5}`, with attained bounds `[2/5, 4/5]`. The fixed-roster calculation uses the observed success count and the missing count directly for the two endpoints. It gives neither a point estimate nor a sampling interval for a population.
- **`4ea95350` — Sufficiency and a separate limit obligation.** For independent Bernoulli outcomes with probabilities `p` and `p²`, `(1,0)` and `(0,1)` both have sum 1. Their likelihood ratio is `(1+p)/p`, equal to 3 at `p=1/2` and 4 at `p=1/3`. A sufficient statistic would make this ratio parameter-independent within the same statistic value, so the sum is not sufficient. Separately, for iid draws with mass `3/4^k` at `2^k`, `k ≥ 1`, the masses sum to 1 and the mean is 3 by geometric series. Each term of the second moment contributes 3, so the second moment diverges. The finite prefixes illustrate but do not prove divergence; the series argument does. The missing finite second moment blocks the usual finite-variance CLT step, so this argument supplies no root-n limit variance. It does not rule out limits under other normalizations.

## Worked models and claim scope

- **`33716d3a` — Existing two-good exchange.** Use the normalized market replay (`f8e15103` in the checkout command). Good 1 is the numeraire and normalized prices are `(1,1)`. At allocation `((1,1),(1,1))`, budget residuals and market-clearing residuals are all zero at tolerance `1e-9`. Changing the first allocation to `(1,0.5)` still satisfies both budgets, but good 2 has clearing residual `−0.5`, so reject it. An absent resource constraint is uncheckable rather than passing.
- **`878e29c0` — Existing coordination game.** The game replays `e736f17c` and `f05c1ab7` retain `AA` and `BB` as simultaneous pure Nash equilibria without a selection premise. In the information variant, player 2 observes player 1's move before acting, so check a contingent plan and optimality after each first move. Backward induction gives `A` after `A`, `B` after `B`, and player 1 chooses `B` for payoff 2 rather than 1. Thus `BB` is the pure subgame-perfect outcome of the changed game, not a selection result for the original one. Mixed strategies are outside these replays.
- **`192f596f` — Rotation delta.** Reuse the analytic setting of the existing one-qubit rotation example: apply `R_y(θ)` to `|0⟩`, then measure `Z`. At `θ=π/6` compare the amplitude-derived expectation and parameter-shift derivative with `√3/2` and `−1/2`; both absolute errors must be at most `1e-12`. Flipping only the derivative passes the value check but fails the derivative check. No device, provider simulator, or statistical claim is involved.
- **`a208e86e` — Scope revision.** Reuse `doubling-bound/v1#I` and its input rows. The negation of “for every `x` in `D`, `2x ≥ x`” is “there exists `x` in `D` with `2x < x`.” At `x=−2`, the comparison is `−4 < −2`. Removing just that witness is ad hoc and leaves `−1` as a counterexample. The guard `x ≥ 0` follows from `2x−x=x`, not from the identity of the witness. It supports a conditional claim on the guard, not validation of the original domain or a change to an actual input contract.

## Proof receipts: native criteria stay open

Reuse the existing toy receipt checks for exact statement comparison, stale digest rejection, transitive axiom checks, placeholders and unresolved work. Their declared builds and deterministic budget do not establish compilation, exported types, dependency inventories, or actual timeouts. The following remain open:

| Criteria (prefixes) | Missing observation |
| --- | --- |
| `a399a52b` | Completed arithmetic proof and actual forced proof-checker timeout, with tool version and statement locator. Timeout is unresolved, not false. |
| `b06c6caa` | Pinned project/build identity binding source statement, current export and allowed axioms; stale native export rejected. |
| `f7f621b4`, `3c6486d1` | Successful native build with a weaker export classified as a claim mismatch; separate native prohibited-axiom case fails the receipt. |
| `6fb2ec1a`, `7ce075c3`, `7e3a84aa` | Pinned clean native check of the exact toy theorem, exported type and axiom inventory, contrasted with placeholder and transitively admitted builds under the same policy. |
