# Three bounded formal checks

From the checkout root, run the shared fixture and the existing seeded-noise replay together:

```sh
node --test test/research-formal-evaluation/list-prefix-circuit-and-structure.test.mjs test/research-formal-evaluation/guarded-limit-and-quantum-rewrite-replay.test.mjs
```

These are local teaching examples, not checks of a deployed implementation or an external solver or device. The receipts below specify expected outcomes.

## List aggregation: prove the prefix invariant, then challenge it

The abstract input is a finite sequence of `worksheet` and `quiz` labels. The aggregator starts with an empty output and appends exactly one label per input item, including repeats. After consuming the first `k` items, for every `0 ≤ k ≤ n`, the output length equals `k`. At `k = 0` the output is empty. If the output length is `k` and `k < n`, processing item `k + 1` appends one item and removes none, making the length `k + 1`. Thus the final length equals `n`. This is induction over the specified append rule; it is not a machine-checked proof about JavaScript or a guarantee for sparse, mutable, or non-list inputs.

The replay enumerates all 15 dense lists of lengths 0 through 3 over the two labels and checks the initial and every subsequent prefix length. The mutant skips a label equal to the preceding input label. The reachable input `[worksheet, worksheet]` gives expected and baseline prefix lengths `[0,1,2]` but mutant lengths `[0,1,1]`. No shorter list in the domain fails: the empty list appends nothing and a singleton always appends its first item. The finite replay does not stand in for induction.

## Two-qubit circuit: compare exact probabilities before sampling

For the shared fixture's analytic rewrite and expected readouts, see the [two-qubit circuit check](bounded-formal-evaluation-checks.md#compare-reference-and-numeric-outcomes-without-widening-scope). This replay checks the integer numerators for exact equality and the probabilities to absolute tolerance `1e-12` per outcome. The comparison also requires the declared order `q0q1`; relabeling an unconverted swapped readout does not make it pass.

The existing seeded-noise replay uses its own enumerator and the **`q1q0`** convention. Its fixed integer-amplitude enumerator starts at `00`; applying `H(q0)` then `X(q1)` yields exact probabilities `[0,0,1/2,1/2]` in that convention. At seed 3 and eight shots, toy readout flips change counts from `[0,0,4,4]` to `[2,0,2,4]` without changing the ideal probabilities. Removing `X(q1)` changes the ideal probabilities to `[1/2,1/2,0,0]` and yields `[2,4,2,0]` with the same seed and noise rule. Seeded replay checks that distinction, not physical noise. Keep the fictional counts-only hardware record **unverified**: backend and calibration identifiers are missing, and declared identifiers alone would not attest a run. No native execution or hardware provenance is established.

## Structural audit: keep the properties the map actually preserves

Use the existing exhaustive pair audit for `f(x) = floor(x/2)` from `0 < 1 < 2` to `0 < 1`. On all nine pairs, the map preserves order and preserves `max` for the explicitly named target operation `max` (natural join). This does not identify a unique target operation from observations of the map alone.

| Property | Verdict | Evidence |
| --- | --- | --- |
| Order preservation and preservation of the designated `max` | Preserved | Exhaustive source-pair checks |
| Equality reflection | Failed | The distinct inputs `0` and `1` both map to `0` |
| Chain reversal | Failed | For the source operation `2 − x` and target operation `1 − y`, input `1` gives `f(2 − 1) = 0` but `1 − f(1) = 1` |
| Cyclic successor | Unknown | Not evaluated |

The reversal witness uses one argument, the minimum for a unary operation, and `1` is the first failing input in ascending order. Reject equivalence; retain an order-preserving, natural-join-preserving map, not an equivalence of the full structures.
