# research-code-verification references

Worked examples and method guides for the research-code-verification skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="convergence-and-notebook-preflight-replay"></a>

## Replay convergence and review evidence coverage

From the checkout root, run the fixed Node replay (no inputs, extra packages, or external commands):

```sh
node skills/research-code-verification/scripts/check-convergence-and-notebook-preflight-replay.mjs
node --test test/research-code-verification/scripts/check-convergence-and-notebook-preflight-replay.test.mjs test/research-code-verification/assets/fixed-grid-convergence-control.test.mjs
```

### Compare resolutions without changing the question

Use the [original convergence checks](#original-checks) for the shared independent-reference and bounded-failure method. The cases here have different inputs and tolerances; their outputs are not interchangeable.

- **Toy energy benchmark.** Integrate `x² eV` over the dimensionless interval `[0,1]` by midpoint quadrature. At 16 and 32 samples, the unbiased estimates are `0.3330078125` and `0.333251953125` eV, against the analytic value `1/3` eV. Report the pair delta (`0.000244140625`, limit `0.0005`) separately from the fine-reference error (`0.0000813802083`, limit `0.001`). Neither establishes agreement with an experiment. Adding `1/8` eV of bias leaves the pair delta unchanged but raises the fine error to `0.124918619792`: not validated. The wrong-dimension control has the same raw numbers as the unbiased pair but in seconds, so the reference error is absent, not zero. Only these named units and tolerances are tested.
- **Periodic diffusion.** Use the centered second difference and forward Euler on `[0,1)` with `ν=1/16`, sampling the same initial datum `1 + cos(2πx) + 0.001 cos(16πx)` at each grid. Compute a reference at each node and the common end time `1/4` by multiplying each cosine of wavenumber `k` by `exp(-ν k² t)`. At fixed `dt=1/512`, the 16- and 32-cell max errors are about `0.003483` and `0.000269`. A separate 16-cell run at `dt=1/16` finishes with finite values, but `ν dt N²=1 > 1/2`; reject it for instability, not for noncompletion. The two-grid comparison does not estimate a convergence order.
- **Seeded periodic transport.** Transport a nonnegative sinusoidal scalar density at speed one. The fixed seed `23` determines the phase at both resolutions; compare to translation of that same initial field at time `1/2`. The upwind step uses Courant number `1/2` at both resolutions, so this is joint space-time refinement, not a spatial-order claim. The 16- and 32-cell errors are about `0.06668` and `0.03576`; absolute mean changes (mass per unit period) are within `1e-12`. At each grid a compatible in-memory restart reproduces the uninterrupted computed array. Halving the requested restart timestep yields a `dt` mismatch and no restart output. This does not exercise native checkpoint formats.

### Keep distinct checks distinct

- **Decay replay and conservation control.** Replay `y' = −ky` with `y(0)=3`, `k=0.5 s⁻¹` and `t=2 s` using 1024 Euler steps. Compare to `3 exp(−1)` under the absolute tolerance `0.001`; the measured error is about `0.0005391053`. Changing the rate unit to seconds while keeping its numeric value yields no comparison. Do not use a decay law as a conserved-mass test: the separate [fixed-grid conservation control](#fixed-grid-convergence-control) compares a completed coarse mean change of `0.002` to a `1e-12` conservation tolerance, and reports the finer profile's `0.000370726758141` max reference error with no implied error-tolerance pass.
- **Notebook preflight.** Bind a cached or executed cell to the SHA-256 of its source text. Distinguish the changed cell with an old frozen output, the cell with no execution or freeze record, and the cell with a current execution record but no expected output. A numeric zero is present output. This example uses literal preflight records; it neither reads a native notebook or freeze store nor performs a local render. Those observations remain open.
- **Coverage.** See [Compare declarations with observed actions](#compare-declarations-with-observed-actions) for scope, permission, and applicability. This replay also includes the state-pass/Enter-failure contrast; unrun, unsupported, and old-build rows remain uncleared.

The replay establishes only the behavior of these fixtures. It does not validate outside solvers, native rendering, human/operator results, or cross-runtime permissions. It does not exercise biological engineering, exploit reproduction, or weapon behavior.

<a id="convergence-and-sensitivity-cases"></a>

## Convergence and sensitivity checks

A small step, a conserved total, and a small residual are different checks. None is a substitute for error against a known answer or for testing sensitivity to input perturbations. These cases use fixed first-party synthetic inputs; they do not validate any external solver or package.

From the repository root, run the [synthetic checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-code-verification/scripts/check-convergence-and-sensitivity-cases.mjs):

```sh
node skills/research-code-verification/scripts/check-convergence-and-sensitivity-cases.mjs
```

The checker emits one JSON receipt, including expected negative controls. Process success means the receipt was emitted, not that every numerical result passed. Read the case-level statuses and retain the traces. To verify a different handoff, freeze its own inputs and tolerances first; do not reuse these thresholds without justification.

### Original checks

| Case | Frozen setup and independent reference | Expected observation |
|---|---|---|
| Exponential relaxation | Begin with excited/ground populations `(0.75, 0.25)`. Transfer mass at rate `2 e` up to `t=1`. Compare every sample with `e(t)=0.75 exp(-2t)` and `g(t)=1-e(t)`; separately verify `e+g=1` to `1e-14`. | Local defect targets `0.1` and `1e-4` choose 4 and 128 Euler steps. Both normalize, but max curve error is about `0.08841` vs `0.002170`. The loose run fails the separate `0.01` curve bound. |
| Nonlinear convergence versus stagnation | For `x²−2`, start at `1.25` and check against `√2`. For `(x−1)³+1/4`, start at `1+2^-22`. Both use the same fixed gradient step on `f²/2`. | Residual `≤1e-12` is convergence; otherwise a step `≤1e-13` is stagnation. The flat case has residual `0.25` and a nonzero step of about `5.33e-15`. A derivative magnitude below `1e-8` triggers a warning. |
| Stiff integration | Start `y(0)=2`; solve `y'=-64(y-exp(-t))-exp(-t)` on `[0,1]`. Substitution gives `y(t)=exp(-t)+exp(-64t)`. Compare a full Euler step against two half steps to decide whether to advance. | At local tolerances `0.002` and `0.00002`, the runs retain 50 accepted/8 rejected and 433 accepted/11 rejected trials. Terminal errors drop from about `5.15e-5` to `1.01e-5`; max errors over accepted endpoints drop from `8.05e-3` to `8.21e-4`. Rejected trials neither advance time nor replace the state. |
| Discretization and instability | Apply composite midpoint to the integral of `x²` on `[0,1]`, whose exact value is `1/3`. Use the near-singular control below as a separate negative result. | Refining from 4 to 16 panels reduces absolute error by a factor of 16 (about `0.005208` to `0.0003255`). Keep the unstable linear solve separate; it is not an input to any average or convergence trend. |
| Coarse/tight comparison and bounded failure | Bisect `x²−2` in `[1,2]` and `[-2,-1]` at `2^-5` and `2^-13`. Also compare the midpoint integral at tolerances `0.01` and `0.0005` and the relaxation ODE at the targets above. | Both roots move closer to `±√2`; errors for the integral and ODE also decrease. The positive-root run capped at three trials returns `iteration-budget` with its last bracket, residual, and width, not a converged root. |

### Separate residual/sensitivity control

Use `A=[[1,1],[1,1+δ]]`, `b=[2,2+δ]` and perturb only `b[1]` by `2^-35`. The exact baseline is `[1,1]`; the perturbed solution moves by `2^-35/δ` in infinity norm. Check each solution with its own right-hand side and also check the perturbed solution against the original right-hand side. In both cases the first two residuals are zero and the last is `2^-35`, below `1e-9`. The same small residual therefore does not distinguish the cases:

- At `δ=1`, the condition number in infinity norm is 9 and the solution shift is `2^-35`, below `0.001`.
- At `δ=2^-30`, the condition number is about `4.29e9` and the solution shift is `0.03125`, above `0.001`. Retain both vectors and mark the case `unstable-do-not-aggregate`.

This perturbation probes one specified direction, not all perturbations. The worked checks establish numerical behavior only for these inputs, definitions and bounds.

<a id="driven-journey-coverage-and-run-log-evidence"></a>

## Keep verification tied to what ran

A state test, a driven action, an inspected log, and a verified export answer different questions. Use the replay below to see how to keep those observations separate in a research handoff. It accepts fixed fictional cases only; it is not a general runner or a receipt validator for external data.

From the checkout root with Node.js 22 or newer:

```sh
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs broken-enter
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs screenshot-and-skip
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs coverage-matrix
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs recovery-builds
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs keyboard-and-dialog
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs missing-receipt
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs reading-map
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs run-log
node skills/research-code-verification/scripts/check-driven-journey-coverage-and-run-log-evidence.mjs stale-run-log
```

Exit zero means the requested case produced a report, not that coverage or readiness passed. Retain the checker digest with the report. A `buildSha256` identifies the exact synthetic candidate configuration, not a native binary. Journey reports also pin the candidate, declarations, and receipts together with `inputSha256`.

### Compare declarations with observed actions

Reconcile each declared journey by ID. Match each receipt to the exact candidate digest, environment, and check; credit an executed action only when both its expected and observed state are present. Recorded scope is not permission. Keep failures, permission blocks, unrun or unsupported steps, wrong builds, and wrong runtimes distinct. Record why a check was skipped or unsupported. Do not infer zero from a missing observation.

| Case | What to check |
|---|---|
| `broken-enter` | The direct helper adds one note. After reset, the driven Enter event leaves the count at zero instead of one. Keep the state pass and journey failure separate. |
| `screenshot-and-skip` | An image locator without an observed assertion and a `not-run` record without a reason both remain `unverified`, for different reasons. No screenshot was captured or inspected. |
| `coverage-matrix` | Reset passes at the observed zero; Enter fails; the native case is unsupported; the absent journey is not run. The older-build and wrong-runtime receipts are rejected separately and do not cover the current declarations. |
| `recovery-builds` | Enter on an empty note imports none; Enter after correction imports one on the first build. The second did not run recovery; the first pass does not carry forward. |
| `keyboard-and-dialog` | Synthetic `Tab → Enter` imports one note. The candidate digest is on both rows; `Open host file chooser` is separately unsupported and had no observed action. |
| `missing-receipt` | `import` passes; `confirm` has no current receipt and is not run. `complete` stays false. |

The [coverage and preflight replay](#keep-distinct-checks-distinct) includes a separate scope example: recovery passes in A and is permission-blocked in B; A's receipt cannot clear B. Its applicability summary distinguishes zero selected (`zero-applicable`), one pass plus one failure and one block (`not-cleared`), and the positive control (`clean-pass`). These are synthetic receipts, not evidence of real permissions.

The keyboard cases dispatch Node events, not native input. A native TUI journey, human/operator acceptance, host file chooser, approval gate, or recovery on another runtime still needs evidence from that exact candidate and environment. A fixture-level `complete: true` applies only to its listed synthetic declarations.

### Rebuild a reading path against current source

`reading-map` walks the fixed fixtures' simple static imports and wrapper calls. The old path is `run.mjs:2 → metric.mjs:1`. The current path is `run.mjs:2 → summary.mjs:2 → measure.mjs:1`. The terminal source bytes are identical after the move, but the source-set digest changes, so the old revision is stale. Keep `run.mjs:3 import(name)` unresolved; the checker does not execute the modules or infer a dynamic target. The grammar is intentionally limited to this fixture, not a general JavaScript call graph.

### Distinguish log review from export and runtime readiness

`run-log` matches the fictional log's bytes, identifies warning `GRAPH_PENDING` at line 2 and continuation `export-graph` at line 4, and reports `graph.sha256: null`. The graph was not verified. `stale-run-log` supplies altered log bytes and a present but empty graph. Neither matches its expected digest, and the untrusted warning and continuation are not reported. An absent graph and an empty graph are not the same case.

`Stata` is an executable label in the fixture. Native execution is `not-run`, and there is no exit status. A matching log only establishes identity for this fictional input, not Stata setup, graph generation, or readiness. Those checks remain open until the intended runtime runs and the required artifact is inspected at the same revision.

For the separate [handoff log replay](#identify-the-log-before-locating-or-previewing-evidence), select the run ID and verify the original log before searching or resuming. The fixed UTF-8/LF example includes a decoy warning in desk A; desk B's warning is on line 2 at byte 18. Return at most one adjacent line on either side and a next-line cursor at byte 41, bound to the same run and digest. Resuming finds the continuation on line 4. Changed bytes, a wrong pin, or a cursor that is not at a valid line start do not produce a match. Offsets refer to the original bytes, not a preview.

Keep the original log separate from a sharing preview. In the fixture, the preview masks the known dummy marker as `[REDACTED]` and shows control characters as code-point tokens while preserving ordinary line breaks. It does not read or write the clipboard. Review the preview for other sensitive content before sharing: this rule recognizes only the dummy marker and is neither a general secret detector nor a terminal sanitizer.

<a id="failure-diagnosis-and-numerical-controls"></a>

## Research code verification controls

Use these offline controls to keep observation, interpretation, and proposed changes separate. The records are first-party fiction; the checks provide no evidence about an external package, experiment, dependency installation, permission, or scientific claim.

### Failure diagnosis handoff

Use the [diagnosis, setup, and retry procedure](#hand-off-diagnosis-without-applying-the-repair). In this replay, pin the failing input, stage, traceback, and hypothesis. A valid input parses under the same dependency that reports a syntax error for the failing input; the explicit unavailable-parser branch gives a separate control. Parser absence is ruled out for this fixture only. Input validation remains a proposal. After setup-only repair, a wrong amount and a correct label produce different outcomes.

### Implementation conformance ledger

See [implementation conformance](#record-what-the-evidence-supports) for the ledger and its status rules. The replay below checks these distinctions without editing the implementation.

### Numerical controls

Use the [original convergence checks](#original-checks) to separate the refinement trend, the comparison with an independent reference, and bounded failure. The controls below add a third mesh, event timing, and unit compatibility.

- **Heat mesh:** Extend the [16- and 32-cell diffusion replay](#compare-resolutions-without-changing-the-question) with an 8-cell result evaluated by the same stencil's discrete Fourier modes. Compare at the original timestep and terminal time, against the continuous reference at each mesh's own nodes. Exclude the completed unstable timestep run from the refinement trend.
- **Conservation:** Reuse the [completed-coarse-run conservation control](#consolidated-check-completed-coarse-run-fails-conservation). This replay separately applies a `0.001` fine-grid error bound to the reported reference error; it does not clear the coarse conservation failure.
- **Cutoff:** On a dimensionless synthetic discharge curve, compare two meshes with interpolation, then compare interpolation with first-below-cutoff sampling on the fine mesh. Report whether the event time meets the fixed cutoff separately from the fixed-reference residual of a second channel. Completion alone does not establish correct termination.
- **Materials:** Convert compatible length units before comparison. Report solver outcome, mesh stability, and reference agreement separately. A failed solve may coexist with a missing reference. Do not calculate a reference residual for mismatched dimensions, and do not validate a stable result merely because the mesh values agree.

From the checkout root, run the shared acceptance fixture and its reused conservation check:

```text
node --test test/research-code-verification/failure-diagnosis-and-numerical-controls.test.mjs test/research-code-verification/assets/fixed-grid-convergence-control.test.mjs
```

<a id="fixed-grid-convergence-control"></a>

## Fixed-grid timestep and conservation controls

A completed run can fail conservation, and a stable timestep can still produce too much error. Check each condition separately on the exact output. These first-party fixtures contain only terminal velocities from a synthetic periodic shear flow; they do not exercise or validate an external solver.

### Independent reference

Take a parallel velocity field `(u(y,t), 0)` with `y` periodic on `[0,1)`, constant kinematic viscosity `ν`, and no forcing. The velocity depends only on `y`, so its advective derivative is zero and `u_t = ν u_yy`. For initial velocity `m + A sin(2πy)`, substitution gives

`u_ref(y,t) = m + A exp(-4π²νt) sin(2πy)`.

For a run with `N` cells, compare all `N` reported velocities to this same continuous solution at `y = j/N`, `j = 0,…,N−1`, and the shared terminal time `T`. Use maximum absolute nodal error; do not use the fine grid as the reference for the coarse grid. For conservation, periodicity gives `d/dt ∫u dy = 0`; the initial samples have mean `m` on both grids. Use `abs(sum(u)/N − m)` for the absolute change in mean streamwise momentum per unit density and period. Do not substitute this change for the reference error.

The profiles were produced by a first-party forward Euler replay of the periodic centered diffusion stencil `u[j] ← u[j] + ν Δt N² (u[j−1] − 2u[j] + u[j+1])` using the old array for every update. The final samples are rounded to 15 decimal places. The reference calculation uses the formula above, not the stencil or any reported sample.

### Original check: spatial comparison, then change only the timestep

First compare the coarse and fine profiles at the same timestep, verifying the grid, step counts, completion, and terminal time. Then increase the timestep on the **same fine grid** with the same initial condition, viscosity, and terminal time. The absolute error bound is `0.005` for all three profiles. The altered timestep still has `ν Δt N² = 0.5`; the expected rejection is for exceeding the reference-error tolerance, not for failing to finish.

```original-fixture
{"endTime":1,"viscosity":0.015625,"mean":1,"amplitude":1,"referenceTolerance":0.005,"coarse":{"cells":12,"timeStep":0.03125,"steps":32,"observedEndTime":1,"completed":true,"u":[1,1.272045905842767,1.471197330910771,1.544091811685534,1.471197330910771,1.272045905842767,1,0.727954094157234,0.528802669089229,0.455908188314467,0.528802669089229,0.727954094157233]},"fine":{"cells":16,"timeStep":0.03125,"steps":32,"observedEndTime":1,"completed":true,"u":[1,1.206928941803071,1.382354828032152,1.499570657748487,1.540731383441903,1.499570657748487,1.382354828032152,1.206928941803071,1,0.793071058196929,0.617645171967847,0.500429342251514,0.459268616558097,0.500429342251513,0.617645171967847,0.793071058196929]},"changedTimestep":{"cells":16,"timeStep":0.125,"steps":8,"observedEndTime":1,"completed":true,"u":[1,1.203124555499389,1.375325238752677,1.490386056737631,1.530790042944956,1.490386056737631,1.375325238752677,1.203124555499389,1,0.796875444500611,0.624674761247323,0.509613943262369,0.469209957055045,0.509613943262369,0.624674761247323,0.796875444500611]}}
```

| Run | Max reference error | Decision |
|---|---:|---|
| Coarse, 12 cells | `0.00445032586924` | Within tolerance |
| Fine, 16 cells | `0.00108989762561` | Within tolerance; smaller error |
| Fine, larger timestep | `0.00885144287134` | Reject: exceeds tolerance |

### Consolidated check: completed coarse run fails conservation

This separate pair has different initial and terminal conditions. The coarse terminal profile includes a deliberately seeded `+0.002` offset at every cell, without changing the completed status or end time. Apply the predeclared `1e-12` conservation tolerance to absolute mean change. Report the finer-run reference error separately; it cannot clear the coarse conservation failure.

```consolidated-fixture
{"endTime":0.5,"viscosity":0.015625,"mean":0.8,"amplitude":0.5,"conservationTolerance":1e-12,"coarse":{"cells":8,"timeStep":0.03125,"steps":16,"observedEndTime":0.5,"completed":true,"u":[0.802,1.065071876838772,1.174039816104335,1.065071876838772,0.802,0.538928123161228,0.429960183895665,0.538928123161228]},"fine":{"cells":16,"timeStep":0.03125,"steps":16,"observedEndTime":0.5,"completed":true,"u":[0.8,0.940702059068866,1.059983505111839,1.139684819257877,1.167672198922458,1.139684819257877,1.059983505111839,0.940702059068866,0.8,0.659297940931134,0.540016494888161,0.460315180742123,0.432327801077542,0.460315180742122,0.540016494888161,0.659297940931134]}}
```

- Completed coarse run: absolute mean change `0.002`; flag a conservation violation.
- Completed finer run: mean change within `1e-12`; max reference error `0.000370726758141`. That error is a separate measured value, not a pass against an unstated tolerance.

These checks cover only this periodic shear model, these grids and timesteps, and the stated norms and bounds. Two grid sizes do not establish an order of spatial convergence or general solver accuracy.

<a id="numerical-reference-and-identification"></a>

## Check numerical error and identification separately

Run `node scripts/check-numerical-reference-and-identification.mjs` from the skill directory. This first-party checker takes no inputs and emits one JSON receipt for fixed toy cases. Before interpreting a result, freeze the inputs and set tolerances against a reference derived separately from the method being checked.

### Independent estimator references

For each four-point line fit, compare the slope, the fitted value at `x[0]` minus `y[0]`, and the residual sum of squares. Use an absolute tolerance of `1e-8` on each quantity for these fixtures only. The shifted fitted value avoids adding a tiny difference back onto a large offset.

| Case | Pinned data | Exact reference (slope, fitted shift, SSE) |
| --- | --- | --- |
| Tied | `x = [1,1,3,3]`, `y = [3,5,7,9]` | `(2, 1, 4)` |
| Nearly singular | `x = [1,1+d,1+2d,1+3d]`, `d = 2^-24`; `y = [5,5,7,11]` | `(33554432, -1, 4)` |
| Large offset | `x = 2^45 + [0,1,2,3]`, `y = 2^44 + [3,7,5,13]` (add offsets elementwise) | `(14/5, -1/5, 84/5)` |

The nearly singular design has full rank but its raw columns (ones and `x`) are nearly proportional. The reference uses exact integer normal equations in predictor units of `d`; the float fit instead shifts and centers its inputs. The exact reference for the other two cases uses ordinary integer units. Adding `0.01` to the large-offset slope must trigger `out-of-tolerance`; this is a seeded result fault, not a change to the data.

### Bounded methods

- **Optimizer:** Bisect the derivative of `1 + (x - 0.3)^2` on `[-1,2]`. The analytic minimizer is `0.3`, with value `1`. Require bracket width at most `1e-8`; independently check location and objective error against `5e-9` and `1e-12`. The 40-step budget reaches the width bound in 29 iterations; the 2-step budget reports nonconvergence and fails both reference tolerances.
- **Signal:** Sample a 5 Hz cosine 16 times at 8 samples/s. The 4 Hz Nyquist limit is exceeded; the result aliases to 3 Hz. The two sequences agree within `1e-12` (for integer indices, `5 = 8 - 3` and cosine is even and periodic). This is not a blind frequency estimate from the samples.
- **Integral:** Apply composite Simpson quadrature with 16 equal panels to `2x^4` on `[0,1]`. The analytic integral is `2/5`. The estimate is about `0.4000040690104167`; its absolute error is about `4.07e-6`, below the pinned `5e-6` tolerance. The integral pass does not cancel the optimizer or signal flags.

### Residual, normalization, and identification gates

- **Moments:** The equations `a+b=6`, `a-b=2` give the unique zero-loss optimum `(4,2)`. A claimed success at `(4,3)` has maximum absolute moment residual `1`, above `1e-10`. With equations `a+b=6`, `2(a+b)=12`, the Jacobian has rank one. The distinct fixture witnesses `(4,2)` and `(1,5)` both satisfy the moments; the receipt withholds precise parameters instead of choosing either witness as an estimate.
- **Equilibrium:** For a two-state chain with transition probabilities `p=1/4` and `q=1/2`, the known stationary distribution is `(2/3,1/3)`. Check the maximum absolute stationarity residual against `1e-10` and mass error against `1e-12`. A claimed success at `(1/2,1/2)` passes normalization but fails stationarity (`1/8`); `(1/2,1/4)` passes stationarity but fails normalization (`1/4`). Neither success flag is sufficient.
- **Inverse equilibrium:** When the shares are fixed at `(2/3,1/3)` and both rates are unknown, flow implies `q=2p`; the normalization equation adds no rate information. Both `(1/4,1/2)` and `(1/8,1/4)` are fixture witnesses, not estimates. Check their residuals and withhold precise rates.

The receipt covers these fixed calculations and negative controls. It does not validate a general solver, statistical software package, or an empirical identification claim.

<a id="offline-verification-receipts"></a>

## Offline verification receipts

From the checkout root, run `node --test test/research-code-verification/offline-verification-receipts.test.mjs`. All records and numerical inputs are fictional or synthetic. A passing fixture checks the specified distinction, not an upstream implementation, independent human review, external runtime, scientific conclusion, or hardware.

| Check | What to retain |
|---|---|
| Delegated work and independence | Keep one disposition per assigned ID, even when no output arrived. Bind each independent check to the exact output revision. Record the output origin separately from its review outcome. Compare dependency inventories over the same boundary (including transitive helpers, parsers, reference values and generated inputs); a shared helper creates circularity risk, while incomplete inventory leaves independence unknown. Neither closes the item. The example recomputes a toy value without its producer's helper; the remaining checks are skipped and unverified fallback. |
| Numerical export | Apply the [independent-reference method](#independent-estimator-references) to the frozen sample, separately from the export. With eight samples at 8 Hz the known 2 Hz sinusoid falls at bin 2. Recompute the peak, then check the exported maximum's frequency and axis unit; the right bin with the wrong unit fails. The export record is fixture data, not a receipt for its originating runtime. |
| Quantum toys | Apply [separate residual and normalization checks](#residual-normalization-and-identification-gates). In basis `00,01,10,11`, use analytic probabilities `(0.5,0,0,0.5)` and `(0.375,0.125,0.125,0.375)` after a bit flip of the second bit with probability `0.25`. Check the exact mixture separately from the seeded frequency replay (seed 7, 4096 draws, absolute tolerance `0.025`); neither checks hardware noise. At time 1, compare the two-level Euler result with `(cos(1),sin(1))`, norm 1, and density trace 1; a coarse step budget fails the same tolerance. For the variational toy, use seed 7, four updates, and `1e-12` absolute tolerance against the independent `(1-cos(angle))/2` trace. The last objective is best in this simulated trace, not proof of a global optimum or a hardware result. |
| Static notebook inputs | Scan code-cell text without evaluation. This bounded example recognizes standalone `pd.read_csv(...)` lines only; it is not a Python parser or complete dependency inventory. Compare permitted relative literals to the frozen file inventory. Keep missing, outside-scope and unresolved expressions separate. Do not infer that an unrecognized expression has no dependency or that the live filesystem matches the frozen listing. |
| Refinement and simulation integrity | Compare each level against its own analytic reference, retain absolute errors, and compute `log(error_coarse/error_fine)/log(h_coarse/h_fine)` over equal refinement ratios. Require decreasing same-sided nonzero errors and agreement between adjacent order estimates. Withhold extrapolated uncertainty for reversed/nonmonotonic trends; observed order alone is not calibrated uncertainty. Separately check unit dimensions, numerical convergence and reference agreement. Missing reference evidence or a stable but wrong value is not validated. |
| Heat stability | Use the [periodic diffusion reference](#independent-reference), not the other packet's thresholds or passes. For this replay the initial amplitude is 1, viscosity is `1/64`, end time is 1, and the terminal amplitude is `exp(-π²/16)`. All three spatial comparisons share one timestep. A completed control on the same fine grid exceeds the explicit centered-Euler bound `ν Δt N² ≤ 1/2`; reject that configuration even if the single seeded mode does not blow up. |
| Feasibility and queues | Recompute each nonnegativity residual and the total load minus capacity from the candidate. A feasible point returned at a time limit does not certify optimality. Check the toy single-server queue's arrival rate against the service rate separately; utilization greater than 1 violates the stability assumption. |
| Downstream effect | Pin producer and consumer locators and the intended value. Compare what the consumer actually contains with the intended value, not just with the command status. A green producer and stale downstream number leave the effect discrepant. |
| Adapter failure | Keep the attempted write, primary cancellation and cleanup error. Until readback, the output is unknown, not valid empty. Readback with the wrong digest blocks acceptance; matching bytes alone would not turn the cancelled operation into a successful result. No adapter or network is called. |
| Manuscript crosswalk | Bind each manuscript locator to an output key and list searched files. For each candidate keep exact source/sampling locators and model identity. Shared model identity does not justify merging different sample filters. Multiple in-scope candidates remain ambiguous; a producer outside the inventory does not make an in-scope match. `not-found` means absent within the stated coverage, not absent everywhere. |

<a id="pinned-log-and-interchange-replay"></a>

## Verify research handoff boundaries

A pass belongs to the action, artifact, or calculation actually checked. Before judging readiness, pin the candidate and its inputs, list the required checks, and distinguish a mismatch from missing evidence. The examples below use fictional records only.

From the checkout root with Node.js 22 or newer:

```sh
node skills/research-code-verification/scripts/check-pinned-log-and-interchange-replay.mjs
node --test test/research-code-verification/pinned-log-and-interchange-replay.test.mjs
```

### Use the existing checks for operator paths and notebook freshness

- [Journey and coverage receipts](#compare-declarations-with-observed-actions): state versus driven action, permissions, and candidate-specific recovery.
- [Notebook preflight](#keep-distinct-checks-distinct): freshness, missing outputs, and present zero.

### Identify the log before locating or previewing evidence

See [log identity, search and resume, and sharing previews](#distinguish-log-review-from-export-and-runtime-readiness) for the log checks exercised by the command above. A reviewed log does not establish export or runtime readiness.

### Compare compatible records and keep gaps explicit

| Check | Decision in the fixture |
|---|---|
| Before/after reconciliation | The same input has one wait shorter than five minutes and two waits at most five minutes, a change of `+1` from the boundary rule. The untracked helper has no comparable prior output; its impact is unknown, not zero. |
| Matrix interchange | The `2 × 3` classroom-by-week matrix preserves its axes and `NA` at zero-based position `[0,1]` after JSON round trip. A transpose keeps the values but moves the sentinel and changes the shape and axes; reject it. |
| Tree interchange | A fictional four-tip plant tree preserves tip labels and its unrooted split after JSON round trip. Compare lengths only on shared edges: changing the internal length leaves the split intact, whereas swapping tips across the split changes topology. This verifies only the toy quartet representation, not a native format or tree inferred from biological data. |
| Coupled revisions | Compare the assembled pair to the declared supported pairs. Code v2 with schema v1 fails that check; hold both. Even a compatible pair only advances to the next check. No publication is attempted. |
| Header and partition QA | Independently compare sampling and check for IDs shared across the two halves. Headers report `2` and `3` grid-units per cell, and `p2` occurs in both halves; retain both findings despite the fictional success receipt. This is neither native imaging validation nor proof of statistical independence. |
| Assumption reconciliation | Pin the dated specification and runner revisions. The tie policy retains both leaders but the default returns only one. Separately trace the clustered-uncertainty requirement to the runner configuration and the same-revision diagnostic: both say unclustered. Report both discrepancies with their locators and withhold the inference. |

These replays establish fixture behavior only. They do not verify native numerical interchange, imaging, scientific inference, or any external action. Domain-specific pharmacokinetic fitting remains outside this fixture's scope.

<a id="research-code-handoff-audit"></a>

## Audit a research-code handoff

From the checkout root, run the shared offline acceptance fixture:

```sh
node --test test/research-code-verification/scripts/check-research-code-handoff-audit.test.mjs
```

The fixture uses fictional source records, data and response bodies. It does not invoke the example commands, open a connector, or change the handoff. A passing fixture does not establish that a native runtime, API, or repair passed acceptance.

### Record what the evidence supports

- **Numerical interchange:** Reuse the matrix round-trip and transpose checks in `test/research-code-verification/pinned-log-and-interchange-replay.test.mjs` for shape, axes, values and missing positions. A missing runtime is `untested`; a required but missing toolbox is `unsupported`. Neither result establishes native interchange or equivalence. A cross-interpreter solve stays open until both intended environments produce comparable pinned results.
- **First-run handoff and behavior inventory:** Pin each source set, then follow declared wiring from entry point to parser to output. In the fixture, `README.md:1` points to a missing script, while `run.mjs:1` and `inspect.mjs:1` identify the current candidates. Across `toy-1` and `toy-2`, the accepted field and output change from `count` to `quantity`. The test declaration is an expectation, not a run receipt. `archive` is documented but unreachable through the listed entry points; the undocumented flag's intent is unresolved. Smoke execution stays unverified.
- **Validator independence:** Trace both the reference data and transformation dependencies. A direct lookup and a wrapper agree on `4` because both depend on the same wrong producer table. The separate rule, sum the original observation rows, gives `5` and fails both checks. Agreement is not corroboration while the shared dependency is unresolved.
- **API contract:** A visit without a response-body assertion stays unverified. Against `inventory-v1`, HTTP 200 with a finite quantity in `boxes` fails the semantic assertion for `items`. The clean response is a positive control, not an endpoint receipt.
- **Implementation conformance:** Pin each stated requirement separately from each reviewed hunk or probe. Record an observed match as `enforced`, an observed mismatch as `contradicted`, confirmed implementation absence as `unimplemented`, and missing evidence that prevents a decision as `blocked`. A passing style rule cannot clear a contradictory default or a record wrongly excluded under the inclusion rule. An uncited promise establishes neither a requirement nor an implementation. An observed parser fallback or configuration hunk without a requirement is `undocumented`, not presumed harmful or necessary. See the [conformance replay](#implementation-conformance-ledger).

### Hand off diagnosis without applying the repair

Record the controlled observation, the cause it rules out, the proposed correction, and the edit or evidence still blocked. A control only rules out a cause within its tested scope. Before diagnosing a failed assertion, check its setup, including fixture presence and expected locale. A setup failure leaves every dependent check `blocked-unobserved`, not failed. Keep that record; restore only setup in a separate replay and reopen all affected checks, not just the initially reported one.

Retain unsuccessful attempts in order. After two consecutive failures with the same evidence key, pause edits until a specified control distinguishes the possible causes. A different signature calls for review of the new evidence, not an automatic retry. The [diagnosis replay](#failure-diagnosis-handoff) exercises these conditions without applying a proposed repair.

| Case | Observation and handoff |
|---|---|
| Import count | The count drops from two to one before the estimator runs. Review the import boundary; leave estimator execution unrun. |
| Conversion | The same two distinct rows yield `30` with the wrong divisor and `3` with the correct one. Duplicate rows and a required runtime change do not explain this fixture. Propose the divisor change without editing the producer. |
| Missing fixture or read-only schema | A missing prerequisite leaves the downstream assertion unrun. Separately, compare expected and supplied field names and record the proposed schema repair without changing the read-only input. |
| Connector revision | Retain the supplied older response shape separately from the unresolved change hypothesis. The unavailable current revision is untestable; no endpoint was contacted. |
| Stale cache | The same counter reports `1` on stale data and the expected `2` on fresh data. A counter change is not needed to explain this fixture. Refreshing the installed cache remains an owner action because write access is missing. |

<a id="residual-and-conditioning-evidence"></a>

## Residual and conditioning evidence

These first-party synthetic inputs are fixed, not sampled. The repository check verifies SHA-256 pins for the three JSON payloads as raw bytes, including their terminal LF, before parsing. No external implementation, dataset, or solver is used.

### Fixed inputs

```sum-fixture
{"benign":["4","-2","1"],"belowBoundary":["9007199254740991","1","-9007199254740991"],"atBoundary":["9007199254740992","1","-9007199254740992"]}
```

```sparse-fixture
{"entries":[[0,0,2],[0,1,1],[1,0,1],[1,1,2],[2,2,4]],"controlLast":8,"nearLastDenominator":1073741824,"x":[1,2,1,1],"direction":[0,0,0,1]}
```

```rank-fixture
{"columns":[[1,1,0],[1,1,0],[1,-1,2]],"b":[6,0,3]}
```

### What to verify

- **Cancellation.** Sum left to right in binary64; independently sum the original decimal strings as exact integers. Compare the absolute error to `8 * Number.EPSILON * max(1, |exact sum|)`. This is an output-scale accuracy requirement, not a rounding-error bound proportional to the sum of the magnitudes. The benign and `2^53 - 1` cases agree exactly. At `2^53`, adding one rounds back to `2^53`; the computed sum is 0 instead of 1 and must be flagged. All operands are individually representable.
- **Residual and sensitivity.** The two sparse positive-definite systems share a `[[2,1],[1,2]]` block and diagonal entry 4; the last entry is 8 or `2^-30`. Use `b = Ax` and `x' = x + e4`. Then `x'` exactly solves the perturbed system with `b' = b + Ae4`. Measure `||Ax' - b||₂ / ||b||₂` and `||x' - x||₂ / ||x||₂` separately. The latter is `1/sqrt(7)` in both systems. In the near-singular system the residual is smaller than `1e-9`, yet the relative solution change exceeds 0.37. The exact spectral condition numbers are 8 and `2^32`. The perturbation illustrates one direction, not a worst-case search.
- **Sparse preconditioning control.** From zero, compare plain CG and Jacobi-preconditioned CG on the same six-entry control matrix and right-hand side. Stop at a true relative residual of `1e-12`, recomputed against the original matrix, with at most four updates. Expect four versus three updates; the spectral condition numbers are 8 versus 3 for the control and its symmetrically Jacobi-scaled matrix. For the near-singular system, distinguish meeting an algorithmic residual target from accepting a solution as trustworthy: the demonstration's acceptance gate requires residual at most `1e-9` and original condition number at most `1e6`. A residual pass cannot override the failed conditioning gate.
- **Rank-deficient least squares.** The duplicate columns give null direction `(1,-1,0)`. The minor using rows 1 and 2 and columns 1 and 3 has determinant −2, so the exact rank is two. Use a rank-revealing QR computation in the declared column order, skipping the dependent column and setting its coefficient to zero. Compare that basic solution `(3,0,2)` with the pseudoinverse from a fixture-specific SVD: the right directions are the normalized duplicate sum, the third coordinate, and the normalized duplicate difference. Both have effective rank two at a threshold of `1e-12`, fitted vector `(5,1,4)` and residual `Ax - b = (-1,1,1)` of norm `sqrt(3)`. Check `Aᵀ(Ax - b) = 0` for least-squares optimality. The SVD solution `(1.5,1.5,2)` is orthogonal to the null direction and has squared norm `8.5`, versus `13` for QR's basic solution. The coefficients are not individually identifiable even though the fitted vector is unique.

The checks are limited to these fixtures. They are not a general rank policy, solver, preconditioner benchmark, certification of convergence on other inputs, or validation of an external implementation. The residual and condition gates are demonstration thresholds, not recommendations for production problems.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Replay convergence and review evidence coverage](#convergence-and-notebook-preflight-replay)
- [Keep verification tied to what ran](#driven-journey-coverage-and-run-log-evidence)
- [Verify research handoff boundaries](#pinned-log-and-interchange-replay)
- [Offline verification receipts](#offline-verification-receipts)
- [Audit a research-code handoff](#research-code-handoff-audit)
- [Research code verification controls](#failure-diagnosis-and-numerical-controls)
