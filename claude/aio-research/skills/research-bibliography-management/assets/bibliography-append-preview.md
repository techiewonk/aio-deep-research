# Preview a bibliography append

Run the preview against a held bibliography and an incoming reviewed worklist. Supply the lowercase SHA-256 of each file from review time; a pin covers the file's exact bytes, not a reserialized copy.

```sh
node scripts/check-bibliography-append-preview.mjs existing.bib BIB_SHA256 incoming.json INCOMING_SHA256
```

The existing file must use the local reviewed `article`/`misc` BibTeX subset, with a title, author, year, and `Version:` note for each entry, and a journal for each article. The incoming file uses the version 1 [reviewed BibTeX worklist](../SKILL.md#export-a-checked-bibtex-draft) shape. Include the source digest and locator for each emitted field, including `pages` when supplied. The checker also accepts optional `id`, `key`, and `type` provenance. Both inputs must be regular local UTF-8 files no larger than 256 KiB; the existing file can contain up to 512 entries and the incoming worklist 1–64 rows.

Read `decisions` in incoming row order:

- `skip-exact-duplicate`: the normalized DOI and literal version match, and the retained entry already represents each supplied incoming field. The decision keeps the full incoming row, including its original key, page range, and field provenance. No original is rewritten.
- `unresolved`: a different version, conflicting identifiers, multiple possible originals, PMID-only linkage, or incoming fields that would not survive a skip. Exact DOI/PMID links are checked as a group, so a conflict cannot be hidden by first matching one member. The receipt retains every affected incoming row; none enters the append proposals.
- `propose-append`: the receipt keeps the reviewed `record` untouched and gives the proposed literal key separately in `citationKey`. If the requested key is occupied, the checker tries `-2`, `-3`, and so on, truncating the stem only as needed to stay within 96 characters. It reserves existing and requested spellings case-insensitively when generating suffixes. `combinedKeys` lists the existing keys and the proposals; it does not include skipped or unresolved keys a second time.

Exit `0` means `preview-ready`; exit `1` means `preview-with-unresolved`, not permission to append. Exit `2` means a pin, input, or local check failed and no receipt was produced. The script checks both originals again before emitting JSON to stdout. It creates no files and does not emit a merged `.bib`, call a provider, authenticate source pointers, or decide whether records without matching identifiers describe the same work. Keep the receipt private if its input rows or source locators are private.
