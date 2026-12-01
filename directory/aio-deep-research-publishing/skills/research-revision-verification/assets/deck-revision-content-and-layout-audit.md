# Deck revision content and layout audit

Use `auditDeckRevision({ prior, candidate, sources, layout, intendedView })` from the [grouped revision checker](../scripts/check-frozen-campaign-and-deck-revision.mjs). One call joins the records by deck revision and stable slide ID, but returns content and preservation findings separately from layout declarations.

## Compare content and slide projections

Supply distinct, independently obtained `sha256` pins for the prior and candidate decks, each with an `aspect` (`16:9` or `4:3`) and ordered `slides`. Each slide has a stable `id`, one-based `number`, and arrays for `defines` (comparator IDs), `claims`, `notes`, `citations`, and `evidenceIds`. Claim rows and expected source rows share `id`, `sourceId`, `revisionSha256`, `locator`, `framing` (`association` or `causal`), `estimate`, `estimand`, and `comparator`. Supply the exact paper revision and locator for the expected source row. Enter the estimate as a decimal string already rounded according to the source record; the checker compares displayed strings and does not infer a rounding policy.

Review `contentFindings` at the current deck pin, stable slide ID and number, and figure evidence IDs. Compare the declared and expected source anchors; a missing expected record has no expected anchor. A comparator first defined on a later slide is flagged; the projection cannot tell which element comes first on the same slide. Review `preservationFindings` for added or removed slides and for changed numbers, definitions, claims, notes, citations, or evidence IDs on matching stable slides. Either kind of finding makes `layoutOnly` `blocked`; without either, `layoutOnly` is still `unverified`. This comparison does not extract projections or check them against the pinned bytes.

## Match layout declarations at the intended view

Supply `intendedView` as pixel `width` and `height` at the candidate deck's aspect ratio. Each layout record has `id`, `deckSha256`, `slideId`, `number`, `scene`, `issue`, `verdict` (`issue-declared` or `clear-declared`), `view` (`width` and `height`), and `evidenceSha256`. For a prior issue at the intended view, match a candidate declaration on the same finding ID, slide ID, scene, and issue. Use the exact candidate deck pin, current slide number, intended view, and an evidence pin different from the prior one.

Read `layoutReplay` for the matched declarations: a matching clear is `correction-declared`, a matching issue stays `issue-declared`, and no matching recheck is `missing-matching-recheck`. Each has `observationStatus: open`. Check `candidateLayoutDeclarations` for current declarations (including new issues) and `disregardedLayoutDeclarations` for entries that do not match either projection and intended view, including stale revisions and wrong views. A declared clear does not override content or preservation findings.

## Observe before closing

Observe the exact viewing copies at the intended size and retain the slide or scene and revision-bound observation evidence. The checker runs on supplied records only: it does not inspect native PPTX files, render slides, perform an accessibility review, substitute for human review, or verify scientific support.

See the [fictional deck replay](frozen-campaign-and-deck-revision.md#deck-audit-keep-content-and-layout-separate) for the shared checkout test and its declaration controls. The [independent review worklist check](verified-fragment-fixtures.md#independent-byte-bound-closure) is a separate route, not proof of a rendered correction.
