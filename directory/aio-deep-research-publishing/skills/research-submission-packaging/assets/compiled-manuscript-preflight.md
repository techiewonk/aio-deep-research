# Replay a compiled-manuscript preflight

This fictional exercise separates active manuscript mechanics, bibliography and metadata checks, and review items that need the source owner. It neither reviews the merits of the work nor authorizes changes or release.

From the skill directory, with local Node.js, run:

```sh
node scripts/check-compiled-manuscript-preflight.mjs
```

The script reads only the fixed fixture embedded in it. Its JSON report includes SHA-256 digests of the UTF-8 fixture bytes, one-based file/line/column locators, and the paths by which a citation site was reached. It writes nothing. The fixture covers literal TeX `\input` and `\cite` syntax, Quarto include shortcodes and single-key bracket citations, line-local comments, and one-line BibTeX entry headers. It does not interpret macros, conditionals, verbatim, arbitrary Markdown, or a compiler's dependency list. Do not treat it as a complete audit of another manuscript.

## Read the findings by scope

- **Active TeX mechanics.** `main.tex` reaches the same citation site in `shared.tex` through `left.tex` and `right.tex`. Report `lostnote` once, retaining both routes. The commented citation and the inactive appendix's undefined citation and reference do not enter the TeX defect list. `orphan` is unused; report its bibliography location separately.
- **Exact key reconciliation.** The active Quarto include adds an exact `wick` use, an unresolved `ambers` with a one-edit suggestion `amber`, and a malformed `bad!key`. A suggestion does not resolve a citation. Keep distinct locators for missing, unused, malformed, and near-match evidence. Count distinct valid cited keys, distinct source sites, and path-expanded occurrences separately. `slate` has two exact bibliography definitions; report both locations, not a unique match.
- **Scoped metadata review.** Compare the four keys cited in `metadata.tex` with the separate fictional audit and comparison records. `atlas` is absent from the audit, the `slate` title disagrees, and the `wick` year is missing. Each blocks this scoped metadata check. The comparison record models an independent source; it is not external verification.
- **Owner review.** The prose value `0.125` and table value `0.152` have different source locators. The declared `site` adjustment is absent from the model formula. Route these to their owners in separate review lanes; do not execute the model or change values, code, or claims.

## Gate the current recorded build

Use the bundled `scripts/check-manuscript-build.mjs` protocol described in the skill. Bind the exact source files through the input manifest, and retain the log, render and independently pinned review. For the recorded exercise, seed an undefined `lostnote` citation and an overfull-box warning; rejecting the overflow and recording the unresolved citation keeps the build check blocked even when the transcript declares exit zero. A correction that leaves either diagnostic still blocks. Replaying an old log or substituting an old render is not a retest. Only a current source manifest, matching log and render, and a fresh review without either finding clear this **recorded build check**. Keep earlier evidence unchanged.

The log and opaque render in this exercise are synthetic records, not compiler or PDF observations. A clear recorded build check does not clear the separate structural, metadata or owner-review items, validate venue requirements, establish novelty or scientific support, or authorize release.
