# Trace planned displays and opening promises

Use this check when the outline names displays from a held results snapshot and the opening promises something a later section must deliver. Keep the original plan and trace alongside the assembled draft. A table can match the held bytes and still be obsolete. A section can meet its word allocation and still leave a promise unanswered.

## Before drafting

From the manuscript-drafting bundle, run:

```text
node scripts/check-outline-display-and-promise-trace.mjs TRACE PLAN CLAIMS SOURCE REVIEW
```

Use the existing manuscript plan, its claim and source snapshots, and its separate plan-review record. Include the proposed opening in `CLAIMS` as well as the claim wording. Pass explicit local UTF-8 files from a trusted, quiescent directory. The checker rejects nonregular files and final-component links and reads at most 256 KiB per input. A span is `{ "start": ..., "end": ..., "sha256": "..." }`, with zero-based, end-exclusive byte offsets and the lowercase SHA-256 of that exact UTF-8 slice. Whole-file pins include all bytes, including line endings.

`TRACE` is JSON with `kind: "outline-display-and-promise-trace"`, `schemaVersion: 1`, `manuscriptPlanSha256` (the exact plan file digest), and these fields:

- `artifacts`: up to 64 rows, each `{ id, status, span }`. Use distinct IDs and nonoverlapping `SOURCE` spans. A reviewer classifies each held artifact as `current` or `obsolete`; a hash does not prove which version should be used.
- `displayBindings`: exactly one `{ displayId, artifactId }` per planned display. A sourced display must use the identical span of a named current artifact; leave `artifactId: null` on a proposed display without evidence. A proposed display still blocks readiness. Keep its owner and proposed placement in the base plan.
- `opening`: the span of the opening in `CLAIMS`.
- `promises`: 1–48 rows, each `{ id, openingSpan, sectionId, owner, artifactId, answer, notation }`. Use a distinct ID and nonoverlapping `CLAIMS` span inside `opening` for each promise. Name its destination section, responsible owner and current supporting artifact. Use `null` for any missing section, owner or artifact; the checker reports the gap rather than treating it as done. `answer` is a literal expected prose line without the notation suffix, and must be distinct within its section. Use `notation: null` if there is no protected symbol; otherwise record the exact literal symbol or expression. These fields are single lines without backticks, control characters or leading or trailing whitespace.

Exit 0 (`outline-ready`) means the pins and declared mappings reconcile, no blocker remains from the base plan and the recorded approval matches the plan digest. Review the opening and the artifact inventory independently for omitted promises and wrong classifications. Have the reviewer retain the verified `traceSha256` independently before drafting; a generated digest is not a review decision. Exit 1 (`not-ready`) gives findings, with unresolved claims, owners and proposed exhibits retained. Exit 2 means the inputs could not be checked. An outline-only run has `assembledSha256: null`; the assembly check was not run.

## After assembly

```text
node scripts/check-outline-display-and-promise-trace.mjs TRACE PLAN CLAIMS SOURCE REVIEW ASSEMBLED REVIEWED_TRACE_SHA256
```

Supply the independently retained trace digest, not a digest regenerated after seeing the draft. `ASSEMBLED` is the exact UTF-8 prose in a bounded plain-text form: `## section-id` starts a section, each section can appear once, nonblank prose must be under a known heading, and fenced blocks are not allowed. Use one line per checked response as it appears in the assembled prose. A protected notation is a final space and a single backtick-quoted token on that line. For example:

```text
## comparison
We compared red and blue bins using the same tile-count rule.

## estimate
The red bin had two more tiles. `Δn`
```

An answer in a different section does not fulfill the promise. A missing or changed notation suffix on an otherwise matching line is a drift finding. Two candidate lines for one promise are ambiguous. The checker recognizes exact answer lines, not paraphrases; review a changed answer against the original plan rather than editing the frozen trace just to get a pass. Do not paste a report or select only the matching paragraphs in place of the assembled prose. `assembly-trace-matched` only describes the declared checks on the returned plan, trace and assembly digests. It does not assess the scientific meaning of prose, verify a result, prove completeness or authenticate the reviewer.

## Synthetic cases

Two current tile-count outputs can be placed while a held but withdrawn table is rejected. In separate comparison and estimate sections, moving the comparison answer to the estimate section leaves the former unanswered; replacing `Δn` with `Δm` is a second finding. A different opening promises a negative case and replication instructions; an absent owner or missing supporting bytes blocks it. Under a fitting word cap, neither a disputed claim nor a proposed exhibit is resolved by recording a plan approval. In a source checkout, run `node --test test/research-manuscript-drafting/outline-display-and-promise-trace.test.mjs` for these fixtures.

Build and rendered-document checks belong in submission packaging. This outline check does not run a compiler, render a display, inspect a PDF or prepare or release a submission.
