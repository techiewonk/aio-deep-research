# research-algorithm-implementation references

Worked examples and method guides for the research-algorithm-implementation skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="bounded-algorithm-derivation-and-replay"></a>

## Bounded algorithm derivation and replay

This R27 companion to `research-algorithm-implementation` covers a scalar solver, a three-item sort, and a four-node traversal. All inputs are fictional. It records assumptions and adverse cases without asserting timing or performance on other inputs. The acceptance fixture has been prepared for replay; no result is claimed here.

From the repository root:

```sh
node --test test/research-algorithm-implementation/scripts/check-bounded-algorithm-derivation-and-replay.test.mjs
```

### Derivation and implementation record

| Pseudocode step | Implementation symbol | Invariant or decision |
| --- | --- | --- |
| 1. Initialize the scalar from the seed. | `initialize` | Step zero stores `x₀ = seed`; no update has been spent. |
| 2. If another update is permitted, multiply by `a` and record the new scalar. | `iterate` | After `k` updates, `xₖ = aᵏx₀`. |
| 3. At state zero and after each update, classify against tolerance and budget. Repeat step 2 only if the result is `continue`. | `classify` | Stop successfully at `abs(x) <= tolerance`; otherwise exhausted budget means `nonconverged`. |

`auditSolverMapping` checks the numbered steps against the named callable symbols, independently of whether the solver happens to return an expected value. A deliberately partial implementation supplies steps 1 and 2 only; the audit must report step 3 (`classify`) as unmapped.

For this toy recurrence the fixed point is known to be zero. Under exact arithmetic, `abs(a) < 1` guarantees convergence to zero from any finite seed. The checked slice uses small integer seeds and exact power-of-two multipliers. With `abs(a) = 1/2`, positive tolerance `t`, and `abs(x₀) > t`, the first admissible update count is the smallest integer `k` with `2ᵏ >= abs(x₀)/t`: `ceil(log₂(abs(x₀)/t))`. This counts scalar multiplications, not elapsed time. A smaller budget truncates the run without satisfying tolerance. With seed `4` and tolerance `1/4`, errors after successive updates are `4, 2, 1, 1/2, 1/4`, so three updates are insufficient and four suffice. The counterexample uses `a = -1` and seed `1`, cycling through `1, -1, 1, -1, 1` at budget four with error `1` throughout. The expected status is `nonconverged`, not success at the last iterate.

### Ordered state replay

- The sort records the initial `[3,2,1]`, then every adjacent swap, with zero-based indices and the resulting values. The held swap order is `(0,1)`, `(1,2)`, `(0,1)` and the final values are `[1,2,3]`.
- The traversal starts at `A`, uses a FIFO frontier, and enqueues previously undiscovered neighbors in ascending label order. It records the ordered frontier and visited sequence after each expansion, plus initial state zero. Input `A: [C,B], B: [D], C: [D], D: []` gives frontiers `[A]`, `[B,C]`, `[C,D]`, `[D]`, `[]`; `D` enters the frontier only once. The final expansion order is `[A,B,C,D]`.

`renderTrace` emits one plain-text line per state. `checkTrace` compares each structured transition to an independent held trace before comparing final values. A truncated trace reports the first missing position; an interior omission or reordering reports the first differing position. A candidate with `[D,C]` instead of `[C,D]` at step 2 must be rejected at that step even when its length and final expansion order match. Verify structured rows before rendering a candidate for inspection.

<a id="synthetic-fixture-index"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Bounded algorithm derivation and replay](#bounded-algorithm-derivation-and-replay)
