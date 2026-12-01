# research-formal-evaluation references

Worked examples and method guides for the research-formal-evaluation skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="assumption-counterexample-trace"></a>

## Assumption counterexample trace

Use this example to check what changes when a counterexample invalidates a premise. Follow dependencies through intermediate results, and keep claims that do not depend on the premise out of the revision.

### Fixture: `doubling-bound/v1`

The full input domain is `D = {-2, -1, 0, 1, 2}`. The initial check used only `{0, 1, 2}` and provisionally extended its dependent claims to all of `D` using premise `A`: every admitted input is nonnegative. The independent claim `U` is `x² ≥ 0` for every `x` in `D` and does not require `A`.

| Step | Depends on | Result at the same admitted witness `x = -2` | Disposition |
| --- | --- | --- | --- |
| `A`: every input is nonnegative | — | `-2 ≥ 0` is false | Failed on `D` |
| `I`: `2x ≥ x` | `A` | `-4 ≥ -2` is false | Reopen the unguarded result |
| `F`: `2x + 1 ≥ x` | `I` | `-3 ≥ -2` is false | Reopen the unguarded claim |
| `U`: `x² ≥ 0` | — | `4 ≥ 0` is true | Unchanged, with no new evidence needed |

`-1` also breaks `A` and `I`, but satisfies `F` with equality. Use `-2` to show that the extra `1` does not in general rescue `F`. Keep `0` in the restricted set: it tests the equality boundary of `I`.

### Qualified result and remaining obligations

- **`I`:** For `x` in `D` with `x ≥ 0`, `2x ≥ x`. The restriction is justified by the derivation: `2x − x = x`, which is nonnegative exactly when the guard holds. For an unguarded claim, verify the input guarantee or find a replacement bound over all admitted inputs.
- **`F`:** For `x` in `D` with `x ≥ 0`, `2x + 1 ≥ x`. Adding `1` preserves the guarded intermediate lower bound. This is the scope of the traced argument, not a claim that the guard is necessary for `F` on its own. For broader scope, verify the revised intermediate bound covers all admitted inputs and recheck the final inequality on that scope, including negative inputs.
- **`U`:** A square is nonnegative regardless of an input's sign. Leave the statement, confidence reason, and evidence needs unchanged.

Do not silently shrink `D` by deleting `-2` or report the guarded check as closure of the original claims. Record any independently justified change to the input contract separately.

From the skill directory, run `node scripts/check-assumption-counterexample-trace.mjs` to enumerate all five inputs. This is a fixed synthetic check using Node integer arithmetic, not a solver run or verification of a real input contract.

<a id="bounded-formal-evaluation-checks"></a>

## Bounded formal evaluation checks

From the checkout root, run the shared acceptance fixture and the existing replays it builds on:

```sh
node --test test/research-formal-evaluation/scripts/check-bounded-formal-evaluation.test.mjs test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/falsification-circuit-and-premise-propagation.test.mjs test/research-formal-evaluation/constrained-equation-and-derivative-narrowing.test.mjs
```

These are fictional records and bounded offline checks. The verdicts below describe their expected fixture outputs, not observations of a real system, instrument, scientific study, proof checker, or hardware backend.

### Review premises and conditional conflicts

Record each premise's provenance (explicit or inferred), consequence of failure, evidential support, and decisive validation check in separate fields. Put untested necessary premises ahead of untested minor premises and retain documented premises in the register rather than queuing them again. An inferred assumption that an error bound transfers to another batch needs a held-out target-batch check; the documented inclusive rounding boundary retains its toy spec locator. Unsupported is not contradicted.

For precision ≥95 and latency ≤10 in the toy schedule table, neither fixed schedule attains both targets. Link the conditional conflict to the fixed-sampling premise. The proposed check measures both quantities under fixed and variable schedules against the same targets. Keep the conflict open while the premise is untested, even with a candidate that appears to meet both. The positive synthetic control both contradicts the premise and provides a satisfying row. This does not establish that no other fixed schedule exists outside the fixture.

Reuse `test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs` for propagation. Treat `x` as a corrected reading minus its reference, `A` as the premise of a nonnegative deviation, `I` as the derived metric bound, and `F` as the dependent claim. The admitted `−2` reopens both `A → I` and `I → F`. Recover the first edge with an established input guarantee or replacement metric bound, and the second by showing scope coverage and rechecking the final inequality. The independent square record stays unchanged. Guarded recomputation does not restore the original unguarded claim.

### Explain a supplied derivation; keep estimator obligations visible

Transcribe the two supplied lines without filling in the omission in the transcription:

```text
y = A(x + z)
y = Ax + Az
```

Here `A` is a real `2×3` matrix, `x` and `z` are real `3×1` columns, and `y` is `2×1`. For output row `i`, the first line sums `Aᵢⱼ(xⱼ + zⱼ)` over the three columns. Distribute the coefficient inside each term and split the finite sum; the resulting sums are the `i`th entries of `Ax` and `Az`. Each row uses the same weights for both input contributions. A fixture computes `[12, 11]` on both sides for one input set. That example is a **check only**; the coordinate argument accounts for the omitted step.

For the toy estimator `Tₙ = mean(X₁,…,Xₙ) + 1/n`, suppose each `Xᵢ` has common finite mean `θ` but dependence is unspecified. Decompose `Tₙ − θ` into `mean(X) − θ` and the deterministic `1/n` term, which tends to zero. Return a `convergence-in-probability` obligation for the first term; common finite means do not justify a weak law for this dependence structure. A common shock taking either `−1` or `1` at all positions illustrates the gap. Also keep a `second-moment` obligation for any claimed limit variance: the second moment and conditions for a limiting variance were not supplied. A finite numeric check discharges neither obligation.

### Scope a falsifier and classify its outcome

Declare the prediction, test boundary, decision limit, acceptable measurement error, and calibration before choosing a test. The toy limit is `5` and the error allowance is `0.5`; the cheaper candidate has error bound `2`, so the other candidate is the least costly capable test in the list. If its required calibration is missing the test is `untestable`; do not fall back to the cheap test as if it were decisive. Reuse the base calibration and adequacy replay in `test/research-formal-evaluation/falsification-circuit-and-premise-propagation.test.mjs`.

For the error-bounded extension, a calibrated, adequate test at the boundary refutes the scoped claim only when `reading − error > 5`. If `reading + error ≤ 5`, it is `not-refuted`, not proved. A straddling interval or inadequate sample is `inconclusive`; a test that never reached the required boundary receives `boundary-not-reached` even if its nominal reading looks contrary. No verdict transfers outside the declared scope.

### Check the model and preserve formal batch outcomes

For the toy review queue, crosswalk each message by ID, origin, and destination: `submit: draft → pending`, `review: pending → reviewed`, `ack: reviewed → done`. The declared internal `wait` is not a diagram message. Reject the variant omitting `ack`; reject undeclared externally visible transitions. In the complete finite model, every reachable entry to `done` comes from `reviewed` via `ack`. With no fairness assumption, `submit, review, wait, wait, …` is a counterexample to eventual completion. An omitted message and a permitted infinite wait are different defects. Unspecified behaviors and implementation equivalence stay unproved.

Emit a row per Boolean query with the input locator, assignment count, verdict, and witness if any. The intentionally unordered locators `#7`, `#2`, `#9`, `#1` yield `SAT`, `UNSAT`, `timeout`, `malformed` in that order. `UNSAT` requires complete enumeration. The local synthetic `timeout` is a deterministic assignment budget, not elapsed time or an observed solver timeout. The same query produces a witness when the budget is sufficient.

### Compare reference and numeric outcomes without widening scope

- **Two-level state.** Apply two real `π/4` rotations to the first basis state; the population of the second basis state matches the closed-form `sin²(π/2) = 1`. In the dissipative toy recurrence, halve the second-state population and transfer the remainder to the first state each step. At step three the population is `1/8`, and trace and positivity pass. Against the separate steady-state reference of `0`, this short run is nonconverged; 48 steps meet the fixture tolerance. Check the smaller eigenvalue as well as trace, so a trace-one matrix with excessive coherence is rejected. A completed run is not automatically physical or converged.
- **Diffusion stencil.** For the declared one-dimensional explicit diffusion stencil use `r = diffusivity × dt / dx² ≤ 1/2`. Check `r=1/4`, `1/2`, and `3/4` as within, on, and above the bound. Missing grid spacing is `incomplete`, not instability. Do not apply the bound to another scheme or infer accuracy from passing it.
- **Exact linear and rational calculations.** Solve the integer-coefficient two-equation toy system as ratios; check substitution by clearing the nonzero determinant and verifying two zero residual numerators. A zero determinant does not support a unique solution. Keep binary64 residuals for the rounded decimal candidate in a separate diagnostic. Reuse the constrained-equation and seeded rational-export cases in `test/research-formal-evaluation/constrained-equation-and-derivative-narrowing.test.mjs` for rejecting extraneous roots and preserving the exclusion: \((x^2-k^2)/(x-k)=x+k\) only for \(x\ne k\) (here \(k=4\)). Do not assign the simplified value at the excluded point.
- **Two-qubit circuit.** Start in `00` and measure in the computational basis. For `X1, H0, CX01, CX01`, `X1` takes `00` to `01` and `H0` splits that state into `01` and `11` with equal weights. The adjacent self-inverse `CX01` pair cancels, so the original and rewritten circuits both have exact probabilities `[0, 1/2, 0, 1/2]` in `00, 01, 10, 11` order with `q0` most significant (`q0q1`). The local analytic enumerator (`halfProbabilities`) reports these as integer numerators over 2. Swapping register significance without converting the readout yields `[0, 0, 1/2, 1/2]` and fails, even if mislabeled as `q0q1`. Report logical depth `3 → 1` with disjoint gates allowed in the same layer. This local calculation does not use a provider simulator or establish backend-aware transpilation or device execution.

<a id="constrained-equation-and-derivative-narrowing"></a>

## Symbolic and formal checks

Run `node --test test/research-formal-evaluation/constrained-equation-and-derivative-narrowing.test.mjs` from the checkout root. The bounded synthetic computations use standard Node arithmetic and JSON. Exact comparisons use small integers or explicitly represented radicals and ratios. Floating-point residuals and finite differences are separate diagnostics. No general solver, external proof checker, or external source was run. The acceptance IDs below identify units in frozen packet `B-6483dc1be3419310`; they are not closure claims.

### F-839368e6b849c605 — domain-safe symbolic verification

#### 4707105b — constrained equation

Solve `sqrt(x−1)/(x−1) = (x−3)/(x−1)` over the reals with `x > 1`. Multiplication by the nonzero denominator and squaring yield `(x−2)(x−5)=0`, which is a necessary condition, not a substitute for the original equation. At `2` the original sides are `1/1` and `−1/1`: reject it. At `5` both are `2/4`: retain it, so the solution set is `{5}`. `1` is outside the domain. A separate numerical evaluation of both original sides gives residuals `2` and `0` at `2` and `5`, respectively, against absolute tolerance `1e−12`; the residual does not determine exact validity.

#### 919f95d8 — polynomial domains

For `x²−2=0`, the two real roots are `±sqrt(2)`. For each root, squaring the exact representation `a·sqrt(2)` gives `a²·2=2`, so substitution gives `0` without rounding. There are no integer roots: any such root must divide `2`, and testing the integer candidates returns a verified empty list. A request for another domain is explicitly `unsupported`, with no solution list. The companion constrained-equation test supplies the rejected candidate, excluded point, and independent residual required by the shared consolidated criterion.

#### c73569fa — exact derivative

For `f(x)=(x²−1)/(x−1)²`, simplify to `(x+1)/(x−1)` only where `x≠1`. The quotient rule gives `((x−1)−(x+1))/(x−1)² = −2/(x−1)²`. Both the original value and derivative are undefined at `1`. At `−1, 0, 3`, the exact derivatives are `−1/2, −2, −1/2`; independently centered differences on the unsimplified function agree within `1e−8` at step `1e−5`. The companion constrained-equation test supplies the rejected candidate and exact-versus-numeric residual evidence for the shared consolidated criterion.

#### dd394029 — seeded export

The fixed recurrence `(5·seed+1) mod 16` yields `k=4` from seed `7`. Set `(x²−k²)/(x−k)=k+3`. Clearing the denominator gives `(x−k)(x−3)=0`: at `3`, exact substitution gives `−7/−1=7`; at `4` the denominator is zero and the candidate is excluded. Decoded JSON export values from guarded `x+k` match the original fraction at `0, 3, 5` (`4, 7, 9`), and keep `null` at `4` as an undefined marker, not a numerical value.

### F-89d41763db611ad1 — traceable derivation and structural audit

#### 8867da9d — monotonicity

**Original claim, unproved and refuted:** for all reals `a≤b`, `a²≤b²`. At `a=−2, b=−1`, the squares are `4, 1`.

**Weaker theorem:** for real `0≤a≤b`, `a²≤b²`. Set `u=a` and `v=b−a`, so each is nonnegative. Then `b²−a²=(u+v)²−u²=2uv+v²≥0`, proving the claim, including equality. The test checks the witness and the exact coefficients of the polynomial identity, not just sampled points. The inequality uses the assumptions on both `u` and `v`.

#### 960fac6c — real self-bound

**Original claim, unproved and refuted:** `x²≥x` for all real `x`. At `x=1/2`, multiplication by the positive denominator squared gives `1<2`.

**Weaker theorem:** if real `x≥1`, then `x²≥x`. Put `u=x−1≥0`; `x²−x=(1+u)²−(1+u)=u+u²≥0`. This proves the bound on `[1,∞)`; it does not assert that interval is the maximal domain. The local test checks the scaled witness and exact coefficients of the identity.

#### b4a6da65 — missing premise

Reuse the [assumption and counterexample replay](#assumption-counterexample-trace) on `D={−2,−1,0,1,2}`. The unguarded claim `F: 2x+1≥x` on `D` is blocked and refuted by `−2` (`−3<−2`). Normalize its dependency chain as `A: x≥0 → I: 2x≥x → F`. It is `I` that requires the guard in this argument, because `2x−x=x`. Separately, for all `x∈D` with `x≥0`, that difference is nonnegative; adding `1` gives `2x+1−x=x+1≥0`, proving guarded `F`. Enumeration checks every guarded input, leaves unguarded `I` and `F` reopened, and does not change the independent square claim `U`. No guarantee that admitted inputs satisfy the guard was established.

#### 16b47d07 — structural correspondence

Both carriers have order `0<1<2`; map source `0,1,2` to target `0,0,1`. All nine pairs are checked for order preservation. Equality is not reflected: distinct `0` and `1` map to `0`. For source `max`, both the target join for `0<1<2` and the join for `2<0<1` match on the image `{0,1}`, but their results on `(0,2)` are `2` and `0`. The correspondence is ambiguous, not selected. Source cyclic successor (`x↦(x+1) mod 3`) has no proposed target operation; its correspondence is unevaluated and unknown. Retain the checked order property and give no equivalence verdict.

<a id="exchange-equilibrium-and-rotation-gradient"></a>

## Formal evaluation worked cases

These fixed synthetic fixtures complement the [assumption and counterexample replay](#assumption-counterexample-trace). From the repository checkout, run:

```sh
node --test test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/exchange-equilibrium-and-rotation-gradient.test.mjs
```

Each criterion prefix below identifies a separate named test. These checks run offline in Node, without an external proof checker or quantum device. They do not validate a manuscript, real rule observation, theorem, or hardware run.

### F-09f65541266a55ca: Exchange and collaboration models

#### Two-good exchange (`c166ee78`, `c50d83b1`)

Use a pure exchange environment with two consumers and two goods. Manuscript symbols: `p_g` is the price of good `g`, `w_ig` is consumer `i`'s endowment of that good, and `x_ig` is their candidate consumption. Quantities are nonnegative; prices and incomes are positive; both consumers have equal-share Cobb–Douglas utility. Link the individual budget `p·x_i ≤ p·w_i` and the resource constraint `Σ_i x_ig = Σ_i w_ig` to the competitive-equilibrium claim. Under these assumptions the individual demand is `(p·w_i)/(2p_g)` for each good. The claim is limited to the listed endowments and utility; the test checks a candidate, not existence or uniqueness in other economies.

- **`c166ee78`:** With `p=(1,1)`, `w_1=(2,0)`, `w_2=(0,2)` and `x_1=x_2=(1,1)`, the budget, clearing, and individual demand residuals are zero. The budget residual must be at most `1e-9` (underspending is budget-feasible); clearing and demand residuals must have absolute value at most `1e-9`. An overspending candidate has budget and clearing excess `1`. An affordable but non-clearing candidate has clearing residual `−0.5` for good 2. The check rejects both and also rejects simply consuming the endowments, which clears but does not match individual demand. Removing the resource constraint produces `uncheckable`, not a passing equilibrium. Missing assumptions or candidate solution also block the check.
- **`c50d83b1`:** Keep numeric `w` but remove its manuscript definition. The check returns `uncheckable: symbol:w`; it also blocks the draft handoff if the scoped claim is absent. The repaired record links the environment, feasibility, and claim and runs the same positive and negative residual checks.

#### Collaboration game (`e736f17c`, `f05c1ab7`)

Two players choose `A` or `B`. The common payoff is `t` at `AA`, `2` at `BB`, and `0` on mismatches. These checks enumerate pure strategies only; no mixed-equilibrium or equilibrium-selection claim is made. At `t=1`, a simultaneous player's best response to `A` is `A`, and to `B` is `B`. Keep both pure coordination equilibria without a selection premise.

- **`e736f17c`:** Appending a promise of `A`, or an unsupported claim of enforcement, leaves both players' best responses and both equilibria unchanged. In a separate synthetic rule observation, player 1's feasible action set is restricted to `{A}`. Now player 2 responds `A`, and `AA` is the only equilibrium of the restricted game. This is a change in feasible actions, not the information experiment below.
- **`f05c1ab7`:** `AA` requires `t ≥ 0` because a unilateral deviation pays `0`; it is strict for `t > 0`, weak at `t=0`, and absent at `t=−1`. `BB` is strict at all three tested values. Retain the failed illustration: predicting `AA` for `t=−1` yields only `BB` on enumeration.
- **Information change checked in both tests:** Restore the unrestricted action sets at `t=1`; player 2 now observes player 1's move before acting. Evaluate pure subgame-perfect equilibrium, not simultaneous Nash equilibrium. Player 2's contingent plan responds `A` to `A` and `B` to `B`, including the off-path response. Player 1 chooses `B` for payoff `2` over `1`, so the outcome is `BB` under this changed information structure.

### F-111a6aba89d3074e: Normalization, revision, and rotation checks

#### Normalized market (`f8e15103`)

Reuse the same two-good fixture with good 1 as numeraire (`p_1=1`). The check sums candidate demand and endowment supply by good before comparing them:

| Good | Price | Candidate demand | Supply | Deliberate non-clearing demand |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1 | 2 | 2 | 2 |
| 2 | 1 | 2 | 2 | 1.5 |

The deliberately non-clearing candidate uses `(1,0.5)` for consumer 1; both budgets pass, but good 2 fails clearing by `−0.5`. A missing resource constraint remains `uncheckable` under the same gate.

#### Lemma revision ledger (`2138aa74`, `457b7a1d`)

Reuse `doubling-bound/v1`. The prior lemma `I: 2x ≥ x` depended on `A: x ≥ 0`; the revision drops `A` but claims the full replay domain. The replay flags the missing required premise, exposes the witness `x=−2`, reopens `I` and reopens `F: 2x+1 ≥ x` through its dependency on `I`. To extend either claim beyond its guarded scope, justify the input guarantee or furnish a replacement bound and retrace `F`. The theorem disposition is `not assessed`, not a proof or invalidity judgment.

- **`2138aa74`:** The revised lemma's declaration also reuses `x` for the doubled input while `U` still uses `x` for the original input. Both meanings are reported; renaming the revised declaration removes that conflict without closing the missing-premise obligation.
- **`457b7a1d`:** Compare the full review disposition for independent `U: x² ≥ 0` before and after. Its statement, status, rationale, lack of dependencies, and lack of outstanding evidence needs stay the same. The replay keeps only the dependent steps open for the lost assumption.

#### Single-rotation gradient (`ecee514d`)

Start in `|0⟩`, apply one `R_y(θ)` rotation and measure `Z` in an analytic one-qubit simulation. The reference is `d cos(θ)/dθ = −sin(θ)`. Compute the half-difference of simulated `Z` expectations at shifts `θ ± π/2` from the squared amplitudes. A second calculation samples ±1 from the same shifted probabilities with a fixed PRNG seed and 4096 shots per shift.

| Angle | Seed | Analytic derivative | Exact-amplitude shift | Shot estimate | Estimated standard error |
| --- | ---: | ---: | ---: | ---: | ---: |
| `π/6` | 17 | −0.500000 | −0.500000 | −0.492188 | 0.009619 |
| `π/3` | 29 | −0.866025 | −0.866025 | −0.879639 | 0.005255 |

Only the exact-amplitude shift is subject to the `1e-12` numerical tolerance. The shot calculation reports a separate standard error from the two sample-mean variances (combined for a half-difference); the tests compare the fixed-seed drift to four estimated standard errors as a replay sanity check, not as a coverage guarantee. This does not test a vendor simulator, circuit hardware, or device calibration.

<a id="falsification-circuit-and-premise-propagation"></a>

## Replay bounded formal evaluations

From the repository checkout root, run:

```sh
node --test test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/falsification-circuit-and-premise-propagation.test.mjs
```

The first file replays the existing dependency trace. The second exercises the bundle with fixed synthetic data and Node built-ins only. The expected observations below are keyed by criterion hash. No upstream materials are needed to run these checks.

### Fragment F-2bd7ff235510c436

#### Scoped threshold (`S-3e01f9a06c09c6a0`)

Criterion `e3d578c7a16a433a8a85c82b2efcc4986b8965a8e5790b7414778752ce84777f`.

- **Original:** For the local claim “corrected mean ≤ 5,” correct each reading by subtracting 1 and require four readings. A single corrected reading of 2 is a negative result with inadequate sample count. A four-reading fixture has corrected mean 7 and refutes the scoped claim with a passing reference check (`4 − 1 = 3`).
- **Consolidated:** One corrected reading of 7 is also inconclusive. Removing or failing the reference check makes the four-reading fixture untestable. A calibrated mean of exactly 5 does not refute the claim; that verdict is not proof of the claim.

#### Circuit receipt (`S-48d98089390ff396`)

Criterion `3a597e63e508e7fdc8229d427f9b324c339ae4f0637fe61db9f1ab395f492753`.

- **Original:** Compare CX to CX preceded by two H gates on the control and followed by a global sign flip, and to CX followed by Z on the control. The local `local-real-statevector/v1` evaluator uses two qubits, real binary64 amplitudes, basis order `00, 01, 10, 11` with `q0` most significant, and absolute amplitude tolerance `1e-12`. It checks output normalization and compares all four basis inputs.
- **Consolidated:** Use one common sign for the entire circuit, not a separate sign per input. The first alternate circuit matches up to that sign; the Z variant matches on `00` but flips the nonzero amplitude for `10`, and neither common sign matches all columns. Hardware remains unverified; no external simulator or backend was used.

#### Premise change (`S-5cd71a77a576b294`)

Criterion `0442be197194901f29cb4225d1eff9a3ac86d0b00d3ee7f3e2fdfb6aabc50050`.

- **Original:** Recompute the three-node model `(x, 2x, 2x+1)` from `(1, 2, 3)` to `(-2, -4, -3)`. Reject `x = -2` under invariant `x ≥ 0`, and report its candidate direction (`2x+1 < x`) separately. At `x = -1`, the invariant also rejects the candidate even though the candidate meets the bound.
- **Consolidated:** Reuse the `doubling-bound/v1` trace, which admits negative inputs to challenge the premise. The failing premise `A` reopens `I`, then `F`, with distinct missing checks: restore or replace the nonnegative-input bound, then verify the intermediate bound and final inequality over all admitted inputs. The unrelated square branch keeps its prior record. Rejection under the guarded model and failure over the expanded domain are different observations.

#### Positive-real restriction (`S-5cd71a77a576b294`)

Criterion `1ed7b2f2c19b8abdc1ca1a42912b14a159eef4282d6fa9dc4495b1f7cea4ac26`.

- **Original:** Change the shared lemma's domain label from all reals to positive reals. Flag the all-real restatement and keep applications with missing or nonpositive lower bounds open.
- **Consolidated:** Reopen only uses of the changed lemma. The one application with exact positive lower bound `3 − 1 = 2` can reclose locally; the zero bound cannot discharge strict positivity. The unrelated claim is unchanged. This checks qualification and local evidence, not the lemma's proof.

### Fragment F-9a8717a7b858f87c

#### Nonzero helper restriction (`S-5cd71a77a576b294`)

Criterion `3d7708a16aeda6d2e5c7783b0341a006942b2592d08c577ab7c078340103b424`.

- **Original:** Narrow the helper from all integers to nonzero integers and preserve the immutable prior audit. Reopen both direct consumers before checking applications.
- **Consolidated:** Only the checked use recloses on `1 − 3 = −2`. An unchecked use remains open for nonzero evidence, the zero control cannot reclose, and the unrelated entry is preserved unchanged.

#### Conjunction roles (`S-5cd71a77a576b294`)

Criterion `5706b7fe1cde727cfb58dbdea44118b0f5b2b0dc8228d4cc92c6fd3c27b15e30`.

- **Original:** Enumerate all four Boolean pairs for `a && b`. Each controlled factor alone is necessary but not sufficient; together they are necessary and sufficient in this truth table. Keep the proxy (`proxy = a`) unclassified because it never varies independently. Record strength as complete for the fixed Boolean fixture and untested independently for the proxy; those labels are separate from factor roles.
- **Consolidated:** Replay the existing `A → I → F` reopening and evidence requests alongside the role register; the independent square branch is unchanged before and after.

#### Three-theorem propagation (`S-5cd71a77a576b294`)

Criterion `61858d0d513731e13c5a03587078ec64460fc8245be814bfbae93ffdc55c0b14`.

- **Original:** Follow reverse dependencies from the narrowed lemma to a direct theorem and its transitive consumer. The third theorem is independent. The transitive use computes `3 − 3 = 0`, so its nonzero condition cannot be discharged for these inputs.
- **Consolidated:** Exactly two theorems reopen. Only the direct use recloses, on an independent calculation of `−2`; report the transitive use and its unsatisfied obligation explicitly.

#### Circular edge and revision gate (`S-5cd71a77a576b294`)

Criterion `9117a2b769ff8fdf0e71ee4a8acbf41af090f69f454f5077466519a2906a0ad0`.

- **Original:** Detect the concrete cycle `lemma → checked-use → lemma` with the critical use unsupported. Remove the back edge and hash the exact graph and inputs as serialized by the fixture. The repaired case stays open without a check, with a stale revision, with a wrong finding ID, or when recomputation contradicts a declared successful check. Only the receipt for the repaired fixture, backed by computing `5 − 3 ≠ 0`, closes the synthetic finding locally.
- **Consolidated:** Replay the narrowed shared lemma on the repaired graph. The two affected consumers reopen, the independently checked use recloses, and the other use remains open. Revision matching is not evidence of mathematical validity by itself.

These are fixture-level checks, not external proof checks or proof of any broader theorem. No hardware, benchmark runtime, native compilation, external approval, or ledger closure is established by this replay.

<a id="guarded-limit-and-quantum-rewrite-replay"></a>

## Formal derivations and circuit checks

All examples are synthetic. The algebraic arguments below and the finite Node replays are separate kinds of evidence; neither invokes an external proof checker. To replay from the repository checkout root:

```sh
node --test test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/guarded-limit-and-quantum-rewrite-replay.test.mjs
```

### Fragment F-5c2d675abda8511e: traceable derivation

#### 33941093 — Stop at the missing continuity premise

**Original trace.** Proposed formula: the limit of `Q(h) = g(h)/h` at zero is `f(0)` for any real-valued `f` defined near zero. **Substitution:** insert `g(h) = h f(h) + h²`. **Rearrangement:** for `h ≠ 0`, cancel `h` to obtain `Q(h) = f(h) + h`. **Limit:** `h → 0` gives `h → 0` in the second summand, but identifying the first summand's limit with `f(0)` needs justification. Stop there; do not conclude the proposed formula.

**Consolidated result.** Take `f(0)=0` and `f(h)=1` for `h≠0`; then `Q(h)=1+h` has limit `1`, not `0`. Retain the broad claim as rejected, not proved. A narrower theorem holds if `|f(h)−f(0)| ≤ L|h|` for all `0<|h|<r`, with `L≥0` and `r>0`: the rearrangement and triangle inequality give `|Q(h)−f(0)| ≤ (L+1)|h|`. For any `ε>0` choose `δ=min(r, ε/(L+1))`; when `0<|h|<δ`, the error is less than `ε`. The replay checks signed dyadics for the jump witness and the affine control `f(h)=2+3h`, not universal quantification.

#### 6ce29e8f — Split the parameter regimes

**Original trace.** Start with `py=p+p²`. Factor the right side as `p(1+p)`; cancellation, and hence the exact identity `y=1+p`, is valid only for `p≠0`. Substitution verifies it. For `p=0`, the original equation reduces to `0=0`; both `y=0` and `y=1` satisfy it. Leave determining the intended zero-regime value as a distinct open obligation that needs an extra premise.

**Consolidated result.** `y≈1` is an absolute-error approximation on `0<|p|≤1/16`, with tolerance `1/16` since `|y−1|=|p|`; it is not a prescription at zero. The replay checks both signs, the tolerance endpoints and the failure at `p=1/8`, plus distinct zero solutions. This same split supplies the consolidated evidence for 75707f85, 781486e7, 09bf1683 and 2ad63574; it does not replace their original checks.

#### 75707f85 — Relax monotonicity without losing the counterexample

**Original trace.** Reuse the [assumption and counterexample replay](#assumption-counterexample-trace). View its five inputs as increments of `(a,b,c)=(0,x,2x)`. Pin the start `a=0`, constant-step recurrence and domain in both branches. Replace nondecreasing order (`x≥0`) with allowing each increment to be at least `−2`. Then `I: c≥b` fails at `−2` and `−1`; the old inference from `I` to `F: c+1≥b` no longer covers all inputs. `F` fails at `−2` but still holds at `−1`. Keep the guarded branch and the counterexample branch `(0,−2,−4)`; the independent square `(b−a)²≥0` does not change. **Consolidated check:** independently replay the nonzero, zero, and tolerance branches of 6ce29e8f.

#### 781486e7 — Relax independence with fair marginals pinned

**Original trace.** Let `X,Y` take signs `±1`. Pin the supports and both fair marginals. If `a=P(++ )`, the row and column sums force `P(+-)=P(-+)=1/2−a` and `P(--)=a`. Parameterizing `a=(1+r)/4` gives `P(x,y)=(1+rxy)/4` for `|r|≤1`. Compare `r=0` (independent) with `r=1/2` (dependent); exact enumeration retains `P(X=1)=1/2` and changes `P(X=Y)` from `1/2` to `3/4`. **Consolidated check:** replay 6ce29e8f with its own parameter `p`; `r=0` in the sign model is not the unresolved `p=0` regime.

### Fragment F-6a472c1cad5115d7: circuit checks and proof handoff

#### 60ecd586 — Separate seeded noise, changed gates, and hardware provenance

**Original check.** Starting at `|00⟩`, apply `H` to `q0` then `X` to `q1` and measure in the computational basis. In order `[00,01,10,11]` (`q1q0`), the seeded eight-shot toy replay gives `[0,0,4,4]` without noise. The explicit noise rule flips the output `q1` on two states of a tiny deterministic generator; counts are `[2,0,2,4]` for seed 3 and `[2,0,3,3]` for seed 4. **Consolidated distinction:** this changes sampled counts, not the noiseless probability vector. Removing `X` changes that vector to `[1/2,1/2,0,0]` and yields noisy counts `[2,4,2,0]` under seed 3. The generator and its noise rule are fixtures, not calibrated or independent random sources. A record containing only counts is **unverified**: it lacks a backend ID and calibration ID. Even declared IDs do not establish provenance. No hardware ran.

#### c4fec89b — Compare exact probabilities before and after rewriting

**Original check.** Independently enumerate the two equally weighted branches: `H(q0)` produces `00` and `01`, and `X(q1)` maps them to `10` and `11`. Compare that vector with exact enumeration of amplitudes using integer numerators and a common squared denominator. With the same seed (3), eight noiseless shots agree for both circuits. Pin two qubits, initial `00`, computational-basis measurement, bit order and shot count; report the logical gate counts as different (2 versus 4), not equal cost. There is no timing, physical resource, or speedup comparison.

**Consolidated check.** Appending `H(q0); H(q0)` preserves the probability vector `[0,0,1/2,1/2]` exactly. Swapping the order to `q0q1` instead produces `[0,1/2,0,1/2]` in the same label sequence; reject it as an unconverted comparison.

#### 09bf1683 — Preserve the ledger of proved, corrected, and blocked claims

**Original proof package.** Proved lemma: for `x≥0`, `2x≥x` since `2x−x=x`. The generalization `2x+1≥x` for every real `x` is false; preserve the existing `x=−2` witness (`−3<−2`). The linked, weaker theorem is `2x+1≥x` when `x≥−1`, proved by subtracting `x` and using `x+1≥0`. Keep the unguarded obligation blocked: to recover a claim over the admitted inputs one must change and justify the input guarantee or replace the false bound. The replay checks these branches on the original trace domain. **Consolidated check:** replay the separate parameter obligation in 6ce29e8f.

#### 2ad63574 — Keep identity, approximation, and interpretation separate

**Original and consolidated checks.** The identity `y=1+p` is exact conditional on `py=p+p²` and `p≠0`. The approximation `y≈1` with absolute tolerance `1/16` is conditional on `0<|p|≤1/16`. Neither makes `y(0)=1` a consequence of the equation. The replay substitutes `y(0)=7` and `y(p)=1+p` elsewhere, giving a valid countermodel to that interpretation. Continuity would select `1` for an extension, but is not a given premise; the zero-regime value stays open.

<a id="identification-estimator-and-proof-obligations"></a>

## Formal evaluation: bounded identification and worked cases

From the checkout root, replay the new assertions and the matching existing checks together:

```sh
node --test test/research-formal-evaluation/scripts/check-identification-estimator-and-scope.test.mjs test/research-formal-evaluation/exchange-equilibrium-and-rotation-gradient.test.mjs test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/scripts/check-proof-continuation-and-receipt-triage.test.mjs test/research-formal-evaluation/proof-axiom-inventory-and-amortized-cost.test.mjs
```

All cases use fictional data and local arithmetic. The new fixture is proposed, not run for this handoff. A toy proof receipt is not a native tool result.

### Identification and estimator obligations

- **`3a68a09d` — Partial identification.** The estimand is the mean binary outcome in a fixed five-record roster. Observe `1, 0, 1, ?, ?`. With `m` the missing-record mean, the full mean is `(3/5)(2/3) + (2/5)m`. The proposed point substitutes `2/3` for `m`; that equality is not supported and fails for the compatible completion `(0,0)`. Enumerate both unknown outcomes without extra assumptions: the sharp set is `{2/5, 3/5, 4/5}`, with attained bounds `[2/5, 4/5]`. The fixed-roster calculation uses the observed success count and the missing count directly for the two endpoints. It gives neither a point estimate nor a sampling interval for a population.
- **`4ea95350` — Sufficiency and a separate limit obligation.** For independent Bernoulli outcomes with probabilities `p` and `p²`, `(1,0)` and `(0,1)` both have sum 1. Their likelihood ratio is `(1+p)/p`, equal to 3 at `p=1/2` and 4 at `p=1/3`. A sufficient statistic would make this ratio parameter-independent within the same statistic value, so the sum is not sufficient. Separately, for iid draws with mass `3/4^k` at `2^k`, `k ≥ 1`, the masses sum to 1 and the mean is 3 by geometric series. Each term of the second moment contributes 3, so the second moment diverges. The finite prefixes illustrate but do not prove divergence; the series argument does. The missing finite second moment blocks the usual finite-variance CLT step, so this argument supplies no root-n limit variance. It does not rule out limits under other normalizations.

### Worked models and claim scope

- **`33716d3a` — Existing two-good exchange.** Use the normalized market replay (`f8e15103` in the checkout command). Good 1 is the numeraire and normalized prices are `(1,1)`. At allocation `((1,1),(1,1))`, budget residuals and market-clearing residuals are all zero at tolerance `1e-9`. Changing the first allocation to `(1,0.5)` still satisfies both budgets, but good 2 has clearing residual `−0.5`, so reject it. An absent resource constraint is uncheckable rather than passing.
- **`878e29c0` — Existing coordination game.** The game replays `e736f17c` and `f05c1ab7` retain `AA` and `BB` as simultaneous pure Nash equilibria without a selection premise. In the information variant, player 2 observes player 1's move before acting, so check a contingent plan and optimality after each first move. Backward induction gives `A` after `A`, `B` after `B`, and player 1 chooses `B` for payoff 2 rather than 1. Thus `BB` is the pure subgame-perfect outcome of the changed game, not a selection result for the original one. Mixed strategies are outside these replays.
- **`192f596f` — Rotation delta.** Reuse the analytic setting of the existing one-qubit rotation example: apply `R_y(θ)` to `|0⟩`, then measure `Z`. At `θ=π/6` compare the amplitude-derived expectation and parameter-shift derivative with `√3/2` and `−1/2`; both absolute errors must be at most `1e-12`. Flipping only the derivative passes the value check but fails the derivative check. No device, provider simulator, or statistical claim is involved.
- **`a208e86e` — Scope revision.** Reuse `doubling-bound/v1#I` and its input rows. The negation of “for every `x` in `D`, `2x ≥ x`” is “there exists `x` in `D` with `2x < x`.” At `x=−2`, the comparison is `−4 < −2`. Removing just that witness is ad hoc and leaves `−1` as a counterexample. The guard `x ≥ 0` follows from `2x−x=x`, not from the identity of the witness. It supports a conditional claim on the guard, not validation of the original domain or a change to an actual input contract.

### Proof receipts: native criteria stay open

Reuse the existing toy receipt checks for exact statement comparison, stale digest rejection, transitive axiom checks, placeholders and unresolved work. Their declared builds and deterministic budget do not establish compilation, exported types, dependency inventories, or actual timeouts. The following remain open:

| Criteria (prefixes) | Missing observation |
| --- | --- |
| `a399a52b` | Completed arithmetic proof and actual forced proof-checker timeout, with tool version and statement locator. Timeout is unresolved, not false. |
| `b06c6caa` | Pinned project/build identity binding source statement, current export and allowed axioms; stale native export rejected. |
| `f7f621b4`, `3c6486d1` | Successful native build with a weaker export classified as a claim mismatch; separate native prohibited-axiom case fails the receipt. |
| `6fb2ec1a`, `7ce075c3`, `7e3a84aa` | Pinned clean native check of the exact toy theorem, exported type and axiom inventory, contrasted with placeholder and transitively admitted builds under the same policy. |

<a id="list-prefix-circuit-and-structure"></a>

## Three bounded formal checks

From the checkout root, run the shared fixture and the existing seeded-noise replay together:

```sh
node --test test/research-formal-evaluation/list-prefix-circuit-and-structure.test.mjs test/research-formal-evaluation/guarded-limit-and-quantum-rewrite-replay.test.mjs
```

These are local teaching examples, not checks of a deployed implementation or an external solver or device. The receipts below specify expected outcomes.

### List aggregation: prove the prefix invariant, then challenge it

The abstract input is a finite sequence of `worksheet` and `quiz` labels. The aggregator starts with an empty output and appends exactly one label per input item, including repeats. After consuming the first `k` items, for every `0 ≤ k ≤ n`, the output length equals `k`. At `k = 0` the output is empty. If the output length is `k` and `k < n`, processing item `k + 1` appends one item and removes none, making the length `k + 1`. Thus the final length equals `n`. This is induction over the specified append rule; it is not a machine-checked proof about JavaScript or a guarantee for sparse, mutable, or non-list inputs.

The replay enumerates all 15 dense lists of lengths 0 through 3 over the two labels and checks the initial and every subsequent prefix length. The mutant skips a label equal to the preceding input label. The reachable input `[worksheet, worksheet]` gives expected and baseline prefix lengths `[0,1,2]` but mutant lengths `[0,1,1]`. No shorter list in the domain fails: the empty list appends nothing and a singleton always appends its first item. The finite replay does not stand in for induction.

### Two-qubit circuit: compare exact probabilities before sampling

For the shared fixture's analytic rewrite and expected readouts, see the [two-qubit circuit check](#compare-reference-and-numeric-outcomes-without-widening-scope). This replay checks the integer numerators for exact equality and the probabilities to absolute tolerance `1e-12` per outcome. The comparison also requires the declared order `q0q1`; relabeling an unconverted swapped readout does not make it pass.

The existing seeded-noise replay uses its own enumerator and the **`q1q0`** convention. Its fixed integer-amplitude enumerator starts at `00`; applying `H(q0)` then `X(q1)` yields exact probabilities `[0,0,1/2,1/2]` in that convention. At seed 3 and eight shots, toy readout flips change counts from `[0,0,4,4]` to `[2,0,2,4]` without changing the ideal probabilities. Removing `X(q1)` changes the ideal probabilities to `[1/2,1/2,0,0]` and yields `[2,4,2,0]` with the same seed and noise rule. Seeded replay checks that distinction, not physical noise. Keep the fictional counts-only hardware record **unverified**: backend and calibration identifiers are missing, and declared identifiers alone would not attest a run. No native execution or hardware provenance is established.

### Structural audit: keep the properties the map actually preserves

Use the existing exhaustive pair audit for `f(x) = floor(x/2)` from `0 < 1 < 2` to `0 < 1`. On all nine pairs, the map preserves order and preserves `max` for the explicitly named target operation `max` (natural join). This does not identify a unique target operation from observations of the map alone.

| Property | Verdict | Evidence |
| --- | --- | --- |
| Order preservation and preservation of the designated `max` | Preserved | Exhaustive source-pair checks |
| Equality reflection | Failed | The distinct inputs `0` and `1` both map to `0` |
| Chain reversal | Failed | For the source operation `2 − x` and target operation `1 − y`, input `1` gives `f(2 − 1) = 0` but `1 − f(1) = 1` |
| Cyclic successor | Unknown | Not evaluated |

The reversal witness uses one argument, the minimum for a unary operation, and `1` is the first failing input in ascending order. Reject equivalence; retain an order-preserving, natural-join-preserving map, not an equivalence of the full structures.

<a id="proof-axiom-inventory-and-amortized-cost"></a>

## Formal evaluation fixture checks

From the project checkout root, run:

```sh
node --test test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/proof-axiom-inventory-and-amortized-cost.test.mjs
```

The existing [assumption and counterexample replay](#assumption-counterexample-trace) checks that a failed premise reopens dependent claims without changing independent ones. The bundle adds targeted finite computations and synthetic receipt checks. A fixture build label does not establish that a compiler ran; a digest checks record consistency, not provenance or authority.

### First fragment: F-06dd7fe9ce69f768

- **Proof statement (`f7f621b4…`).** Original: `increment-bound/v1#theorem` fixes `D = {-1, 0, 1}` and target `forall x in D: x + 1 > x`. The receipt with declared build pass and weakened export `x + 1 >= x` gets `mismatch`, even though both predicates hold on the fixture. Consolidated: clean, mismatch, a prohibited axiom through a helper, and an unresolved declared timeout are separate outcomes; only the clean fixture is accepted. **Open:** no pinned Lean build or extracted theorem type.
- **Resizing array (`2c67d182…`).** Original: with initial capacity 1 and doubling, count one write per append plus `n` copies when a full array of length `n` grows. Worst-case append is Θ(n); non-growing append is Θ(1). With potential `max(0, 2n − capacity)`, a non-growing insertion increases potential by at most 2, and a growing insertion at `n >= 1` changes it from `n` to `2`. Thus each amortized cost is at most 3 and at least one actual write per insert makes the amortized bound Θ(1). Retained capacity is between `n` and `2n` (exclusive upper bound for nonempty arrays); during a resize even the old and new arrays together occupy less than `3n` slots for post-insertion length `n`. Space is Θ(n) in both cases. The seeded nine-insert trace counts 24 writes, with a worst observed append of 9 writes and 24 peak allocated slots. Consolidated: these separate bounds accompany the reduction rejection below, rather than being inferred from timings.
- **Toy reduction (`7455ad28…`).** Original: `HAS-ONE → NONEMPTY` maps a binary word to the list of its ones. The list is nonempty exactly when the input contains a one; one inspection and at most one output write per bit bound the work by `2n`, with at most `n` output elements. Exhaustive checks cover 63 words of lengths 0–5. Missing direction, reversed direction and missing polynomial-cost derivation each fail despite the same favorable declared timing. Consolidated: use the separately derived worst-case, amortized and space bounds above; no benchmark was run.
- **Sample mean (`0af05f36…`).** Original: a finite mean `μ` permits centering; independence and a finite second moment allow variances to be summed, and identical distribution gives a common `σ²`, hence `Var(X̄ₙ) = σ²/n`. The iid finite-variance CLT gives the centered, scaled mean's limiting normal law with variance `σ²` (degenerate at zero if `σ² = 0`). Consolidated: exact enumeration of equiprobable ±1 sequences for lengths 1–5 yields zero mean and `E[(ΣXᵢ)²] = n`; this is fixture evidence, not a proof of the general limit. Without the finite second moment, the variance and CLT steps stay open.

### Second fragment: F-6c3bdcf1bd57e8c7

All four receipts use the same exact-statement and transitive-axiom gate from the first fragment. Its synthetic clean result does not pass a weakened statement, a forbidden transitive axiom or an unresolved timeout.

- **Admitted subgoal (`7e3a84aa…`).** Original: under the same empty axiom allowlist, the clean fixture passes and a second declared build with an admitted subgoal reached transitively fails. Consolidated: replay the shared gate and its negative cases. **Open:** neither Lean variant was compiled.
- **Arithmetic and timeout (`a399a52b…`).** Original: at the recorded statement locator the check completes after all three inputs, and a two-step budget stops before the last case with `unresolved`, not a pass or a counterexample; receipts record the running Node version. Consolidated: the shared gate distinguishes a declared timeout from clean, mismatch and prohibited results. **Open:** the operation budget is not an observed proof-checker timeout or a completed Lean proof.
- **Pin and stale export (`b06c6caa…`).** Original: the local fixture binds a source statement, statement locator, allowed-axiom policy and finite domain to the toy export; the declared build identity carries the current project and export digests. An earlier project with an identical statement but different domain is rejected as `stale-export`; an altered statement and an altered export digest also fail. Consolidated: the shared gate independently classifies weakened, prohibited and unresolved receipts. **Open:** no actual pinned Lean project build, build identity or extracted export.
- **Synthetic imported axiom (`e357b1b3…`).** Original: compare the toy export to the exact target and traverse the dependency graph from the theorem; shared dependencies are counted once and unreachable leaves excluded. Reject a weakened export, an incomplete inventory and an imported forbidden axiom. Consolidated: the same gate separates the clean synthetic receipt from weaker, prohibited and unresolved cases. This covers the synthetic criterion only; it is not a Lean axiom audit.

<a id="proof-continuation-and-receipt-triage"></a>

## Local formal evaluation records

These worked examples use synthetic input. From the repository checkout root, run:

```sh
node --test test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/scripts/check-proof-continuation-and-receipt-triage.test.mjs
```

### Proof continuation

Keep prior attempts intact; put the resumption decision in a separate audit. On the pinned domain `D = {-2, -1, 0, 1, 2}`, attempt 1 abandoned the bound `2x ≥ x` and retains its superseded sign premise. The existing [counterexample replay](#assumption-counterexample-trace) finds sign-premise failures at `-2` and `-1`. Attempt 2 retains both `x² ≥ 0`, locally checked for every member of `D`, and an unaudited adjusted-bound note. Only the square lemma is reusable here. Neither the superseded premise nor the unaudited note can close an obligation.

| Obligation | Evidence | Result |
| --- | --- | --- |
| Square step | Checked at all five inputs | Checked on `D`; no larger-domain claim |
| Repair sign premise | Superseded premise; counterexamples still admitted | Open; no open prerequisites |
| Repair adjusted bound | Unaudited note; depends on the sign-premise repair | Open; blocked by that repair |

The sign-premise repair is the unique smallest open subgoal in dependency order. Manual handoff: on paper, justify a replacement premise or derive a replacement bound that does not require the invalid premise, then revisit the dependent step. Do not restrict the domain silently. No external action is requested or taken.

### Checked derivations

**Constant acceleration.** With constant `a` and `v(0) = v₀`, start from `dv/dt = a` and integrate from `0` to `t` to get `v(t) − v₀ = at`. The draft `v₀ + a` adds terms of dimensions `L/T` and `L/T²`; multiplying by elapsed time restores `L/T`. For fixed finite `t`, `at → 0` as `a → 0`, so `v(t) → v₀`. The replay also checks the zero-acceleration point at `v₀ = 3`, `t = 4`.

**Least squares.** The draft uses `w` for both the fitted parameter and the residual and gives the gradient the opposite sign. Keep `w` for the parameter, `x` and `y` for fixed input and response, `r = xw − y` for the residual and `J = r²/2` for the loss. With `dr/dw = x` and `dJ/dr = r`, the chain rule gives `dJ/dw = xr`, not `−xr`. With a central perturbation of `10⁻⁴`, the replay checks the corrected gradients `−2`, `18`, and `4` to absolute tolerance `10⁻⁸`; the wrong sign fails all three checks. These are numerical consistency checks, not a proof.

**First-order approximation.** Preserve the governing quantity `Q(ε) = (1 + ε)²`. The exact expansion `1 + 2ε + ε²` holds for all real `ε`. Conditional on `|ε| ≤ 1/10`, the omitted term satisfies `0 ≤ ε² ≤ 1/100`. The approximate formula `1 + 2ε` has absolute error at most `1/100` in that range. Interpretively, near `Q(0) = 1`, the leading change is twice `ε`, not the exact change. The fixed-point replay checks both endpoints and treats `±0.11` as outside the stated range.

### Toy receipt triage

The inert build records exercise a tiny JavaScript checker for conjunction and equality of literal sums. The intended statement is `(2 + 3 = 5) ∧ (1 + 2 = 3)`. The checker compares the exact statement tree, computes each equality, and traverses referenced helpers to find toy placeholders. A declared success supplies no authority.

| Record | Local assessment |
| --- | --- |
| Complete conjunction | Both equalities check and the exact intended statement matches in the local model |
| Weaker export | The first equality checks, but the export omits the second conjunct |
| Transitive admission | Exact statement and declared success, but `helper → inner` reaches `toy.admitted` |
| Timeout | Unresolved; no statement or inventory available |
| Direct placeholder | Exact statement, but the placeholder does not establish it |
| Wrong arithmetic | A reflexivity node cannot make `2 + 3 = 6` check |

No row is a formal receipt. No Lean project was built; no actual exported type, Lean kernel acceptance, or Lean axiom inventory was observed. Leave those criteria open. To close them requires a pinned Lean project and observed checks of the intended statement and transitive dependencies on separate clean, weakened, admitted, placeholder and timeout cases. Do not infer either acceptance or rejection of a proof from a timeout.

<a id="synthetic-fixture-index"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Local formal evaluation records](#proof-continuation-and-receipt-triage)
- [Replay bounded formal evaluations](#falsification-circuit-and-premise-propagation)
- [Symbolic and formal checks](#constrained-equation-and-derivative-narrowing)
- [Formal derivations and circuit checks](#guarded-limit-and-quantum-rewrite-replay)
- [Formal evaluation fixture checks](#proof-axiom-inventory-and-amortized-cost)
- [Formal evaluation worked cases](#exchange-equilibrium-and-rotation-gradient)
- [Bounded formal evaluation checks](#bounded-formal-evaluation-checks)
- [Formal evaluation: bounded identification and worked cases](#identification-estimator-and-proof-obligations)
- [Three bounded formal checks](#list-prefix-circuit-and-structure)

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

This index has moved to [Additional synthetic fixtures](#additional-synthetic-fixtures).
