# Formal derivations and circuit checks

All examples are synthetic. The algebraic arguments below and the finite Node replays are separate kinds of evidence; neither invokes an external proof checker. To replay from the repository checkout root:

```sh
node --test test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/guarded-limit-and-quantum-rewrite-replay.test.mjs
```

## Fragment F-5c2d675abda8511e: traceable derivation

### 33941093 — Stop at the missing continuity premise

**Original trace.** Proposed formula: the limit of `Q(h) = g(h)/h` at zero is `f(0)` for any real-valued `f` defined near zero. **Substitution:** insert `g(h) = h f(h) + h²`. **Rearrangement:** for `h ≠ 0`, cancel `h` to obtain `Q(h) = f(h) + h`. **Limit:** `h → 0` gives `h → 0` in the second summand, but identifying the first summand's limit with `f(0)` needs justification. Stop there; do not conclude the proposed formula.

**Consolidated result.** Take `f(0)=0` and `f(h)=1` for `h≠0`; then `Q(h)=1+h` has limit `1`, not `0`. Retain the broad claim as rejected, not proved. A narrower theorem holds if `|f(h)−f(0)| ≤ L|h|` for all `0<|h|<r`, with `L≥0` and `r>0`: the rearrangement and triangle inequality give `|Q(h)−f(0)| ≤ (L+1)|h|`. For any `ε>0` choose `δ=min(r, ε/(L+1))`; when `0<|h|<δ`, the error is less than `ε`. The replay checks signed dyadics for the jump witness and the affine control `f(h)=2+3h`, not universal quantification.

### 6ce29e8f — Split the parameter regimes

**Original trace.** Start with `py=p+p²`. Factor the right side as `p(1+p)`; cancellation, and hence the exact identity `y=1+p`, is valid only for `p≠0`. Substitution verifies it. For `p=0`, the original equation reduces to `0=0`; both `y=0` and `y=1` satisfy it. Leave determining the intended zero-regime value as a distinct open obligation that needs an extra premise.

**Consolidated result.** `y≈1` is an absolute-error approximation on `0<|p|≤1/16`, with tolerance `1/16` since `|y−1|=|p|`; it is not a prescription at zero. The replay checks both signs, the tolerance endpoints and the failure at `p=1/8`, plus distinct zero solutions. This same split supplies the consolidated evidence for 75707f85, 781486e7, 09bf1683 and 2ad63574; it does not replace their original checks.

### 75707f85 — Relax monotonicity without losing the counterexample

**Original trace.** Reuse the [assumption and counterexample replay](assumption-counterexample-trace.md). View its five inputs as increments of `(a,b,c)=(0,x,2x)`. Pin the start `a=0`, constant-step recurrence and domain in both branches. Replace nondecreasing order (`x≥0`) with allowing each increment to be at least `−2`. Then `I: c≥b` fails at `−2` and `−1`; the old inference from `I` to `F: c+1≥b` no longer covers all inputs. `F` fails at `−2` but still holds at `−1`. Keep the guarded branch and the counterexample branch `(0,−2,−4)`; the independent square `(b−a)²≥0` does not change. **Consolidated check:** independently replay the nonzero, zero, and tolerance branches of 6ce29e8f.

### 781486e7 — Relax independence with fair marginals pinned

**Original trace.** Let `X,Y` take signs `±1`. Pin the supports and both fair marginals. If `a=P(++ )`, the row and column sums force `P(+-)=P(-+)=1/2−a` and `P(--)=a`. Parameterizing `a=(1+r)/4` gives `P(x,y)=(1+rxy)/4` for `|r|≤1`. Compare `r=0` (independent) with `r=1/2` (dependent); exact enumeration retains `P(X=1)=1/2` and changes `P(X=Y)` from `1/2` to `3/4`. **Consolidated check:** replay 6ce29e8f with its own parameter `p`; `r=0` in the sign model is not the unresolved `p=0` regime.

## Fragment F-6a472c1cad5115d7: circuit checks and proof handoff

### 60ecd586 — Separate seeded noise, changed gates, and hardware provenance

**Original check.** Starting at `|00⟩`, apply `H` to `q0` then `X` to `q1` and measure in the computational basis. In order `[00,01,10,11]` (`q1q0`), the seeded eight-shot toy replay gives `[0,0,4,4]` without noise. The explicit noise rule flips the output `q1` on two states of a tiny deterministic generator; counts are `[2,0,2,4]` for seed 3 and `[2,0,3,3]` for seed 4. **Consolidated distinction:** this changes sampled counts, not the noiseless probability vector. Removing `X` changes that vector to `[1/2,1/2,0,0]` and yields noisy counts `[2,4,2,0]` under seed 3. The generator and its noise rule are fixtures, not calibrated or independent random sources. A record containing only counts is **unverified**: it lacks a backend ID and calibration ID. Even declared IDs do not establish provenance. No hardware ran.

### c4fec89b — Compare exact probabilities before and after rewriting

**Original check.** Independently enumerate the two equally weighted branches: `H(q0)` produces `00` and `01`, and `X(q1)` maps them to `10` and `11`. Compare that vector with exact enumeration of amplitudes using integer numerators and a common squared denominator. With the same seed (3), eight noiseless shots agree for both circuits. Pin two qubits, initial `00`, computational-basis measurement, bit order and shot count; report the logical gate counts as different (2 versus 4), not equal cost. There is no timing, physical resource, or speedup comparison.

**Consolidated check.** Appending `H(q0); H(q0)` preserves the probability vector `[0,0,1/2,1/2]` exactly. Swapping the order to `q0q1` instead produces `[0,1/2,0,1/2]` in the same label sequence; reject it as an unconverted comparison.

### 09bf1683 — Preserve the ledger of proved, corrected, and blocked claims

**Original proof package.** Proved lemma: for `x≥0`, `2x≥x` since `2x−x=x`. The generalization `2x+1≥x` for every real `x` is false; preserve the existing `x=−2` witness (`−3<−2`). The linked, weaker theorem is `2x+1≥x` when `x≥−1`, proved by subtracting `x` and using `x+1≥0`. Keep the unguarded obligation blocked: to recover a claim over the admitted inputs one must change and justify the input guarantee or replace the false bound. The replay checks these branches on the original trace domain. **Consolidated check:** replay the separate parameter obligation in 6ce29e8f.

### 2ad63574 — Keep identity, approximation, and interpretation separate

**Original and consolidated checks.** The identity `y=1+p` is exact conditional on `py=p+p²` and `p≠0`. The approximation `y≈1` with absolute tolerance `1/16` is conditional on `0<|p|≤1/16`. Neither makes `y(0)=1` a consequence of the equation. The replay substitutes `y(0)=7` and `y(p)=1+p` elsewhere, giving a valid countermodel to that interpretation. Continuity would select `1` for an extension, but is not a given premise; the zero-regime value stays open.
