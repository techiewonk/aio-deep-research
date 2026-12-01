# Preview a tagged collection export

Use this read-only CLI to inspect a held synthetic bibliography export by exact tag and collection IDs. It reports one work per selected valid item and a link for each matching collection membership. It does not connect to Zotero or another provider, write inputs, or parse native Zotero or Better BibTeX exports. The example uses a small local JSON format that represents exported item keys, collection memberships, tags, and citation keys.

## Try the two-collection example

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

## Read the result

- Exit `0` (`passed`): valid input with no malformed records, even if nothing matched both filters.
- Exit `1` (`blocked`): the preview still emits JSON, but at least one record is malformed. `failures` lists the zero-based row index, literal item ID when valid, validation reasons, and whether the tag and collection fields establish a filter match (`true`, `false`, or `null` if those fields are invalid). Malformed rows never count as works or membership links. `selectedMalformed` counts only malformed rows with a known filter match.
- Exit `2`: no JSON report. The input or arguments were rejected, for example for an incorrect pin, invalid UTF-8 or JSON, a duplicate JSON member, an ambiguous item ID, or a selected citation-key collision.

Use a regular file on trusted local storage. The input limit is 256 KiB with at most 512 item rows, 32 declared collections, 32 collection IDs and 32 distinct tags per item, and eight levels of JSON nesting. Use the exact fields shown. Item IDs, collection IDs and tags start with an ASCII letter or digit and may also contain `.`, `_` or `-`. Citation keys start with an ASCII letter and may also contain digits, `:`, `_` or `-`. All tokens are at most 96 characters. Filtering is case-sensitive, combines the requested tag with any requested collection, and retains only those requested links.

## Cross-check held citation keys

The preview reports the observed keys, not whether they are stale. Run the [held collection key checker](held-collection-keys.md) with a separately held and pinned expected selection. Do not derive expected keys from the export under test. In the example, the expected selection below includes `Paper-009` and expects `Atlas:2025` for `Paper-007`. Save it as `selected.json` with the same UTF-8 and LF conventions.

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
