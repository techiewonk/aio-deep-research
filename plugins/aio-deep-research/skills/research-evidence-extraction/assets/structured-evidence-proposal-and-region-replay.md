# Replay structured evidence checks

From the repository root, run `node --test test/research-evidence-extraction/scripts/check-bioc-byte-spans.test.mjs`. The tests include the fictional inputs and call the [local replay helper](../scripts/check-structured-evidence-receipts.mjs) directly. Filter on `F-265` or `F-b76` with Node's `--test-name-pattern` option. Original and consolidated checks have separate test names.

## Proposals and document structure

- Pass `inspectProposal` a JSON proposal (`field`, numeric `value`, `unit`, optional `condition`, and `locator`) and the held text (`id`, `text`). A locator names the source and its UTF-8 SHA-256; `start` and `end` are zero-based Unicode code-point offsets, end exclusive. The replay only verifies a whole literal line in the fixture's `field: value unit.` or `field: value unit at condition.` format. Malformed JSON, invalid field types, missing units and unsupported assertions have separate states. This is not an entailment or general schema check.
- Pass `replayProposals` up to two eligible attempts in order; if the array contains more, it ignores all entries after the second. A syntactically repaired but unsupported retry does not become evidence.
- Pass `checkpointStructure` ordered, pre-labelled sections and a split index. Serialize the checkpoint; pass it with the same sections to `resumeStructure`. The pin binds the serialized section array. Resume verifies the pin and pre-split locators before linking typed `reference`, `caption` and `table` elements by ID. Locators identify section, ID, element kind and a span within the element. A caption is not a table: `caption-only` leaves the reference unresolved.

## Regions, section offsets and comparison cells

- `inspectRegions` checks the synthetic image's bytes against a manifest pin and returns the supplied region ID and `[x, y, width, height]` box with each transcription. It compares pre-supplied strings for missing Unicode minus signs and numeric subscripts. The `?` in the first region denotes a blurred word pending visual review; a separate unchanged region is retained. This replay does not render the SVG, perform OCR, or provide a review decision.
- `mapBioCSpan` operates on a local synthetic BioC JSON document. It checks `document.id` against the requested PMID label and requires a single matching `infons.section_type`. In this fixture, passage offsets and requested absolute intervals are UTF-8 byte offsets; the returned locator also records section-relative Unicode code-point offsets. A missing section or a byte position inside a character stays unresolved. This does not establish provider availability or a universal BioC offset convention.
- `compareField` compares the specified field across documents using their supplied proposal lists. A sole matched candidate keeps its source locator; an ambiguous cell keeps candidate locators but no selected value. An empty candidate input yields a null `not-found` cell for this replay, not a negative finding about the underlying document. Reviewer states are for handoff and do not represent completed human review.

The helper accepts only the declared fixture shapes for these checks. No model, provider, live data, native file parser or permission decision is part of this replay.
