# Check numerical error and identification separately

Run `node scripts/check-numerical-reference-and-identification.mjs` from the skill directory. This first-party checker takes no inputs and emits one JSON receipt for fixed toy cases. Before interpreting a result, freeze the inputs and set tolerances against a reference derived separately from the method being checked.

## Independent estimator references

For each four-point line fit, compare the slope, the fitted value at `x[0]` minus `y[0]`, and the residual sum of squares. Use an absolute tolerance of `1e-8` on each quantity for these fixtures only. The shifted fitted value avoids adding a tiny difference back onto a large offset.

| Case | Pinned data | Exact reference (slope, fitted shift, SSE) |
| --- | --- | --- |
| Tied | `x = [1,1,3,3]`, `y = [3,5,7,9]` | `(2, 1, 4)` |
| Nearly singular | `x = [1,1+d,1+2d,1+3d]`, `d = 2^-24`; `y = [5,5,7,11]` | `(33554432, -1, 4)` |
| Large offset | `x = 2^45 + [0,1,2,3]`, `y = 2^44 + [3,7,5,13]` (add offsets elementwise) | `(14/5, -1/5, 84/5)` |

The nearly singular design has full rank but its raw columns (ones and `x`) are nearly proportional. The reference uses exact integer normal equations in predictor units of `d`; the float fit instead shifts and centers its inputs. The exact reference for the other two cases uses ordinary integer units. Adding `0.01` to the large-offset slope must trigger `out-of-tolerance`; this is a seeded result fault, not a change to the data.

## Bounded methods

- **Optimizer:** Bisect the derivative of `1 + (x - 0.3)^2` on `[-1,2]`. The analytic minimizer is `0.3`, with value `1`. Require bracket width at most `1e-8`; independently check location and objective error against `5e-9` and `1e-12`. The 40-step budget reaches the width bound in 29 iterations; the 2-step budget reports nonconvergence and fails both reference tolerances.
- **Signal:** Sample a 5 Hz cosine 16 times at 8 samples/s. The 4 Hz Nyquist limit is exceeded; the result aliases to 3 Hz. The two sequences agree within `1e-12` (for integer indices, `5 = 8 - 3` and cosine is even and periodic). This is not a blind frequency estimate from the samples.
- **Integral:** Apply composite Simpson quadrature with 16 equal panels to `2x^4` on `[0,1]`. The analytic integral is `2/5`. The estimate is about `0.4000040690104167`; its absolute error is about `4.07e-6`, below the pinned `5e-6` tolerance. The integral pass does not cancel the optimizer or signal flags.

## Residual, normalization, and identification gates

- **Moments:** The equations `a+b=6`, `a-b=2` give the unique zero-loss optimum `(4,2)`. A claimed success at `(4,3)` has maximum absolute moment residual `1`, above `1e-10`. With equations `a+b=6`, `2(a+b)=12`, the Jacobian has rank one. The distinct fixture witnesses `(4,2)` and `(1,5)` both satisfy the moments; the receipt withholds precise parameters instead of choosing either witness as an estimate.
- **Equilibrium:** For a two-state chain with transition probabilities `p=1/4` and `q=1/2`, the known stationary distribution is `(2/3,1/3)`. Check the maximum absolute stationarity residual against `1e-10` and mass error against `1e-12`. A claimed success at `(1/2,1/2)` passes normalization but fails stationarity (`1/8`); `(1/2,1/4)` passes stationarity but fails normalization (`1/4`). Neither success flag is sufficient.
- **Inverse equilibrium:** When the shares are fixed at `(2/3,1/3)` and both rates are unknown, flow implies `q=2p`; the normalization equation adds no rate information. Both `(1/4,1/2)` and `(1/8,1/4)` are fixture witnesses, not estimates. Check their residuals and withhold precise rates.

The receipt covers these fixed calculations and negative controls. It does not validate a general solver, statistical software package, or an empirical identification claim.
