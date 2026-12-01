# Edition-specific page evidence

A shared work ID does not make editions interchangeable. Cite a page only for the edition whose copy was checked. Record an analog holding as a holding, not as retrieved full text or passage evidence.

## Replay the synthetic check

From the repository root, run the focused test with an explicitly selected local Node.js installation:

```sh
node --test test/research-bibliography-management/scripts/check-edition-specific-page-evidence.test.mjs
```

The test pins the exact UTF-8 bytes of a version 1 metadata snapshot (maximum 4,096 bytes). In the fixture, two synthetic ISBN-like edition IDs belong to `synthetic-work:cedar`:

- `synthetic-isbn:9780000000019`: Full text is recorded as retrieved. The page report is for physical page 7 (one-based), printed label `iii`.
- `synthetic-isbn:9780000000026`: The analog holding is recorded as `not-retrieved`. It has no page anchor, even though it belongs to the same work.

## When to attach an anchor

The checker takes the snapshot bytes, an independently recorded SHA-256 pin, and a request with an exact edition ID and physical page number. Attach the page report only when the requested edition is listed, has a full-text record, and matches both the report's edition ID and its source digest. The physical page must also match. Keep the printed label separate from the physical page, and keep the page-text digest separate from the source digest.

If the edition is unlisted, its text was not retrieved, or the report does not match the edition, source, or page, leave `pageEvidence` empty (`null`). Do not substitute another edition or present an unchecked page as verified. Invalid or unpinned input produces no result. A `retrieved` status describes the retrieval record; it does not mean the requested page was checked.

This is an offline metadata replay. The source and page-text digests in the fixture stand in for evidence; the replay does not open a document, verify a printed label or passage, query a catalog, or retrieve full text. For real material, verify the copy and page before recording the corresponding IDs, locators, and digests.
