# Necessity and sufficiency contrasts

Use removal to ask whether a component was needed in a specified successful configuration. Use isolated addition to ask whether the component can produce the outcome from an unsuccessful configuration without its partner. One contrast does not answer both questions.

## Frozen toy rule

Each state has three bits, in order `ABC`: focal component `A`, partner `B`, and override `C`. A bit is `1` when that factor is on. The toy outcome is on if `(A AND B) OR C` is true. The rule and outcome definition stay fixed throughout. These are model evaluations, not observations or evidence of real-world causality.

| Question about A | From → to | Held fixed | Outcome | Judgment |
| --- | --- | --- | --- | --- |
| Removal: does turning A off lose the outcome? | `110` → `010` | `B=1`, `C=0` | on → off | Necessary in this configuration |
| Isolated addition: does turning only A on produce the outcome? | `000` → `100` | `B=0`, `C=0` | off → off | Not sufficient alone here |
| Confounded removal | `110` → `011` | `B=1` | on → on | Unknown: C also changed |
| Confounded isolated addition | `000` → `101` | `B=0` | off → on | Unknown: C also changed |

Check the selected endpoints before interpreting the outcome. If any non-focal factor changed, leave the affected judgment unknown, even if the outcome moved in the expected direction. A different, controlled comparison can answer its own question; it does not repair the confounded record.

## Sensitivity: smallest change that flips the outcome

From `000`, vary only `A` and `B`, keeping `C=0`. Check zero and one change before calling a pair minimal:

| Changes from baseline | State | Outcome |
| --- | --- | --- |
| None | `000` | Off |
| A only | `100` | Off |
| B only | `010` | Off |
| A and B | `110` | On |

`{A, B}` is a minimal flip for this baseline and allowed change set. If `C` were allowed to vary, `001` would already flip the outcome, so the two-factor minimum does not apply to that broader search.

To reproduce these synthetic records from the repository root with Node.js:

```sh
node skills/research-theory-mapping/scripts/check-necessity-sufficiency-contrast.mjs
```
