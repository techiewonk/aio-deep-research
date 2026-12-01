# Replay convergence and review evidence coverage

From the checkout root, run the fixed Node replay (no inputs, extra packages, or external commands):

```sh
node skills/research-code-verification/scripts/check-convergence-and-notebook-preflight-replay.mjs
node --test test/research-code-verification/scripts/check-convergence-and-notebook-preflight-replay.test.mjs test/research-code-verification/assets/fixed-grid-convergence-control.test.mjs
```

## Compare resolutions without changing the question

Use the [original convergence checks](convergence-and-sensitivity-cases.md#original-checks) for the shared independent-reference and bounded-failure method. The cases here have different inputs and tolerances; their outputs are not interchangeable.

- **Toy energy benchmark.** Integrate `x² eV` over the dimensionless interval `[0,1]` by midpoint quadrature. At 16 and 32 samples, the unbiased estimates are `0.3330078125` and `0.333251953125` eV, against the analytic value `1/3` eV. Report the pair delta (`0.000244140625`, limit `0.0005`) separately from the fine-reference error (`0.0000813802083`, limit `0.001`). Neither establishes agreement with an experiment. Adding `1/8` eV of bias leaves the pair delta unchanged but raises the fine error to `0.124918619792`: not validated. The wrong-dimension control has the same raw numbers as the unbiased pair but in seconds, so the reference error is absent, not zero. Only these named units and tolerances are tested.
- **Periodic diffusion.** Use the centered second difference and forward Euler on `[0,1)` with `ν=1/16`, sampling the same initial datum `1 + cos(2πx) + 0.001 cos(16πx)` at each grid. Compute a reference at each node and the common end time `1/4` by multiplying each cosine of wavenumber `k` by `exp(-ν k² t)`. At fixed `dt=1/512`, the 16- and 32-cell max errors are about `0.003483` and `0.000269`. A separate 16-cell run at `dt=1/16` finishes with finite values, but `ν dt N²=1 > 1/2`; reject it for instability, not for noncompletion. The two-grid comparison does not estimate a convergence order.
- **Seeded periodic transport.** Transport a nonnegative sinusoidal scalar density at speed one. The fixed seed `23` determines the phase at both resolutions; compare to translation of that same initial field at time `1/2`. The upwind step uses Courant number `1/2` at both resolutions, so this is joint space-time refinement, not a spatial-order claim. The 16- and 32-cell errors are about `0.06668` and `0.03576`; absolute mean changes (mass per unit period) are within `1e-12`. At each grid a compatible in-memory restart reproduces the uninterrupted computed array. Halving the requested restart timestep yields a `dt` mismatch and no restart output. This does not exercise native checkpoint formats.

## Keep distinct checks distinct

- **Decay replay and conservation control.** Replay `y' = −ky` with `y(0)=3`, `k=0.5 s⁻¹` and `t=2 s` using 1024 Euler steps. Compare to `3 exp(−1)` under the absolute tolerance `0.001`; the measured error is about `0.0005391053`. Changing the rate unit to seconds while keeping its numeric value yields no comparison. Do not use a decay law as a conserved-mass test: the separate [fixed-grid conservation control](fixed-grid-convergence-control.md) compares a completed coarse mean change of `0.002` to a `1e-12` conservation tolerance, and reports the finer profile's `0.000370726758141` max reference error with no implied error-tolerance pass.
- **Notebook preflight.** Bind a cached or executed cell to the SHA-256 of its source text. Distinguish the changed cell with an old frozen output, the cell with no execution or freeze record, and the cell with a current execution record but no expected output. A numeric zero is present output. This example uses literal preflight records; it neither reads a native notebook or freeze store nor performs a local render. Those observations remain open.
- **Coverage.** See [Compare declarations with observed actions](driven-journey-coverage-and-run-log-evidence.md#compare-declarations-with-observed-actions) for scope, permission, and applicability. This replay also includes the state-pass/Enter-failure contrast; unrun, unsupported, and old-build rows remain uncleared.

The replay establishes only the behavior of these fixtures. It does not validate outside solvers, native rendering, human/operator results, or cross-runtime permissions. It does not exercise biological engineering, exploit reproduction, or weapon behavior.
