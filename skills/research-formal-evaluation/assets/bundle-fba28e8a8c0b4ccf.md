# Formal evaluation worked cases

These fixed synthetic fixtures complement the [assumption and counterexample replay](assumption-counterexample-trace.md). From the repository checkout, run:

```sh
node --test test/assumption-counterexample-trace.test.mjs test/bundle-fba28e8a8c0b4ccf.test.mjs
```

The two fragments belong to frozen packet `B-fba28e8a8c0b4ccf`, snapshot `09c349ab248fcca7aad28c6ba8c71ed4cd5c5e28d8540a968e7def424466c79c`. Each criterion prefix below identifies a separate named test. These checks run offline in Node, without an external proof checker or quantum device. They do not validate a manuscript, real rule observation, theorem, or hardware run.

## F-09f65541266a55ca: Exchange and collaboration models

### Two-good exchange (`c166ee78`, `c50d83b1`)

Use a pure exchange environment with two consumers and two goods. Manuscript symbols: `p_g` is the price of good `g`, `w_ig` is consumer `i`'s endowment of that good, and `x_ig` is their candidate consumption. Quantities are nonnegative; prices and incomes are positive; both consumers have equal-share Cobb–Douglas utility. Link the individual budget `p·x_i ≤ p·w_i` and the resource constraint `Σ_i x_ig = Σ_i w_ig` to the competitive-equilibrium claim. Under these assumptions the individual demand is `(p·w_i)/(2p_g)` for each good. The claim is limited to the listed endowments and utility; the test checks a candidate, not existence or uniqueness in other economies.

- **`c166ee78`:** With `p=(1,1)`, `w_1=(2,0)`, `w_2=(0,2)` and `x_1=x_2=(1,1)`, the budget, clearing, and individual demand residuals are zero. The budget residual must be at most `1e-9` (underspending is budget-feasible); clearing and demand residuals must have absolute value at most `1e-9`. An overspending candidate has budget and clearing excess `1`. An affordable but non-clearing candidate has clearing residual `−0.5` for good 2. The check rejects both and also rejects simply consuming the endowments, which clears but does not match individual demand. Removing the resource constraint produces `uncheckable`, not a passing equilibrium. Missing assumptions or candidate solution also block the check.
- **`c50d83b1`:** Keep numeric `w` but remove its manuscript definition. The check returns `uncheckable: symbol:w`; it also blocks the draft handoff if the scoped claim is absent. The repaired record links the environment, feasibility, and claim and runs the same positive and negative residual checks.

### Collaboration game (`e736f17c`, `f05c1ab7`)

Two players choose `A` or `B`. The common payoff is `t` at `AA`, `2` at `BB`, and `0` on mismatches. These checks enumerate pure strategies only; no mixed-equilibrium or equilibrium-selection claim is made. At `t=1`, a simultaneous player's best response to `A` is `A`, and to `B` is `B`. Keep both pure coordination equilibria without a selection premise.

- **`e736f17c`:** Appending a promise of `A`, or an unsupported claim of enforcement, leaves both players' best responses and both equilibria unchanged. In a separate synthetic rule observation, player 1's feasible action set is restricted to `{A}`. Now player 2 responds `A`, and `AA` is the only equilibrium of the restricted game. This is a change in feasible actions, not the information experiment below.
- **`f05c1ab7`:** `AA` requires `t ≥ 0` because a unilateral deviation pays `0`; it is strict for `t > 0`, weak at `t=0`, and absent at `t=−1`. `BB` is strict at all three tested values. Retain the failed illustration: predicting `AA` for `t=−1` yields only `BB` on enumeration.
- **Information change checked in both tests:** Restore the unrestricted action sets at `t=1`; player 2 now observes player 1's move before acting. Evaluate pure subgame-perfect equilibrium, not simultaneous Nash equilibrium. Player 2's contingent plan responds `A` to `A` and `B` to `B`, including the off-path response. Player 1 chooses `B` for payoff `2` over `1`, so the outcome is `BB` under this changed information structure.

## F-111a6aba89d3074e: Normalization, revision, and rotation checks

### Normalized market (`f8e15103`)

Reuse the same two-good fixture with good 1 as numeraire (`p_1=1`). The check sums candidate demand and endowment supply by good before comparing them:

| Good | Price | Candidate demand | Supply | Deliberate non-clearing demand |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1 | 2 | 2 | 2 |
| 2 | 1 | 2 | 2 | 1.5 |

The deliberately non-clearing candidate uses `(1,0.5)` for consumer 1; both budgets pass, but good 2 fails clearing by `−0.5`. A missing resource constraint remains `uncheckable` under the same gate.

### Lemma revision ledger (`2138aa74`, `457b7a1d`)

Reuse `doubling-bound/v1`. The prior lemma `I: 2x ≥ x` depended on `A: x ≥ 0`; the revision drops `A` but claims the full replay domain. The replay flags the missing required premise, exposes the witness `x=−2`, reopens `I` and reopens `F: 2x+1 ≥ x` through its dependency on `I`. To extend either claim beyond its guarded scope, justify the input guarantee or furnish a replacement bound and retrace `F`. The theorem disposition is `not assessed`, not a proof or invalidity judgment.

- **`2138aa74`:** The revised lemma's declaration also reuses `x` for the doubled input while `U` still uses `x` for the original input. Both meanings are reported; renaming the revised declaration removes that conflict without closing the missing-premise obligation.
- **`457b7a1d`:** Compare the full review disposition for independent `U: x² ≥ 0` before and after. Its statement, status, rationale, lack of dependencies, and lack of outstanding evidence needs stay the same. The replay keeps only the dependent steps open for the lost assumption.

### Single-rotation gradient (`ecee514d`)

Start in `|0⟩`, apply one `R_y(θ)` rotation and measure `Z` in an analytic one-qubit simulation. The reference is `d cos(θ)/dθ = −sin(θ)`. Compute the half-difference of simulated `Z` expectations at shifts `θ ± π/2` from the squared amplitudes. A second calculation samples ±1 from the same shifted probabilities with a fixed PRNG seed and 4096 shots per shift.

| Angle | Seed | Analytic derivative | Exact-amplitude shift | Shot estimate | Estimated standard error |
| --- | ---: | ---: | ---: | ---: | ---: |
| `π/6` | 17 | −0.500000 | −0.500000 | −0.492188 | 0.009619 |
| `π/3` | 29 | −0.866025 | −0.866025 | −0.879639 | 0.005255 |

Only the exact-amplitude shift is subject to the `1e-12` numerical tolerance. The shot calculation reports a separate standard error from the two sample-mean variances (combined for a half-difference); the tests compare the fixed-seed drift to four estimated standard errors as a replay sanity check, not as a coverage guarantee. This does not test a vendor simulator, circuit hardware, or device calibration.
