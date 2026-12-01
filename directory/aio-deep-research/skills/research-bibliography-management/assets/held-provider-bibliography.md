# Check a synthetic held provider export

Use this check to map an already-held, synthetic bibliography export to the reviewed worklist, then export and replay the supported BibTeX fields locally. It does not contact a provider, fetch metadata, mutate a library, or infer a citation key. Do not use it as an importer for real provider exports.

```text
node skills/research-bibliography-management/scripts/check-held-provider-bibliography.mjs HELD_EXPORT.json HELD_EXPORT_SHA256
node --test test/research-bibliography-management/scripts/check-held-provider-bibliography.test.mjs
```

Provide the lowercase SHA-256 of the exact reviewed UTF-8 bytes, including whitespace and line endings. Use a regular file and a private temporary directory on a trusted local filesystem, not a network share or linked input. The script reads at most 128 KiB plus a one-byte size check, allows at most eight JSON container levels and 1–32 items, and rejects unknown fields, duplicate object keys (including escaped names), duplicate item IDs, malformed UTF-8, and a BOM. It does not edit the source file. Temporary worklist and BibTeX files are removed on exit from the check.

## Version 1 input

This is an invented format; the identifiers and metadata below are not citations.

```json
{
  "schemaVersion": 1,
  "kind": "synthetic-held-bibliography",
  "items": [
    {
      "itemId": "toy-prism",
      "reviewedKey": "PrismSketch2042",
      "metadata": {
        "entryType": "article",
        "displayTitle": "Paper prism {RGB} in café light",
        "issuedYear": 2042,
        "releaseVersion": "proof-1",
        "creators": [{"surname": "Flint", "forename": "Éda"}],
        "periodical": "Fictional Prism Notes",
        "doiText": "10.99999/toy-prism"
      }
    }
  ]
}
```

Use `article` or `misc`, an exact four-digit integer year, a version other than `unspecified`, and 1–16 creator name pairs. Editors, when supplied, follow the same name rules. Optional fields must be omitted rather than set to `null`; `periodical` is required for an article.

## Field lineage

Each provenance entry stores the source SHA-256 and a JSON pointer. In the table, source paths are relative to the item at `/items/<zero-based index>`; targets are relative to the corresponding worklist record. Name lists preserve order and map `surname` to `family` and `forename` to `given`. DOI text is kept exactly as supplied in the worklist; the existing identity and export tools normalize its spelling for matching and BibTeX. The title keeps its literal braces in the worklist, while the exporter escapes literal braces separately from BibTeX's enclosing braces.

| Source path | Worklist target | Provenance field |
| --- | --- | --- |
| `itemId` | `id` | `id` |
| `reviewedKey` | `bibtex.key` | `key` |
| `metadata/entryType` | `bibtex.type` | `type` |
| `metadata/displayTitle` | `title` | `title` |
| `metadata/issuedYear` | `year` | `year` |
| `metadata/releaseVersion` | `version` | `version` |
| `metadata/creators` | `bibtex.authors` | `author` |
| `metadata/editors` | `bibtex.editors` | `editor` |
| `metadata/periodical` | `bibtex.journal` | `journal` |
| `metadata/volumeLabel` | `bibtex.volume` | `volume` |
| `metadata/issueLabel` | `bibtex.number` | `number` |
| `metadata/pageRange` | `bibtex.pages` | `pages` |
| `metadata/doiText` | `doi` | `doi` |
| `metadata/pmidText` | `pmid` | `pmid` |

## Outcomes

- **`0`, `round-trip-preserved`:** Returns the mapped `worklist`, literal-safe `bibtex`, and the existing exporter's `receipt`. `worklistSha256` pins the generated worklist bytes (compact JSON, UTF-8, no trailing newline); the receipt pins those bytes and the replayed BibTeX bytes. Replay checks the local exporter’s supported field subset, not a separate provider import or TeX compiler.
- **`1`, `blocked`:** Returns findings and byte digests only. A shared DOI with different declared versions reports the affected item IDs as unresolved. The whole export is withheld, including unrelated rows: no resolved key, mapped worklist, BibTeX, or round-trip receipt. Same-version merges also block this check rather than dropping any held row. Citation keys that collide after case folding require review, not automatic rekeying.
- **`2`:** Malformed or unreadable input, a pin mismatch, or an internal check failure. No JSON result is emitted.

The check does not authenticate a provider or its evidence, establish citation support, or attest to third-party format compatibility.
