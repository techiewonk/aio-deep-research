# Revision-bound slice evidence

Separate **declared ownership**, **evidence for the current revision**, and **final review**. A graph can name the slice that owns a requirement without proving that a check passed. Two passing slices can coexist with an unowned requirement and a failed final review.

## Input and result

Use the companion `scripts/check-revision-bound-slice-evidence.mjs` as a library for bounded local records. It has no command dispatch or file access. Supply plan and receipt bytes and their SHA-256 pins separately; obtain the expected plan pin independently of the receipts. Do not replace an expected pin with a hash of the bytes being reviewed. Version 1 accepts compact UTF-8 `JSON.stringify` output (no BOM, formatting whitespace, duplicate keys, or trailing newline), up to 16 KiB per record and 32 rows per list.

- The plan lists `requirements` (`id`, owning `slice` or `null`) and `slices` (`id`, `owner`, `revision`, `subjectSha256`, `check`).
- The receipt record lists `receipts` (`id`, `slice`, `revision`, `subjectSha256`, `check`, `outcome`). A failed check does not cover a requirement. A superseded receipt is listed as stale; a current-revision receipt with a different check or subject is listed as mismatched. Neither counts toward coverage. Multiple matching receipts for a slice are ambiguous and rejected.
- `reconcileSliceEvidence` reports each requirement as `unowned`, `unverified`, or `covered`, with its named owner and current passing receipt where applicable. Compare its rows with the delivery graph's declaration-only coverage. Neither report grants approval.

## Synthetic verification cases

In the common fixture, `r-import` and `r-validate` are covered by Mia's import slice and Ren's validation slice. `r-export` has no owning slice. The old import smoke pass is visible but cannot replace the current pass, even when the current receipt is removed.

| Separate check | Expected observation |
| --- | --- |
| README command | The three-module inventory marks only import and validation current. The retired command appears at `README.md:2`; commands are inspected as text, never run. |
| Changed interface | The pinned plan replaces `read_v1` with `read_v2`. Stale references at `notebook.txt:2` and `runbook.md:3` yield an upstream review proposal, not approval. |
| Unit decision and downstream adoption | Missing or mis-scoped units hold normalization. After an exact `ms` decision, final review still blocks if the summary emits `s` at `summary.txt:2`. |
| Aggregation | Unequal groups produce a pooled mean of `5` and a mean-of-means of `4`. The first summary slice needs both its scoped decision and the linked counterexample for the same revision and input. |
| Spine and final omission | The two-row input-to-result smoke check runs first. The plain-text renderer waits for the exact unit decision. The final sweep reads the generated text and catches the missing label at `report.txt:2`. |

Reference and unit checks read only the fixture's explicit tags and measurement lines. They are not general Markdown, notebook, or visualization validators. The fixtures demonstrate evidence checks, not upstream execution, receipt authentication, dispatch, source closure, adoption, or release authorization.
