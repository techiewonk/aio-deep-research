# Bounded formal evaluation checks

From the checkout root, run the shared acceptance fixture and the existing replays it builds on:

```sh
node --test test/research-formal-evaluation/scripts/check-bounded-formal-evaluation.test.mjs test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/falsification-circuit-and-premise-propagation.test.mjs test/research-formal-evaluation/constrained-equation-and-derivative-narrowing.test.mjs
```

These are fictional records and bounded offline checks. The verdicts below describe their expected fixture outputs, not observations of a real system, instrument, scientific study, proof checker, or hardware backend.

## Review premises and conditional conflicts

Record each premise's provenance (explicit or inferred), consequence of failure, evidential support, and decisive validation check in separate fields. Put untested necessary premises ahead of untested minor premises and retain documented premises in the register rather than queuing them again. An inferred assumption that an error bound transfers to another batch needs a held-out target-batch check; the documented inclusive rounding boundary retains its toy spec locator. Unsupported is not contradicted.

For precision ≥95 and latency ≤10 in the toy schedule table, neither fixed schedule attains both targets. Link the conditional conflict to the fixed-sampling premise. The proposed check measures both quantities under fixed and variable schedules against the same targets. Keep the conflict open while the premise is untested, even with a candidate that appears to meet both. The positive synthetic control both contradicts the premise and provides a satisfying row. This does not establish that no other fixed schedule exists outside the fixture.

Reuse `test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs` for propagation. Treat `x` as a corrected reading minus its reference, `A` as the premise of a nonnegative deviation, `I` as the derived metric bound, and `F` as the dependent claim. The admitted `−2` reopens both `A → I` and `I → F`. Recover the first edge with an established input guarantee or replacement metric bound, and the second by showing scope coverage and rechecking the final inequality. The independent square record stays unchanged. Guarded recomputation does not restore the original unguarded claim.

## Explain a supplied derivation; keep estimator obligations visible

Transcribe the two supplied lines without filling in the omission in the transcription:

```text
y = A(x + z)
y = Ax + Az
```

Here `A` is a real `2×3` matrix, `x` and `z` are real `3×1` columns, and `y` is `2×1`. For output row `i`, the first line sums `Aᵢⱼ(xⱼ + zⱼ)` over the three columns. Distribute the coefficient inside each term and split the finite sum; the resulting sums are the `i`th entries of `Ax` and `Az`. Each row uses the same weights for both input contributions. A fixture computes `[12, 11]` on both sides for one input set. That example is a **check only**; the coordinate argument accounts for the omitted step.

For the toy estimator `Tₙ = mean(X₁,…,Xₙ) + 1/n`, suppose each `Xᵢ` has common finite mean `θ` but dependence is unspecified. Decompose `Tₙ − θ` into `mean(X) − θ` and the deterministic `1/n` term, which tends to zero. Return a `convergence-in-probability` obligation for the first term; common finite means do not justify a weak law for this dependence structure. A common shock taking either `−1` or `1` at all positions illustrates the gap. Also keep a `second-moment` obligation for any claimed limit variance: the second moment and conditions for a limiting variance were not supplied. A finite numeric check discharges neither obligation.

## Scope a falsifier and classify its outcome

Declare the prediction, test boundary, decision limit, acceptable measurement error, and calibration before choosing a test. The toy limit is `5` and the error allowance is `0.5`; the cheaper candidate has error bound `2`, so the other candidate is the least costly capable test in the list. If its required calibration is missing the test is `untestable`; do not fall back to the cheap test as if it were decisive. Reuse the base calibration and adequacy replay in `test/research-formal-evaluation/falsification-circuit-and-premise-propagation.test.mjs`.

For the error-bounded extension, a calibrated, adequate test at the boundary refutes the scoped claim only when `reading − error > 5`. If `reading + error ≤ 5`, it is `not-refuted`, not proved. A straddling interval or inadequate sample is `inconclusive`; a test that never reached the required boundary receives `boundary-not-reached` even if its nominal reading looks contrary. No verdict transfers outside the declared scope.

## Check the model and preserve formal batch outcomes

For the toy review queue, crosswalk each message by ID, origin, and destination: `submit: draft → pending`, `review: pending → reviewed`, `ack: reviewed → done`. The declared internal `wait` is not a diagram message. Reject the variant omitting `ack`; reject undeclared externally visible transitions. In the complete finite model, every reachable entry to `done` comes from `reviewed` via `ack`. With no fairness assumption, `submit, review, wait, wait, …` is a counterexample to eventual completion. An omitted message and a permitted infinite wait are different defects. Unspecified behaviors and implementation equivalence stay unproved.

Emit a row per Boolean query with the input locator, assignment count, verdict, and witness if any. The intentionally unordered locators `#7`, `#2`, `#9`, `#1` yield `SAT`, `UNSAT`, `timeout`, `malformed` in that order. `UNSAT` requires complete enumeration. The local synthetic `timeout` is a deterministic assignment budget, not elapsed time or an observed solver timeout. The same query produces a witness when the budget is sufficient.

## Compare reference and numeric outcomes without widening scope

- **Two-level state.** Apply two real `π/4` rotations to the first basis state; the population of the second basis state matches the closed-form `sin²(π/2) = 1`. In the dissipative toy recurrence, halve the second-state population and transfer the remainder to the first state each step. At step three the population is `1/8`, and trace and positivity pass. Against the separate steady-state reference of `0`, this short run is nonconverged; 48 steps meet the fixture tolerance. Check the smaller eigenvalue as well as trace, so a trace-one matrix with excessive coherence is rejected. A completed run is not automatically physical or converged.
- **Diffusion stencil.** For the declared one-dimensional explicit diffusion stencil use `r = diffusivity × dt / dx² ≤ 1/2`. Check `r=1/4`, `1/2`, and `3/4` as within, on, and above the bound. Missing grid spacing is `incomplete`, not instability. Do not apply the bound to another scheme or infer accuracy from passing it.
- **Exact linear and rational calculations.** Solve the integer-coefficient two-equation toy system as ratios; check substitution by clearing the nonzero determinant and verifying two zero residual numerators. A zero determinant does not support a unique solution. Keep binary64 residuals for the rounded decimal candidate in a separate diagnostic. Reuse the constrained-equation and seeded rational-export cases in `test/research-formal-evaluation/constrained-equation-and-derivative-narrowing.test.mjs` for rejecting extraneous roots and preserving the exclusion: \((x^2-k^2)/(x-k)=x+k\) only for \(x\ne k\) (here \(k=4\)). Do not assign the simplified value at the excluded point.
- **Two-qubit circuit.** Start in `00` and measure in the computational basis. For `X1, H0, CX01, CX01`, `X1` takes `00` to `01` and `H0` splits that state into `01` and `11` with equal weights. The adjacent self-inverse `CX01` pair cancels, so the original and rewritten circuits both have exact probabilities `[0, 1/2, 0, 1/2]` in `00, 01, 10, 11` order with `q0` most significant (`q0q1`). The local analytic enumerator (`halfProbabilities`) reports these as integer numerators over 2. Swapping register significance without converting the readout yields `[0, 0, 1/2, 1/2]` and fails, even if mislabeled as `q0q1`. Report logical depth `3 → 1` with disjoint gates allowed in the same layer. This local calculation does not use a provider simulator or establish backend-aware transpilation or device execution.
