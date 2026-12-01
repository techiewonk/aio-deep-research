# Assumption counterexample trace

Use this example to check what changes when a counterexample invalidates a premise. Follow dependencies through intermediate results, and keep claims that do not depend on the premise out of the revision.

## Fixture: `doubling-bound/v1`

The full input domain is `D = {-2, -1, 0, 1, 2}`. The initial check used only `{0, 1, 2}` and provisionally extended its dependent claims to all of `D` using premise `A`: every admitted input is nonnegative. The independent claim `U` is `x² ≥ 0` for every `x` in `D` and does not require `A`.

| Step | Depends on | Result at the same admitted witness `x = -2` | Disposition |
| --- | --- | --- | --- |
| `A`: every input is nonnegative | — | `-2 ≥ 0` is false | Failed on `D` |
| `I`: `2x ≥ x` | `A` | `-4 ≥ -2` is false | Reopen the unguarded result |
| `F`: `2x + 1 ≥ x` | `I` | `-3 ≥ -2` is false | Reopen the unguarded claim |
| `U`: `x² ≥ 0` | — | `4 ≥ 0` is true | Unchanged, with no new evidence needed |

`-1` also breaks `A` and `I`, but satisfies `F` with equality. Use `-2` to show that the extra `1` does not in general rescue `F`. Keep `0` in the restricted set: it tests the equality boundary of `I`.

## Qualified result and remaining obligations

- **`I`:** For `x` in `D` with `x ≥ 0`, `2x ≥ x`. The restriction is justified by the derivation: `2x − x = x`, which is nonnegative exactly when the guard holds. For an unguarded claim, verify the input guarantee or find a replacement bound over all admitted inputs.
- **`F`:** For `x` in `D` with `x ≥ 0`, `2x + 1 ≥ x`. Adding `1` preserves the guarded intermediate lower bound. This is the scope of the traced argument, not a claim that the guard is necessary for `F` on its own. For broader scope, verify the revised intermediate bound covers all admitted inputs and recheck the final inequality on that scope, including negative inputs.
- **`U`:** A square is nonnegative regardless of an input's sign. Leave the statement, confidence reason, and evidence needs unchanged.

Do not silently shrink `D` by deleting `-2` or report the guarded check as closure of the original claims. Record any independently justified change to the input contract separately.

From the skill directory, run `node scripts/check-assumption-counterexample-trace.mjs` to enumerate all five inputs. This is a fixed synthetic check using Node integer arithmetic, not a solver run or verification of a real input contract.
