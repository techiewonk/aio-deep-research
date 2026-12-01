# Static citation review for held revisions

Run the shared fictional fixture from the checkout root with `node --test test/research-citation-verification/static-revision-citation-review.test.mjs`. This is a local replay of recorded decisions, not a sign-off. No compiler, provider, or external lookup is used.

## Reconcile citation occurrences

Use `auditStaticCitations` from `skills/research-citation-verification/scripts/check-static-revision-citation-review.mjs`. Supply held UTF-8 `Buffer`s (at most 64 KiB each) for `tex` and `bibliography`. This is for normalized excerpts: ordinary text with literal `\cite{key1, key2}` markers and optionally a whole-line `\caption{…}` wrapper; no TeX comments, preamble, other macros, or includes. The existing owner worklist validates the distinct single-line BibTeX records. Unsupported syntax calls for a different review, not a clean bill of health.

- Read every key occurrence separately, with a 1-based line and UTF-16 column at the key. Missing keys are occurrence-specific; orphan entries are listed once per bibliography key unused in the supplied TeX excerpt. Do not infer whole-manuscript coverage from the excerpt.
- If reviewing parallel Markdown, supply `markdown` and explicit `pairs` (`{ markdownLine, texLine }`, one-to-one). Normalize to plain single-sentence lines with standalone `[@key]` markers. The helper compares key multisets only for the paired lines; it neither aligns drafts nor judges sentence equivalence. Review every intended pair on the current revisions. A relocated citation can create mismatches at both the old and new lines.
- Supply a separate `claimReview` (`{ draftSha256, rows: [{ line, sentence }] }`) for lines already identified as factual assertions. A row must quote the complete exact line. An annotated line with no marker is reported separately from missing/orphaned keys and mismatches. An unannotated sentence is unassessed; a marker is not support. Apply no citation quota.

## Review, then propose

`reviewRecordedRepair` compares an `approval` (`{ draftSha256, bibliographySha256, finding, recordId }`) to fresh structural findings. `finding` must identify the exact code, occurrence or bibliography ID, and reference. An earlier record never clears the current finding: a digest change calls for rechecking, and even a current approval does not apply a repair or prove reviewer authority.

For a proposed Markdown replacement or its passage evidence, follow the [occurrence receipt procedure](held-citation-occurrence-receipts-and-source-chains.md#occurrence-receipt). That procedure is separate from the TeX structural repair check above.

## Import recorded identity status without regenerating references

`importIdentityDecision` takes the held `bibliography`, a `sidecar` (`{ bibliographySha256, rows: [{ key, status }] }`), and one held `decision` (`{ bibliographySha256, key, from, to, recordId }`). Supply one row per key: `checked`, `ambiguous`, or `offline`. A recorded decision can move the named `ambiguous` or `offline` row to `checked` when the digest and prior state match. The returned sidecar preserves the other rows and the bibliography digest; the function does not write bibliography bytes. `checked` imports a recorded identity outcome, not proof of identity or passage support.

## Scope left open

The replay uses only fictional normalized text, not an authorized PDF with an unreadable page. PDF occurrence extraction and incomplete page coverage remain untested. A native review would need the exact authorized PDF, page-level extraction and coverage evidence, and separate structural and semantic dispositions for inspected occurrences. The replay does not establish actual human approval or actual identity verification.
