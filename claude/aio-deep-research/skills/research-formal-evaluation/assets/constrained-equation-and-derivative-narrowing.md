# Symbolic and formal checks

Run `node --test test/research-formal-evaluation/constrained-equation-and-derivative-narrowing.test.mjs` from the checkout root. The bounded synthetic computations use standard Node arithmetic and JSON. Exact comparisons use small integers or explicitly represented radicals and ratios. Floating-point residuals and finite differences are separate diagnostics. No general solver, external proof checker, or external source was run. The acceptance IDs below identify units in frozen packet `B-6483dc1be3419310`; they are not closure claims.

## F-839368e6b849c605 — domain-safe symbolic verification

### 4707105b — constrained equation

Solve `sqrt(x−1)/(x−1) = (x−3)/(x−1)` over the reals with `x > 1`. Multiplication by the nonzero denominator and squaring yield `(x−2)(x−5)=0`, which is a necessary condition, not a substitute for the original equation. At `2` the original sides are `1/1` and `−1/1`: reject it. At `5` both are `2/4`: retain it, so the solution set is `{5}`. `1` is outside the domain. A separate numerical evaluation of both original sides gives residuals `2` and `0` at `2` and `5`, respectively, against absolute tolerance `1e−12`; the residual does not determine exact validity.

### 919f95d8 — polynomial domains

For `x²−2=0`, the two real roots are `±sqrt(2)`. For each root, squaring the exact representation `a·sqrt(2)` gives `a²·2=2`, so substitution gives `0` without rounding. There are no integer roots: any such root must divide `2`, and testing the integer candidates returns a verified empty list. A request for another domain is explicitly `unsupported`, with no solution list. The companion constrained-equation test supplies the rejected candidate, excluded point, and independent residual required by the shared consolidated criterion.

### c73569fa — exact derivative

For `f(x)=(x²−1)/(x−1)²`, simplify to `(x+1)/(x−1)` only where `x≠1`. The quotient rule gives `((x−1)−(x+1))/(x−1)² = −2/(x−1)²`. Both the original value and derivative are undefined at `1`. At `−1, 0, 3`, the exact derivatives are `−1/2, −2, −1/2`; independently centered differences on the unsimplified function agree within `1e−8` at step `1e−5`. The companion constrained-equation test supplies the rejected candidate and exact-versus-numeric residual evidence for the shared consolidated criterion.

### dd394029 — seeded export

The fixed recurrence `(5·seed+1) mod 16` yields `k=4` from seed `7`. Set `(x²−k²)/(x−k)=k+3`. Clearing the denominator gives `(x−k)(x−3)=0`: at `3`, exact substitution gives `−7/−1=7`; at `4` the denominator is zero and the candidate is excluded. Decoded JSON export values from guarded `x+k` match the original fraction at `0, 3, 5` (`4, 7, 9`), and keep `null` at `4` as an undefined marker, not a numerical value.

## F-89d41763db611ad1 — traceable derivation and structural audit

### 8867da9d — monotonicity

**Original claim, unproved and refuted:** for all reals `a≤b`, `a²≤b²`. At `a=−2, b=−1`, the squares are `4, 1`.

**Weaker theorem:** for real `0≤a≤b`, `a²≤b²`. Set `u=a` and `v=b−a`, so each is nonnegative. Then `b²−a²=(u+v)²−u²=2uv+v²≥0`, proving the claim, including equality. The test checks the witness and the exact coefficients of the polynomial identity, not just sampled points. The inequality uses the assumptions on both `u` and `v`.

### 960fac6c — real self-bound

**Original claim, unproved and refuted:** `x²≥x` for all real `x`. At `x=1/2`, multiplication by the positive denominator squared gives `1<2`.

**Weaker theorem:** if real `x≥1`, then `x²≥x`. Put `u=x−1≥0`; `x²−x=(1+u)²−(1+u)=u+u²≥0`. This proves the bound on `[1,∞)`; it does not assert that interval is the maximal domain. The local test checks the scaled witness and exact coefficients of the identity.

### b4a6da65 — missing premise

Reuse the [assumption and counterexample replay](assumption-counterexample-trace.md) on `D={−2,−1,0,1,2}`. The unguarded claim `F: 2x+1≥x` on `D` is blocked and refuted by `−2` (`−3<−2`). Normalize its dependency chain as `A: x≥0 → I: 2x≥x → F`. It is `I` that requires the guard in this argument, because `2x−x=x`. Separately, for all `x∈D` with `x≥0`, that difference is nonnegative; adding `1` gives `2x+1−x=x+1≥0`, proving guarded `F`. Enumeration checks every guarded input, leaves unguarded `I` and `F` reopened, and does not change the independent square claim `U`. No guarantee that admitted inputs satisfy the guard was established.

### 16b47d07 — structural correspondence

Both carriers have order `0<1<2`; map source `0,1,2` to target `0,0,1`. All nine pairs are checked for order preservation. Equality is not reflected: distinct `0` and `1` map to `0`. For source `max`, both the target join for `0<1<2` and the join for `2<0<1` match on the image `{0,1}`, but their results on `(0,2)` are `2` and `0`. The correspondence is ambiguous, not selected. Source cyclic successor (`x↦(x+1) mod 3`) has no proposed target operation; its correspondence is unevaluated and unknown. Retain the checked order property and give no equivalence verdict.
