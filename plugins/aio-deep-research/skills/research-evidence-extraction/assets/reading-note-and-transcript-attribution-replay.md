# Held notes, transcript citations, and annotation handoff

Use `../scripts/check-reading-note-and-transcript-attribution.mjs` as a local ES module. It transforms bounded records supplied by the caller and does not fetch sources or write files.

## Find source-linked notes

Pass `buildNoteIndex(papers, notes)` a paper registry with stable `id` and `verifiedAliases: [{ kind, value }]`. Declare only previously checked DOI or repository aliases. DOI prefixes and case are normalized; repository identifiers are case-sensitive. An alias claimed by two paper IDs is rejected. The index does not independently verify source identity.

Each note has `id`, `reference: { kind, value }`, `text`, `tags`, `population`, and optionally `supersededBy` naming a current replacement for the same paper and population. `lookup({ tag, population, reference })` combines the supplied filters and returns current records only. `duplicateOf` points to the first current note in input order with identical text under the same paper ID; a duplicate remains visible, and similar text is not treated as exact. `history()` retains the obsolete rows and their explicit replacement links.

## Attribute selected transcript claims

Pass `attributeTranscript(turns, selections, evidence)` explicit transcript turns (`id`, `time` in `HH:MM:SS.mmm`, `speaker`, `text`) and selected verbatim claims (`turnId`, `quote`, optional `evidenceId`). Quotes must identify a unique span in the named turn. Each result keeps the original turn time, speaker and quote, plus the UTF-16 offset into the turn. Time is the supplied turn timestamp, not a separately inferred word timestamp. Evidence records are held locators (`id`, `sha256`, `locator`). No evidence ID yields `unverified`; a resolved ID yields `evidence-linked`, which records lineage, not factual verification. This does not discover claims or transcribe audio.

## Refresh the generated portion of a reading note

`renderNote({ noteId, citationKey, itemKey, pdfSha256, annotations, manual })` creates portable v1 UTF-8 Markdown. An HTML comment holds stable identity metadata, a fenced JSON block holds generated annotations, and the researcher edits only the Markdown after the block. `readNote(markdown)` reverses this encoding without normalizing the manual text. Preserve the generated delimiters and do not normalize line endings when reading or saving the note.

Pass `refreshNote(markdown, item)` a held Zotero-shaped object with matching `key` and `pdfSha256`, plus `annotations` containing `key`, `annotationText`, zero-based `pageIndex` and `annotationPageLabel`. The output keeps the note ID, citation key, and manual suffix. Annotation keys update existing rows in place. A corrected locator records its previous anchor as `superseded`. The current anchor retains the one-based physical page and separate printed label. Page links use `./pdf/<sha256>.pdf#page=<physical-page>`; place the exact held PDF at the content-addressed path when packaging a note. The helper constructs links; it does not read PDFs or attest that a file is present. Missing page data is reported as `missing-page-anchor` and does not overwrite or certify a prior held locator. Keep the diagnostic with the import if the source needs follow-up. Replaying the same correction does not add an annotation or history row. Use a separate note/review for a different PDF pin.

The fixture checks local export and reimport only. It does not exercise native Zotero, Obsidian, or PDF viewers, or grant permission to acquire or disclose sources.

## Bibliography backlinks and export observations

Keep an inventory keyed by `citationKey` with `current` or `superseded` status and declared backlink destinations. A new current entry supplies `noteId`, `itemKey` and the held PDF pin. Superseded entries cannot create new notes; distinguish an explicitly superseded destination from an unknown one. Return retained Markdown byte-for-byte and backlinks as a separate inventory, not links inferred from prose.

For a targeted annotation successor, reuse the [held-note codec](#refresh-the-generated-portion-of-a-reading-note) and its import shape. Require the same item and PDF pin, one annotation and its locator, `previousRevision`, `revision`, and `tags`. Reject a stale predecessor or missing locator. Update only that generated annotation; retain prior revisions and the superseded anchor, and leave the manual UTF-8 suffix and other annotations unchanged.

Group export worklist rows by `noteId` but retain each export's `id`, `revision`, `rowId`, and locator. An optional source ID is recorded, not verified. A missing source ID in one observation stays unresolved even if another export identifies a source. The local round trip, targeted refresh, and worklist do not establish native vault or application behavior.
