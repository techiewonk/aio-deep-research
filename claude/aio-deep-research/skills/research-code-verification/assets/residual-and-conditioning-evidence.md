# Residual and conditioning evidence

These first-party synthetic inputs are fixed, not sampled. The repository check verifies SHA-256 pins for the three JSON payloads as raw bytes, including their terminal LF, before parsing. No external implementation, dataset, or solver is used.

## Fixed inputs

```sum-fixture
{"benign":["4","-2","1"],"belowBoundary":["9007199254740991","1","-9007199254740991"],"atBoundary":["9007199254740992","1","-9007199254740992"]}
```

```sparse-fixture
{"entries":[[0,0,2],[0,1,1],[1,0,1],[1,1,2],[2,2,4]],"controlLast":8,"nearLastDenominator":1073741824,"x":[1,2,1,1],"direction":[0,0,0,1]}
```

```rank-fixture
{"columns":[[1,1,0],[1,1,0],[1,-1,2]],"b":[6,0,3]}
```

## What to verify

- **Cancellation.** Sum left to right in binary64; independently sum the original decimal strings as exact integers. Compare the absolute error to `8 * Number.EPSILON * max(1, |exact sum|)`. This is an output-scale accuracy requirement, not a rounding-error bound proportional to the sum of the magnitudes. The benign and `2^53 - 1` cases agree exactly. At `2^53`, adding one rounds back to `2^53`; the computed sum is 0 instead of 1 and must be flagged. All operands are individually representable.
- **Residual and sensitivity.** The two sparse positive-definite systems share a `[[2,1],[1,2]]` block and diagonal entry 4; the last entry is 8 or `2^-30`. Use `b = Ax` and `x' = x + e4`. Then `x'` exactly solves the perturbed system with `b' = b + Ae4`. Measure `||Ax' - b||₂ / ||b||₂` and `||x' - x||₂ / ||x||₂` separately. The latter is `1/sqrt(7)` in both systems. In the near-singular system the residual is smaller than `1e-9`, yet the relative solution change exceeds 0.37. The exact spectral condition numbers are 8 and `2^32`. The perturbation illustrates one direction, not a worst-case search.
- **Sparse preconditioning control.** From zero, compare plain CG and Jacobi-preconditioned CG on the same six-entry control matrix and right-hand side. Stop at a true relative residual of `1e-12`, recomputed against the original matrix, with at most four updates. Expect four versus three updates; the spectral condition numbers are 8 versus 3 for the control and its symmetrically Jacobi-scaled matrix. For the near-singular system, distinguish meeting an algorithmic residual target from accepting a solution as trustworthy: the demonstration's acceptance gate requires residual at most `1e-9` and original condition number at most `1e6`. A residual pass cannot override the failed conditioning gate.
- **Rank-deficient least squares.** The duplicate columns give null direction `(1,-1,0)`. The minor using rows 1 and 2 and columns 1 and 3 has determinant −2, so the exact rank is two. Use a rank-revealing QR computation in the declared column order, skipping the dependent column and setting its coefficient to zero. Compare that basic solution `(3,0,2)` with the pseudoinverse from a fixture-specific SVD: the right directions are the normalized duplicate sum, the third coordinate, and the normalized duplicate difference. Both have effective rank two at a threshold of `1e-12`, fitted vector `(5,1,4)` and residual `Ax - b = (-1,1,1)` of norm `sqrt(3)`. Check `Aᵀ(Ax - b) = 0` for least-squares optimality. The SVD solution `(1.5,1.5,2)` is orthogonal to the null direction and has squared norm `8.5`, versus `13` for QR's basic solution. The coefficients are not individually identifiable even though the fitted vector is unique.

The checks are limited to these fixtures. They are not a general rank policy, solver, preconditioner benchmark, certification of convergence on other inputs, or validation of an external implementation. The residual and condition gates are demonstration thresholds, not recommendations for production problems.
