# Local formal evaluation records

These worked examples use synthetic input. From the repository checkout root, run:

```sh
node --test test/research-formal-evaluation/scripts/check-assumption-counterexample-trace.test.mjs test/research-formal-evaluation/scripts/check-proof-continuation-and-receipt-triage.test.mjs
```

## Proof continuation

Keep prior attempts intact; put the resumption decision in a separate audit. On the pinned domain `D = {-2, -1, 0, 1, 2}`, attempt 1 abandoned the bound `2x ≥ x` and retains its superseded sign premise. The existing [counterexample replay](assumption-counterexample-trace.md) finds sign-premise failures at `-2` and `-1`. Attempt 2 retains both `x² ≥ 0`, locally checked for every member of `D`, and an unaudited adjusted-bound note. Only the square lemma is reusable here. Neither the superseded premise nor the unaudited note can close an obligation.

| Obligation | Evidence | Result |
| --- | --- | --- |
| Square step | Checked at all five inputs | Checked on `D`; no larger-domain claim |
| Repair sign premise | Superseded premise; counterexamples still admitted | Open; no open prerequisites |
| Repair adjusted bound | Unaudited note; depends on the sign-premise repair | Open; blocked by that repair |

The sign-premise repair is the unique smallest open subgoal in dependency order. Manual handoff: on paper, justify a replacement premise or derive a replacement bound that does not require the invalid premise, then revisit the dependent step. Do not restrict the domain silently. No external action is requested or taken.

## Checked derivations

**Constant acceleration.** With constant `a` and `v(0) = v₀`, start from `dv/dt = a` and integrate from `0` to `t` to get `v(t) − v₀ = at`. The draft `v₀ + a` adds terms of dimensions `L/T` and `L/T²`; multiplying by elapsed time restores `L/T`. For fixed finite `t`, `at → 0` as `a → 0`, so `v(t) → v₀`. The replay also checks the zero-acceleration point at `v₀ = 3`, `t = 4`.

**Least squares.** The draft uses `w` for both the fitted parameter and the residual and gives the gradient the opposite sign. Keep `w` for the parameter, `x` and `y` for fixed input and response, `r = xw − y` for the residual and `J = r²/2` for the loss. With `dr/dw = x` and `dJ/dr = r`, the chain rule gives `dJ/dw = xr`, not `−xr`. With a central perturbation of `10⁻⁴`, the replay checks the corrected gradients `−2`, `18`, and `4` to absolute tolerance `10⁻⁸`; the wrong sign fails all three checks. These are numerical consistency checks, not a proof.

**First-order approximation.** Preserve the governing quantity `Q(ε) = (1 + ε)²`. The exact expansion `1 + 2ε + ε²` holds for all real `ε`. Conditional on `|ε| ≤ 1/10`, the omitted term satisfies `0 ≤ ε² ≤ 1/100`. The approximate formula `1 + 2ε` has absolute error at most `1/100` in that range. Interpretively, near `Q(0) = 1`, the leading change is twice `ε`, not the exact change. The fixed-point replay checks both endpoints and treats `±0.11` as outside the stated range.

## Toy receipt triage

The inert build records exercise a tiny JavaScript checker for conjunction and equality of literal sums. The intended statement is `(2 + 3 = 5) ∧ (1 + 2 = 3)`. The checker compares the exact statement tree, computes each equality, and traverses referenced helpers to find toy placeholders. A declared success supplies no authority.

| Record | Local assessment |
| --- | --- |
| Complete conjunction | Both equalities check and the exact intended statement matches in the local model |
| Weaker export | The first equality checks, but the export omits the second conjunct |
| Transitive admission | Exact statement and declared success, but `helper → inner` reaches `toy.admitted` |
| Timeout | Unresolved; no statement or inventory available |
| Direct placeholder | Exact statement, but the placeholder does not establish it |
| Wrong arithmetic | A reflexivity node cannot make `2 + 3 = 6` check |

No row is a formal receipt. No Lean project was built; no actual exported type, Lean kernel acceptance, or Lean axiom inventory was observed. Leave those criteria open. To close them requires a pinned Lean project and observed checks of the intended statement and transitive dependencies on separate clean, weakened, admitted, placeholder and timeout cases. Do not infer either acceptance or rejection of a proof from a timeout.

