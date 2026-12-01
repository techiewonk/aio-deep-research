# Replay held paper and translation evidence

Run the first-party fictional fixture checks from the repository root:

```sh
node --test test/research-evidence-extraction/held-page-handoff.test.mjs
```

The tests use only in-memory bytes. They do not run a converter, fetch a URL, or execute the supplied implementation excerpt. The frozen criteria belong to packet `B-0a4fede37bd32998`, owner `research-evidence-extraction` (R09). The Node helper is [`check-held-page-handoff.mjs`](../scripts/check-held-page-handoff.mjs).

## Inputs and outputs

- **Paper brief:** `readingBrief(paper, { evidence, implementation })` takes a buffer of held PDF bytes and `sourceSha256`, plus UTF-8 `handoffBytes` and `handoffSha256`. Supply the pins from trusted records. The version 1 handoff binds `sourceSha256` to `pageCount` and an ordered `pages` array. Each row contains a one-based physical `page`, `status`, `text`, `textSha256`, and an array of reviewed `headingLines` (one-based). Use `native-text` for nonempty held text or `no-text-extracted` for an empty text buffer with no headings. The helper checks those records, not extraction accuracy or the underlying PDF page tree.
- **Evidence annotations:** Use `quote` and `experiment-limit` for exact line text; use `inference` and `question` for reader annotations with a `{ page, line }` locator or an unresolved marker. Both views keep anchors and warnings. Only the deep view adds optional supplied `context`. If you supply an implementation excerpt, give `path`, `revision`, `firstLine`, `count`, `bytes`, and `sha256`; the path and revision are caller attestations, not looked up. When absent it is `not available` in both views.
- **Translation alignment:** `alignTranslation({ source, derivative, terms, reviewFindings })` pairs held UTF-8 page buffers with matching one-based `page` values. Each has `bytes`, `sha256`, and zero-based Unicode code point offsets `start` and exclusive `end`. The original also has an independent `spanSha256`. Optional equation offsets are relative to each selected passage; the simple lexer compares letters, numbers and listed ASCII operators, treating typographic minus as ASCII minus. This is not algebraic or translation validation. A term (`{ term, reason }`) or possible mistranslation comes from a supplied review record, not an automated language judgment. Neither a paired nor an unresolved derivative counts as original evidence.
- **Canonical intake:** `canonicalIntake` accepts `format: 'markdown'` with `bytes` and `sourceSha256` or `format: 'pdf'` with the already-held paper inputs above. Markdown retains its complete text and heading syntax, normalizing line endings to LF. The PDF path retains each known physical slot and the held heading locators. Supply `expectedAppendixPages` from a trusted draft manifest; a declared appendix page beyond the held count is missing, while an existing page with no extracted text is unavailable. The helper does not infer an absent appendix from the paper or add editorial material.

## Fixture observations

The paper has two `Results` headings, at physical pages 1 and 3, line 1. Page 2 has no held text. The tests preserve that slot as unreadable, not as proof that the page is blank. The draft manifest expects appendix page 4, which is absent from the held copy.

| Fragment / criterion prefix | Original check | Consolidated check |
| --- | --- | --- |
| `F-911d554cc27859ad` / `f7c8f2e` | Both views anchor the two quotes at 1:2 and 3:2 and the one-tray limit at 1:3. Held code anchors to `toy/count.js`, `toy-v1`, lines 41–42 and its digest. Omitted code reads `not available` in both. | Both show `Results` at physical 1:1 and 3:1 and still warn for page 2. |
| `F-911d554cc27859ad` / `4dae238` | The French and English lines both map to page 1. The original equation token `-` becomes `+`; source bytes remain unchanged. | The finding is `changed-minus-sign`, unresolved, with the unchanged original page digest. |
| `F-911d554cc27859ad` / `8fe468d` | The page 3 paragraph is derivative and cannot be cited as original. The supplied observation that “intacte” became “broken” stays unresolved at the original span. | The page 1 sign change is unresolved and leaves the original digest unchanged. |
| `F-911d554cc27859ad` / `af38de7` | Both two-sentence texts map to page 3. `shim` is uncertain. Changing original page bytes invalidates the pair. | Page 3 spans are original `[0,44)` and derivative `[0,42)`. Re-pinning an edited page without changing the original span pin still invalidates the pair. |
| `F-9cf69fbdd49e941f` / `dfff647` | Markdown and the held page handoff produce canonical chunks with headings and exact source markers and no editorial fields. Raw-PDF normalization alone was not exercised. | The replay distinguishes unreadable page 2 from missing appendix page 4, retains source and heading markers, and emits no critique or summary. |
| `F-9cf69fbdd49e941f` / `1981f80` | Both views retain the exact quote at 1:2, reader inference at 3:2, and unresolved repeat-count question. | Both preserve duplicate headings at 1:1 and 3:1 and the unreadable-page warning at 2. |
| `F-9cf69fbdd49e941f` / `8b15815` | Both views retain “Only one tray was sampled” at 1:3 and the same material anchors. A URL-only input is rejected. | Both preserve duplicate headings at 1:1 and 3:1 and the unreadable-page warning at 2. |
| `F-9cf69fbdd49e941f` / `a2a6d33` | Both views use one paper pin with distinct physical anchors for the same-named headings and preserve the unparsed slot at 2. | Both preserve the heading and warning locations. A reordered handoff, a changed page text digest, a changed handoff pin, or changed PDF bytes are rejected. |

Native PDF conversion and OCR were not tested. The fixture includes first-party text and review annotations; it does not establish third-party permissions, translation correctness, or claim support.
