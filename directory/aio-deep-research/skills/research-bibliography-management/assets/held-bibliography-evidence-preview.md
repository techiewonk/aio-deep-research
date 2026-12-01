# Preview and reconcile held bibliography evidence

Use the [local helper](../scripts/check-held-bibliography-evidence-preview.mjs) to build a review worklist without altering source files or a bibliography library. It accepts held data in memory and returns a preview or a selected structured record set. The source-checkout focused tests contain a fictional catalog, saved replies, and a generated two-page PDF. Run them from the repository root:

```sh
node --test test/research-bibliography-management/scripts/check-held-bibliography-evidence-preview.test.mjs
```

## Raw references and BibTeX

- `previewReferences({ text, locator, catalog, reviews })` accepts one citation per nonempty line: an optional `[key]`, `Family, Given. "Title"`, optional `In: Container;`, and a parenthesized year or pair such as `(2022 / 2023)`. Catalog entries supply `id`, `title`, `year`, and `locator`, plus optional `doi` and `publisher`. The helper compares normalized title and year, exposes candidates with catalog locators, and retains the literal line, input hash, and field spans. Spans are half-open UTF-16 offsets: row spans index `text`, and field spans index the literal row. `syntax-only` means a field was parsed, not that it was verified.
- Review decisions are keyed by one-based source line. `candidateId` selects an eligible candidate; competing years also require `resolvedYear` consistent with that candidate. Use `enrichmentCandidateId` to record a reviewed proposal while a year is still disputed; this does not resolve the row. The supplied citation key is never approval. Only accepted rows appear in `reviewedExport`, which is an in-memory record set, not a publication-ready bibliography.
- `previewBibtexMerge([{ locator, text }, { locator, text }])` combines two held exports into a worklist without deduplicating or renaming records. It preserves both complete inputs and hashes. Inspect review rows for title/year-only matches without DOI and reused keys that may identify distinct works. The helper handles a flat braced subset of `article`, `misc`, and `incollection`; macros, nested braces, and unsupported layouts fail rather than being repaired. Keep the originals and do not export pending records from this preview.

## Saved DOI replies and PDF preview

- `replayDoiLookups([{ doi, locator, text }, …])` reads locally saved JSON envelopes. Supply `httpStatus` and, on success, `body.status: "ok"` plus a `body.message` with a matching `DOI`. Held `funder` and `reference` arrays are replayed with source digests and JSON pointers. A present empty array is different from an omitted field. A failed lookup leaves references unknown. None of these results proves whether the work itself has references.
- `previewHeldPdf({ bytes, manifest, catalog, pageReviews })` requires a PDF `Buffer`, an exact SHA-256 pin, a source locator and a permission-record label. `pageReviews` maps one-based page numbers to the same line-review format as raw references. The helper extracts literal text from the fixture's LF-only ASCII PDF 1.4 layout with two pages and fixed uncompressed text streams. Results keep page and line locators for reviewed, ambiguous and unreadable citation rows. It returns a preview only and has no library-write interface. The supplied permission label is logged, not authenticated; establish permission separately before using a held file. Other layouts, images or OCR, native Zotero handoffs and live Crossref lookups are not supported by this helper.
