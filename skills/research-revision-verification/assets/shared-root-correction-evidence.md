# Bind shared corrections to observed symptoms

Reuse a passing root retest across symptoms only where the root link, fixture and candidate match. A report can stay open even after a symptom is cleared.

## Candidate and fixture bound root retests

The matrix binds each root observation to exact fixture and candidate bytes, then summarizes each report from its symptom rows. A `partial` report has both cleared and open symptoms. `unverified` means there was no unique matching observation; it is distinct from a failed retest. The helper reads observations, not candidate programs; the tests compute their observations from in-memory fixture data.

| Review | Original observation | Consolidated replay |
| --- | --- | --- |
| Normalization matrix | Reports A and B share a normalization defect. A normalization pass clears their two label symptoms; a failed filter check leaves B partial. | A single root pass carries only to symptoms linked to that root. Old-candidate and wrong-fixture filter observations do not clear B's independently unverified symptom. |
| Shared parser | One frozen fixture checks parsing two tray tokens and clears two linked symptom entries. B turns from partial to cleared only after its filter gets a separate pass. | Uses the same root-to-symptom rules as the normalization matrix, with a distinct parser observation. |
| Candidate comparison | Both toy patches rerun the same fixture and keep separate candidate pins; only the second fixes the filter. The first stays partial. | The comparator cannot borrow evidence from another candidate. |

## Compound report packet retest

Reuse `correctionMatrix` from the [candidate and fixture bound retest](#candidate-and-fixture-bound-root-retests). In the kite packet, the `label` root clears symptom `a` on report `one` and symptom `b` on `compound`. The only `filter` pass refers to an old candidate, so symptom `c` on `compound` and symptom `d` on `three` remain open; that stale record is not a current failure. The three reports are `cleared`, `partial`, and `open`, respectively.
