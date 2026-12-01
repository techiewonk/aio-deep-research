# Replay a held citation projection

Use `deriveCitationReceipt` from [`check-held-citation-projection.mjs`](../scripts/check-held-citation-projection.mjs) to count distinct directed citations in a pinned local export without losing repeated row locations. The receipt describes the saved scope. It does not query an index, certify branch status, or assess scientific support.

Pass four arguments in order: the hold `Buffer`, its expected lowercase SHA-256, the export `Buffer`, and its expected lowercase SHA-256. Use pins recorded when the inputs were frozen; do not regenerate them to accept drift. Each input is limited to 16 KiB and must be UTF-8 without a BOM.

- **Hold:** JSON tuple `[2, works, similarityOnlyPairs, branches]`. Provide 2–64 distinct work IDs (1–64 ASCII characters, starting with a letter or digit, with `.`, `_`, `@`, and `-` also allowed after the first character). Use `[]` if there are no similarity-only pairs. Provide exactly one `[work, status]` row per work for its outgoing expansion in the saved scope. Status is `complete`, `unavailable`, or `unqueried`.
- **Export:** TSV with header `citing<TAB>cited` and at most 256 data rows. LF and CRLF are supported. Both endpoints must be declared works; self-edges are invalid. Identical directed pairs count once; the reverse edge is distinct.
- **Receipt:** Each distinct edge retains every matching one-based TSV line number (the header is line 1) and the original export digest. Each co-citation witness cites both works in its pair; each coupling witness is a reference cited by both works in its pair. Weight counts distinct witnesses, not TSV rows. The witness edges point back to all matching original rows. Similarity-only pairs do not contribute to either projection.
- **Coverage:** Each branch points to its row in the original hold by digest and JSON Pointer. Only a declared `complete` branch gets an outgoing edge count, which can be zero. An `unavailable` or `unqueried` branch gets `null` even when the export contains a held edge from it, and makes overall coverage `partial`.

For example, four saved rows `A→C`, `B→C`, `A→D`, `A→C` yield three directed edges. `A→C` points to lines 2 and 5. There is one co-citation witness for `C` and `D` (the work `A`) and one coupling witness for `A` and `B` (the reference `C`). With `D` unavailable, the receipt reports partial coverage, not a completed empty branch for `D`.

From the repository root, run the synthetic fixture and rejection checks with `node --test test/research-scholarly-search/scripts/check-held-citation-projection.test.mjs`.
