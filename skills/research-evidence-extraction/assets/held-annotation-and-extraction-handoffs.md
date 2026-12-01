# Replay held annotation and extraction handoffs

Use the [local helpers](../scripts/check-held-annotation-and-extraction-handoffs.mjs) on permitted, already held records. They return data without opening a vault, fetching a source, or writing files. Run the fictional fixtures from the repository root in a source checkout:

```sh
node --test test/research-evidence-extraction/reading-note-and-transcript-attribution.test.mjs
```

## Annotation handoffs

- `refreshBibliography(entries, heldNotes)` takes an inventory keyed by `citationKey`. Each entry declares `status` (`current` or `superseded`) and `backlinks` (destination citation keys). For a new current entry, supply `noteId`, `itemKey`, and the held document's `pdfSha256`. The result contains local Markdown note records and a separate backlink inventory. Retained Markdown is returned byte-for-byte; a superseded entry cannot create a new note. Supply a superseded entry explicitly to distinguish it from an unknown destination. The checker does not infer links from researcher prose or test whether a native app can open them.
- The [held-note codec](../scripts/check-reading-note-and-transcript-attribution.mjs) already provides `renderNote`, `readNote`, and `refreshNote`. Use those for a local UTF-8 round trip and an ordinary reimport against the same document pin. Generated annotations and the manual synthesis block remain separate. A move retains the old anchor as `superseded` alongside the new physical and printed page locators.
- `applyAnnotationSuccessor(markdown, input)` is for one already-held annotation on the same document pin. Supply `itemKey`, `pdfSha256`, a single `annotation` in the codec's import shape (`key`, `annotationText`, zero-based `pageIndex`, `annotationPageLabel`), `previousRevision`, `revision`, and `tags`. The held annotation must name `previousRevision` as its current `revision`. A successor appends the old revision ID to `priorRevisions`, updates the generated record, and does not alter the manual block or other annotations. It rejects a stale predecessor or missing locator. Revision IDs are caller-supplied pointers, not fetched snapshots.
- `reconcileReadingExports(exports)` takes snapshots with `id`, `revision`, and `rows` containing `rowId`, `noteId`, `locator`, and optional `sourceId`. It groups by note ID and retains each observation and its export lineage. A missing source ID remains unresolved even if another observation of the same note names a source. A supplied source ID is recorded, not verified.

## Transcription and extraction checks

- `checkTranscription(image, proposal, reference)` binds the proposal and separately supplied reference to the same held image bytes by `imageSha256`. Supply the same line IDs in both; the proposal also supplies `[x, y, width, height]` boxes. Use `text: null` on both sides for unreadable lines rather than a transcription guess. The correction log compares the original proposal against the reference; the word error rate is the sum of per-line word edit distances divided by the number of scored reference words. Tokens are whitespace-separated and compared literally. Unreadable lines are counted separately; with no scored words the rate is `null`, not zero. The invented SVG fixture has an authored line and an opaque region with no hidden text. No renderer, OCR, or human visual check was run. The result describes a comparison against supplied text and locations, not verified image content.
- `checkStudyCoverage(reports, rows)` compares normalized extraction rows with supplied screening decisions. Each report has `reportId` and `decision` (`include` or `exclude`); an included report requires a `studyId`. Each extraction row names its `studyId`. Included report IDs fold into distinct expected study IDs, and excluded reports add none. Missing, unexpected, or duplicate study rows block coverage. `ids-matched` means only that normalized rows match the expected study IDs; it does not validate field values, finish extraction, or authorize handoff.

## Fixture observations

| Criterion prefix | Original observation | Consolidated observation |
| --- | --- | --- |
| `698c94cc` | Two note records, one dangling backlink, and unchanged manual cross-reference on refresh. | Only one held annotation moves; its prior page is superseded. |
| `f845b722` | UTF-8 local round trip preserves two links and the synthesis. | After round trip, one correction keeps the note ID, manual bytes, and untouched annotation. |
| `f4e09592` | A local worklist retains both export observations and does not fill a missing source ID. | Reversing the inputs preserves both locators and the unresolved observation. |
| `91c52238` | Invented page fixture records a boxed correction, a boxed unreadable line, and 1 error per 3 scored words. | The full fixture retains the correction; a wholly unreadable subset gives no rate and rejects guessed text. |
| `c7374949` | JSON and TSV fixtures normalize to the same missing study and blocked coverage. | Duplicate and excluded IDs cannot fill the missing row; supplying it gives an ID match. |
| `37c973f3` | One stable backlink remains resolved and the archived destination is flagged without editing either note. | The targeted annotation update leaves the archive and manual prose intact. |
| `4b9dae55` | A successor changes annotation text and tags, retains its predecessor ID, and rejects a stale predecessor. | Only the selected annotation changes; its old page is superseded. |
| `67f9a5d9` | Importing the full set twice makes no duplicates; the revision changes only one annotation and locator. | A targeted replay preserves note ID and manual bytes and does not duplicate the superseded anchor. |
