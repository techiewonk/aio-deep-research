# Offline figure handoffs

From the checkout root, run `node --test test/research-figure-planning/scripts/check-offline-figure-handoffs.test.mjs`. The companion module exports pure functions for small, trusted local records. It does not open files, consult services, render, compile, write to reviewed work, or submit a deliverable. Use `digest` for raw byte pins. Where a record digest is required, use `digest(JSON.stringify(record))` with the same field order on both sides.

## Reconstruction and intended-size comparison

1. Pin the reference and any editable draft independently as `{ bytes, sha256 }`. For a small label repair, pass `rebuildLabels` the reference, a pinned JSON array of `{ id, sourceRegion, text, referenceText?, ambiguous? }`, and corrections of the form `{ id, from, to }`. Text and coordinates are not recovered from the reference: the caller supplies a local transcription and source regions. The function emits plain SVG text with generic serif font, not a vector reconstruction of the original geometry. Omitting the draft returns unchanged reference bytes, not an editable rebuild.
2. For `reconstructionReceipt`, supply the complete editable label inventory and mapping, exact reference, editable and page files, and the intended scale. Only use observations from those revisions. The proof record needs `referenceSha256`, `sourceSha256` (editable), `pageSha256`, `scale`, `geometryMatches`, `edgesMatch`, and a `labels` map of `{ text, font, clipped }` observations. Missing or stale proof is not tested. An ambiguous glyph stays open even when the observed page matches the provisional transcription.
3. Before delivery, independently compile and inspect the exact page at its intended size, including clipping and font substitution. The fixture only checks supplied observations; a clean receipt is not evidence of a render. For existing intended-size review practice, see the figure-audit skill.

## Survey timeline and briefs

Pass `surveyVisuals` distinct notes with `key`, `milestone` and optional integer `year`, and at least two briefs with `id`, `question`, and `citationKeys`. It returns chronologically sorted dated rows, a separate unknown-date list, and citation-validated briefs. Pass existing work as the third argument to block replacement. The function returns an in-memory scaffold only; if persisting it, use an exclusive create where an existing file must be preserved. Unknown years must be resolved against the actual source, not guessed.

## Conference materials

- Poster: supply the integer percentage allocation for question, result and caveat, intended `scale`, and `walkBy` and `explanation` records (`seconds`, `result`, `script`). The result gets the largest share and remains verbatim in both scripts. Optional `posterReview` proof binds the plan digest, master bytes, PDF bytes and scale to `caveatClipped` and `axisReadable`. Missing or stale proof leaves layout untested. Use the [poster trim and credit proof](poster-trim-and-credit-proof.md) separately for physical trim, credit and font checks. Time the scripts and inspect the exact poster independently.
- Talk: `conferenceOutline` takes pinned JSON paper bytes containing `question`, `method`, `result`, and `caveat`; it returns a four-slide, 600-second outline with notes. `reviewConferenceOutline` checks it against that fixed paper and an export record with `outlineSha256` and `pdfSha256`. A matching record establishes byte identity, not that the PDF was correctly generated from the outline. Assemble the deck, inspect both delivered formats, and rehearse separately.

### Draft from a fixed study

Pass `draftConferenceHandoff` pinned JSON bytes (`{ bytes, sha256 }`) after identifying the accepted study revision. The record needs a plain-language `question`, exactly two `findings` (`label`, numeric `value`, `unit`, `locator`), a `nullFinding` (`text`, `locator`), and a `limitation`. Check each locator against the held results before using real study material. Write the input labels and qualifications for the intended audience: the helper preserves them rather than paraphrasing or evaluating support.

The five-minute outline allocates 45 seconds to the question, 165 to the results, and 90 to the null and limitation. The poster skeleton and plain-language draft carry both numbers with their source locators, the null with its locator, and the limitation. Each draft carries the study digest and is marked local and unapproved for release. The allocation is a plan, not an observed rehearsal. Recheck the trace and release status after any edit.

Hash the exact JSON bytes that will be parsed, not a reserialized record. The two finding locators must be distinct, the numeric values finite, and the required text fields nonblank. The companion works offline: it does not read external sources, render a poster, record a real review, or approve a release. This projection is separate from the four-slide, ten-minute outline above.

## Manuscript figure order

Pass `previewSequence` a fixed inventory of figures with stable panel IDs and text fixture bytes, references with `locator` and `panelId`, missing-analysis IDs, and a proposed order. The opening figure needs a source locator. This helper checks its presence; it does not decide whether the evidence is strong. To omit a byte-identical panel, first obtain an explicit editorial decision, then record `action: 'remove-redundant'`, `panelId`, `duplicateOf`, `reason` and the preview's `sourceSha256`. The retained duplicate becomes the reference target. Compare the revised figure records and panel bytes independently of their new numbering. `sequenceRereview` takes a matching preview digest and observed omitted panel IDs; it carries missing analyses forward as open. A preview does not modify the manuscript, authenticate a decision, or perform a human re-review.
