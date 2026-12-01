# Scoped reference intake and numeric citation checks

Use the [offline preview module](../scripts/check-scoped-reference-intake-and-numeric-citation-proof.mjs) with normalized, already-held records from one library. It returns a review receipt without writing to a library or transferring text. The source-checkout Node fixture uses fictional records and separate original and consolidated checks for each fragment.

## Replay a recorded window

- Supply `held: { revision, items, attachments? }`, `recorded: { previousRevision, throughRevision, batches }`, and `scope: { collections, noteIds }` to `previewIntake`. Each batch has a contiguous integer `revision` and `items`; each item has an `id`, exact `edition`, `title`, and `collections`, with optional `catalogId`, `notes`, and attachment metadata. A revision represents a captured batch in this format, not a provider's revision scheme.
- Check `appliedThrough` before interpreting the receipt. A mismatched base applies nothing; a skipped revision stops replay at the last contiguous batch. An omitted final batch also reports `partial`. Changed item identity or title produces both versions in an `item-conflict` finding; the incoming conflicting row does not replace the incumbent. Memberships are unioned within scope. Absence never proposes deletion, and the notes list contains observations from the captured window, not a replacement notes inventory.
- A note or annotation needs its own in-scope collection on the recorded item, an allowed ID, and a matching edition. Its optional `pin` contains `attachmentId`, `sha256`, and `locator`. Resolution compares the pin to one held inventory entry for the exact item, edition and attachment ID. A missing digest or nonmatching inventory leaves the link unresolved. A digest match compares supplied values; it does not read or verify PDF bytes.
- Restricted attachment metadata produces a `blocked-text-transfer` finding. The receipt includes only projected citation metadata and allowlisted note lineage; no attachment or note text is transferred. The supplied scope is an input to the fixture, not an authorization decision made by the module.
- To review a tag or attachment-link change, call `previewFieldDeltas` with `before` and `proposed` arrays for `tags` and `attachmentLinks`. The receipt shows both values for changed fields. A tag change is reviewable; any changed attachment-link array blocks the batch. Neither outcome commits an edit.

## Verify numbered citations after reordering

Pass the local rule ID `vancouver-first-use@1`, paragraphs in manuscript order with explicit citation keys and displayed numbers, and the held reference-list keys to `verifyFirstUse`. Preserve keys when moving paragraphs so the checker can distinguish a stale label from a missing reference. For example, moving `ruler [2]` ahead of `tile [1]` expects ruler `1` and tile `2`. If the bibliography only lists `tile`, the receipt identifies both stale numbers and missing `ruler`. This compares structured citations against a pinned first-use rule; it does not parse manuscript prose, render CSL, or certify complete Vancouver formatting.

### Numeric proof

Pass a structured held proof (`style`, ordered `paragraphs` with `{key, number}` citations, and `referenceKeys`) to `verifyNumericProof` in `scripts/check-held-doi-metadata-and-numeric-first-use.mjs`. The existing `vancouver-first-use@1` rule checks the numbering against first appearance, including repeated citations. The added check flags duplicate reference keys that the set-based rule alone does not detect. This is a proof check, not a formatter or a parser for manuscript text.

Run `node --test test/research-bibliography-management/scripts/check-held-doi-metadata-and-numeric-first-use.test.mjs` from the checkout root. The shared offline fixture uses fictional records and neither resolves an identifier nor starts a renderer.

### Existing citation-style replay

The [pinned citation-style replay](pinned-csl-rendering-replay.md) is an isolated synthetic CSL replay for author–year disambiguation in text and list, an unresolved key, malformed style XML, and a distinct wrong-edition byte-pin check. It also exercises native numeric first-use reordering; the shared offline fixture above adds the repeated-key proof and duplicate-reference negative control. Do not treat an offline proof, a byte-pin check, or a skipped native case as evidence of native rendering.

If the exact pinned local executable and offline scratch directory are separately in scope, follow the linked guide's prerequisites and replay from the checkout with `node --test test/research-bibliography-management/pinned-csl-rendering-replay.test.mjs`. The shared offline fixture makes no claim of an observed native run, live negotiation, provider authenticity, or publication-style compliance.

No native provider import, permissions verification, real attachment access, or bulk write was attempted.
