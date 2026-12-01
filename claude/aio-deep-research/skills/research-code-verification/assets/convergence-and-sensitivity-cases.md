# Convergence and sensitivity checks

A small step, a conserved total, and a small residual are different checks. None is a substitute for error against a known answer or for testing sensitivity to input perturbations. These cases use fixed first-party synthetic inputs; they do not validate any external solver or package.

From the repository root, run the [synthetic checker](../scripts/check-convergence-and-sensitivity-cases.mjs):

```sh
node skills/research-code-verification/scripts/check-convergence-and-sensitivity-cases.mjs
```

The checker emits one JSON receipt, including expected negative controls. Process success means the receipt was emitted, not that every numerical result passed. Read the case-level statuses and retain the traces. To verify a different handoff, freeze its own inputs and tolerances first; do not reuse these thresholds without justification.

## Original checks

| Case | Frozen setup and independent reference | Expected observation |
|---|---|---|
| Exponential relaxation | Begin with excited/ground populations `(0.75, 0.25)`. Transfer mass at rate `2 e` up to `t=1`. Compare every sample with `e(t)=0.75 exp(-2t)` and `g(t)=1-e(t)`; separately verify `e+g=1` to `1e-14`. | Local defect targets `0.1` and `1e-4` choose 4 and 128 Euler steps. Both normalize, but max curve error is about `0.08841` vs `0.002170`. The loose run fails the separate `0.01` curve bound. |
| Nonlinear convergence versus stagnation | For `x²−2`, start at `1.25` and check against `√2`. For `(x−1)³+1/4`, start at `1+2^-22`. Both use the same fixed gradient step on `f²/2`. | Residual `≤1e-12` is convergence; otherwise a step `≤1e-13` is stagnation. The flat case has residual `0.25` and a nonzero step of about `5.33e-15`. A derivative magnitude below `1e-8` triggers a warning. |
| Stiff integration | Start `y(0)=2`; solve `y'=-64(y-exp(-t))-exp(-t)` on `[0,1]`. Substitution gives `y(t)=exp(-t)+exp(-64t)`. Compare a full Euler step against two half steps to decide whether to advance. | At local tolerances `0.002` and `0.00002`, the runs retain 50 accepted/8 rejected and 433 accepted/11 rejected trials. Terminal errors drop from about `5.15e-5` to `1.01e-5`; max errors over accepted endpoints drop from `8.05e-3` to `8.21e-4`. Rejected trials neither advance time nor replace the state. |
| Discretization and instability | Apply composite midpoint to the integral of `x²` on `[0,1]`, whose exact value is `1/3`. Use the near-singular control below as a separate negative result. | Refining from 4 to 16 panels reduces absolute error by a factor of 16 (about `0.005208` to `0.0003255`). Keep the unstable linear solve separate; it is not an input to any average or convergence trend. |
| Coarse/tight comparison and bounded failure | Bisect `x²−2` in `[1,2]` and `[-2,-1]` at `2^-5` and `2^-13`. Also compare the midpoint integral at tolerances `0.01` and `0.0005` and the relaxation ODE at the targets above. | Both roots move closer to `±√2`; errors for the integral and ODE also decrease. The positive-root run capped at three trials returns `iteration-budget` with its last bracket, residual, and width, not a converged root. |

## Separate residual/sensitivity control

Use `A=[[1,1],[1,1+δ]]`, `b=[2,2+δ]` and perturb only `b[1]` by `2^-35`. The exact baseline is `[1,1]`; the perturbed solution moves by `2^-35/δ` in infinity norm. Check each solution with its own right-hand side and also check the perturbed solution against the original right-hand side. In both cases the first two residuals are zero and the last is `2^-35`, below `1e-9`. The same small residual therefore does not distinguish the cases:

- At `δ=1`, the condition number in infinity norm is 9 and the solution shift is `2^-35`, below `0.001`.
- At `δ=2^-30`, the condition number is about `4.29e9` and the solution shift is `0.03125`, above `0.001`. Retain both vectors and mark the case `unstable-do-not-aggregate`.

This perturbation probes one specified direction, not all perturbations. The worked checks establish numerical behavior only for these inputs, definitions and bounds.
