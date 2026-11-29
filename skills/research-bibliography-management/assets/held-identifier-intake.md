# Check held identifier replies

Use this read-only check to reconcile a small, synthetic fixture of already recorded DOI, PMID and arXiv replies. It does not contact a provider, discover papers or check whether a paper supports a claim. It reports keys supplied in the fixture when the associated records pass intake; it does not invent keys or generate BibTeX.

```text
node skills/research-bibliography-management/scripts/check-held-identifier-intake.mjs FIXTURE.json FIXTURE_SHA256
node skills/research-bibliography-management/scripts/check-held-identifier-intake.mjs FIXTURE.json FIXTURE_SHA256 DRAFT.bib DRAFT_SHA256
```

Use SHA-256 digests of the exact reviewed bytes (64 lowercase hex digits). Use regular local files on a trusted local filesystem, not network shares or links. The fixture and optional BibTeX candidate are each limited to 1 MiB. The fixture must be UTF-8 without a BOM, with at most eight JSON container levels, no duplicate object members (including escaped spellings), and 1–128 records. Unknown fields in a record or reply are rejected.

## Fixture format

The checked-in test builds equivalent examples locally; these identifiers and metadata are illustrative, not citations.

```json
{
  "schemaVersion": 1,
  "records": [
    {
      "id": "mock-doi",
      "request": {"kind": "doi", "value": "https://doi.org/10.99999/TOY"},
      "reply": {
        "doi": "10.99999/toy",
        "key": "Toy2028",
        "type": "article",
        "title": "Optique {Σ}",
        "year": 2028,
        "version": "published",
        "authors": [{"family": "Pétale", "given": "Irène"}],
        "journal": "Toy Journal"
      }
    }
  ]
}
```

Each record has a unique local `id`, a `request` with a `kind` (`doi`, `pmid` or `arxiv`) and a string `value`, and a `reply` object or `null` for a missing reply. A reply may also contain other identifiers under `doi`, `pmid` or `arxiv`. Required metadata: `key`, `type` (`article` or `misc`), `title`, four-digit integer `year`, declared `version` (not `unspecified`), and `authors` (1–64 pairs of `family` and `given`). `journal` is required for an `article`. Do not pad missing fields with guessed values.

The check recognizes only selected identifier spellings: bare identifiers, kind prefixes and the DOI, PubMed or arXiv abstract URL forms. It does not URL-decode DOI suffixes or guess punctuation, translate one identifier kind into another, or follow links. A versioned arXiv request must match the exact returned version; a versionless arXiv identifier is held for review rather than resolved to the latest version.

## Reading the receipt

- `records` retains matched and unmatched rows, original spellings for valid identifiers and exact JSON pointers with the fixture digest for accepted fields. A missing field pointer identifies where the field was expected, not an observed value.
- `aliases` records rows grouped by exact matched identifiers and compatible metadata. An alias group may still have metadata or key findings. Identical titles alone do not establish an alias. A contradictory identifier or version anywhere in a connected group holds that group in `unresolvedIdentities`; it is not a merge decision.
- `findings` distinguishes unavailable or mismatched replies, missing or invalid fields, disagreed alias keys and keys that collide across owners after case folding. `stableKeys` includes only unaffected key assignments; it is not approval of the whole fixture. Entries are not rewritten or silently rekeyed.
- `bibtexRepair`, when requested, is the [local BibTeX diagnostic](bibtex-repair.md), not a comparison of the complete candidate against the fixture. Its bounded syntax does not include arXiv `eprint` or `archivePrefix` fields. Where a named diagnostic can be mapped to one held row and one exact candidate key, its source pointer identifies the held field to inspect, not proof that the candidate was derived from it. Diagnostic findings do not change identity or key assignment. `citationSupport` is always `not-assessed`.

Exit `0` means no findings in the checked scope, `1` means the receipt contains findings or unresolved identities, and `2` means invalid or unreadable input or a diagnostic failure. Review the JSON before using any key; no file is changed by the check.
