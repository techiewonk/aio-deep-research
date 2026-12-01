# research-bibliography-management references

Worked examples and method guides for the research-bibliography-management skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="scoped-reference-intake-and-numeric-citation-proof"></a>

## Scoped reference intake and numeric citation checks

Use the [offline preview module](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-bibliography-management/scripts/check-scoped-reference-intake-and-numeric-citation-proof.mjs) with normalized, already-held records from one library. It returns a review receipt without writing to a library or transferring text. The source-checkout Node fixture uses fictional records and separate original and consolidated checks for each fragment.

### Replay a recorded window

- Supply `held: { revision, items, attachments? }`, `recorded: { previousRevision, throughRevision, batches }`, and `scope: { collections, noteIds }` to `previewIntake`. Each batch has a contiguous integer `revision` and `items`; each item has an `id`, exact `edition`, `title`, and `collections`, with optional `catalogId`, `notes`, and attachment metadata. A revision represents a captured batch in this format, not a provider's revision scheme.
- Check `appliedThrough` before interpreting the receipt. A mismatched base applies nothing; a skipped revision stops replay at the last contiguous batch. An omitted final batch also reports `partial`. Changed item identity or title produces both versions in an `item-conflict` finding; the incoming conflicting row does not replace the incumbent. Memberships are unioned within scope. Absence never proposes deletion, and the notes list contains observations from the captured window, not a replacement notes inventory.
- A note or annotation needs its own in-scope collection on the recorded item, an allowed ID, and a matching edition. Its optional `pin` contains `attachmentId`, `sha256`, and `locator`. Resolution compares the pin to one held inventory entry for the exact item, edition and attachment ID. A missing digest or nonmatching inventory leaves the link unresolved. A digest match compares supplied values; it does not read or verify PDF bytes.
- Restricted attachment metadata produces a `blocked-text-transfer` finding. The receipt includes only projected citation metadata and allowlisted note lineage; no attachment or note text is transferred. The supplied scope is an input to the fixture, not an authorization decision made by the module.
- To review a tag or attachment-link change, call `previewFieldDeltas` with `before` and `proposed` arrays for `tags` and `attachmentLinks`. The receipt shows both values for changed fields. A tag change is reviewable; any changed attachment-link array blocks the batch. Neither outcome commits an edit.

### Verify numbered citations after reordering

Pass the local rule ID `vancouver-first-use@1`, paragraphs in manuscript order with explicit citation keys and displayed numbers, and the held reference-list keys to `verifyFirstUse`. Preserve keys when moving paragraphs so the checker can distinguish a stale label from a missing reference. For example, moving `ruler [2]` ahead of `tile [1]` expects ruler `1` and tile `2`. If the bibliography only lists `tile`, the receipt identifies both stale numbers and missing `ruler`. This compares structured citations against a pinned first-use rule; it does not parse manuscript prose, render CSL, or certify complete Vancouver formatting.

#### Numeric proof

Pass a structured held proof (`style`, ordered `paragraphs` with `{key, number}` citations, and `referenceKeys`) to `verifyNumericProof` in `scripts/check-held-doi-metadata-and-numeric-first-use.mjs`. The existing `vancouver-first-use@1` rule checks the numbering against first appearance, including repeated citations. The added check flags duplicate reference keys that the set-based rule alone does not detect. This is a proof check, not a formatter or a parser for manuscript text.

Run `node --test test/research-bibliography-management/scripts/check-held-doi-metadata-and-numeric-first-use.test.mjs` from the checkout root. The shared offline fixture uses fictional records and neither resolves an identifier nor starts a renderer.

#### Existing citation-style replay

The [pinned citation-style replay](references.md#pinned-csl-rendering-replay) is an isolated synthetic CSL replay for author–year disambiguation in text and list, an unresolved key, malformed style XML, and a distinct wrong-edition byte-pin check. It also exercises native numeric first-use reordering; the shared offline fixture above adds the repeated-key proof and duplicate-reference negative control. Do not treat an offline proof, a byte-pin check, or a skipped native case as evidence of native rendering.

If the exact pinned local executable and offline scratch directory are separately in scope, follow the linked guide's prerequisites and replay from the checkout with `node --test test/research-bibliography-management/pinned-csl-rendering-replay.test.mjs`. The shared offline fixture makes no claim of an observed native run, live negotiation, provider authenticity, or publication-style compliance.

No native provider import, permissions verification, real attachment access, or bulk write was attempted.

<a id="tagged-collection-preview"></a>

## Preview a tagged collection export

Use this read-only CLI to inspect a held synthetic bibliography export by exact tag and collection IDs. It reports one work per selected valid item and a link for each matching collection membership. It does not connect to Zotero or another provider, write inputs, or parse native Zotero or Better BibTeX exports. The example uses a small local JSON format that represents exported item keys, collection memberships, tags, and citation keys.

### Try the two-collection example

Save this block as `tagged-export.json` in UTF-8 without a BOM, using LF line endings and one final LF. The numeric citation key is intentional: it lets the preview detect a malformed item without a supplied failure list.

```json
{
  "schemaVersion": 1,
  "collections": [{"key":"Draft-01"},{"key":"Reading-02"}],
  "items": [
    {"key":"Paper-007","citationKey":"atlas:2025","collections":["Draft-01","Reading-02"],"tags":[{"tag":"review"}]},
    {"key":"Paper-008","citationKey":"Birch:2025","collections":["Draft-01"],"tags":[{"tag":"Review"}]},
    {"key":"Paper-009","citationKey":17,"collections":["Reading-02"],"tags":[{"tag":"review"}]},
    {"key":"Paper-010","citationKey":"Cedar:2025","collections":[],"tags":[{"tag":"review"}]}
  ]
}
```

From the repository or installed package root, run with Node.js 22 or later:

```sh
node skills/research-bibliography-management/scripts/check-tagged-collection-preview.mjs tagged-export.json f38f5937184297d131375ad4cf18132af47f1e6f4e603ff77e0aa9e2b228ea11 review Draft-01 Reading-02
```

Use the independently recorded lowercase SHA-256 of the exact export bytes as the pin; do not recreate a pin from an untrusted file just before checking it. The example reports four records, three valid, one malformed, one selected work (`Paper-007`), two membership links, and one selected malformed record (`Paper-009`). Each requested collection has one valid selected item. `Review` and `review` are distinct, and a matching tag without a matching collection is not enough.

### Read the result

- Exit `0` (`passed`): valid input with no malformed records, even if nothing matched both filters.
- Exit `1` (`blocked`): the preview still emits JSON, but at least one record is malformed. `failures` lists the zero-based row index, literal item ID when valid, validation reasons, and whether the tag and collection fields establish a filter match (`true`, `false`, or `null` if those fields are invalid). Malformed rows never count as works or membership links. `selectedMalformed` counts only malformed rows with a known filter match.
- Exit `2`: no JSON report. The input or arguments were rejected, for example for an incorrect pin, invalid UTF-8 or JSON, a duplicate JSON member, an ambiguous item ID, or a selected citation-key collision.

Use a regular file on trusted local storage. The input limit is 256 KiB with at most 512 item rows, 32 declared collections, 32 collection IDs and 32 distinct tags per item, and eight levels of JSON nesting. Use the exact fields shown. Item IDs, collection IDs and tags start with an ASCII letter or digit and may also contain `.`, `_` or `-`. Citation keys start with an ASCII letter and may also contain digits, `:`, `_` or `-`. All tokens are at most 96 characters. Filtering is case-sensitive, combines the requested tag with any requested collection, and retains only those requested links.

### Cross-check held citation keys

The preview reports the observed keys, not whether they are stale. Run the [held collection key checker](references.md#held-collection-keys) with a separately held and pinned expected selection. Do not derive expected keys from the export under test. In the example, the expected selection below includes `Paper-009` and expects `Atlas:2025` for `Paper-007`. Save it as `selected.json` with the same UTF-8 and LF conventions.

```json
{
  "schemaVersion": 1,
  "collections": [
    {"collectionKey":"Draft-01","items":[{"itemKey":"Paper-007","citationKey":"Atlas:2025"}]},
    {"collectionKey":"Reading-02","items":[{"itemKey":"Paper-007","citationKey":"Atlas:2025"},{"itemKey":"Paper-009","citationKey":"Birch:2026"}]}
  ]
}
```

Save just the report's `keySnapshot` object as `observed-keys.json`. It contains the valid selected item/key pairs and only the validation-derived failures with a known filter match and a valid item ID. Keep the full preview report for other validation findings; the key checker cannot establish their scope. Record a separate exact-byte pin for the saved snapshot before running the checker. For the example, the command below assumes compact JSON (`JSON.stringify(keySnapshot)`) followed by one LF. Use the appropriate separate pin if you serialize it differently.

```sh
node skills/research-bibliography-management/scripts/check-held-collection-keys.mjs selected.json 3ee195183d09cccffdccd531176f1b817374f71ed3ba220c3138c60a0e1e6d5f observed-keys.json 18b680324a8efcda204273f5d6baa0256e0d0c2fc51edce8bf67505f3ab5de41
```

The checker reports `stale-export-key` for `Paper-007` and `failed-item` for `Paper-009`; `Paper-007` is one work with two links. Its links come from the expected selection; inspect the preview's `memberships` to see the links observed in the export. The preview and key checker do not perform or authorize provider writes.

To verify the complete example from a source checkout, run `node --test test/research-bibliography-management/tagged-collection-preview.test.mjs test/research-bibliography-management/scripts/check-held-collection-keys.test.mjs`.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Preview note creation and attachment relocation](references.md#note-creation-and-attachment-relocation-preview)
- [Preview a scoped reference library intake](references.md#scoped-paginated-reference-intake)
- [Replay pinned citation styles](references.md#pinned-csl-rendering-replay)
- [Reconcile synthetic scholarly authorities](references.md#scholarly-work-author-organization-identity)
- [Replay recorded DOI metadata](references.md#recorded-doi-format-replay), including [recorded metadata profiles and original-byte limits](references.md#recorded-metadata-profiles-and-original-byte-limits)
- [Preview and reconcile held bibliography evidence](references.md#held-bibliography-evidence-preview)
- [Scoped reference intake and numeric citation checks](#scoped-reference-intake-and-numeric-citation-proof), including the [numeric proof](#numeric-proof)
- [Replay held bibliography decisions](references.md#authority-freshness-and-interchange-replay)
- [Replay local bibliography exceptions](references.md#held-bibliography-exception-replay)
- [native bibliography diagnostics](references.md#native-bibliography-diagnostics)
