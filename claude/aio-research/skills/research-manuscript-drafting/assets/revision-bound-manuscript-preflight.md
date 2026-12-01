# Rehearse revision-bound manuscript handoffs

From the repository checkout root, run:

```sh
node --test test/research-manuscript-drafting/scripts/check-revision-bound-manuscript-preflight.test.mjs
```

All examples are fictional. The helpers process in-memory inputs only and do not read paths, run a build or search, or authenticate a review. Use the outputs to route findings, not as approval to release a manuscript.

## Preflight a venue template change

Supply the selected profile's literal class name and held figure-name inventory. On the restricted fixture syntax (one unadorned `\documentclass{...}` or `\includegraphics{...}` directive per line), the preflight ties mismatches to the source digest and line. The corrected candidate has no findings against that inventory. The check does not resolve actual TeX dependencies, verify an installed class, validate the venue's live checklist, or inspect a figure or PDF.

The build observation remains **open**. If a build is separately authorized, preserve the exact corrected source revision, class bytes, build log and newly generated PDF; record their SHA-256 digests together and confirm the output belongs to that run. Do not use the static result or a prior PDF as a build receipt.

## Assemble pinned H3 sections in outline order

1. Retain an independently approved ordered manifest of section IDs, exact UTF-8 section digests, allowed citation keys and optional `includeTransition: true`. Do not regenerate pins from whatever text happens to be delivered.
2. Supply each section as a distinct `{id, text}` record. In the exercise the first line is an H3; `Comparison: ` and `Limitation: ` mark one line each. Use `[@key]` citations scoped to that section: two distinct allowed keys for comparison and at least one for limitation. Cite the exact evidence that supports the text, not merely two sources to satisfy the count. The test's paper and felt counts refer to the same fictional tray.
3. Resolve assembly findings (missing, excess, duplicate or stale sections), evidence findings (sparse claims or out-of-scope citations), and editing findings (such as `{{...}}`, `TODO` or `TBD` template markers) separately. A `reviewed` label clears none of these. Any changed section bytes require an updated pin and independent review. The helper withholds all draft output while any finding remains.
4. In this fixture the internal table is a single `Internal table: ` line and a transition is a single `Transition: ` line. Always omit the internal table; keep the transition only if opted in. On a clean assembly, role tags are removed and text is joined in outline order. The helper does not parse general Markdown, determine entailment or independently identify all boilerplate.

## Review a venue's concision request

Pin the source digest and declare the exact removable filler prefix and exact subgroup clause. Compare aligned source and candidate lines. An exact filler-only deletion passes this literal check; replacing `associated with` with `caused` and removing the subgroup limit are separate findings with line locators and both revision digests. Other changed lines are unclassified, not silently accepted. Perform a separate meaning and scope review before taking any edit into the manuscript.

## Draft the search Methods from a recorded execution ledger

Keep the planned database names and the dated execution ledger as separate pinned JSON texts. In the ledger, distinguish `executed` with a date from `not-run` with a null date; an absent row stays `unrecorded`, not `not-run` or a zero-result search. Render only the recorded executed searches as performed. Keep every omission alongside its plan pointer and, where available, its ledger pointer. Record each eligibility deviation with its date, before/after text and exact ledger pointer. The fixture checks the crosswalk against exact input digests; it does not corroborate the ledger or draft screening, appraisal or pooling methods.
