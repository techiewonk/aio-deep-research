# Replay a held date window and hand off one revision

Use the existing offline checkers to answer two separate questions: did the saved search pages form a complete sequence, and does a supplied local PDF match the declared revision? Neither check searches an index or retrieves a paper.

## Run the synthetic example

From a source checkout with Node.js 22 or later:

```sh
node --test test/research-scholarly-search/date-window-held-paper-replay.test.mjs
```

The test stages original synthetic inputs and removes them afterward. It needs no provider account, network access, PDF extractor, or real document.

| Held route | What the replay shows |
| --- | --- |
| Direct author and category | `0112.98765v1` and `0112.98765v2` remain distinct despite sharing a title. The wrong-category hit is excluded; only `v2` is selected for follow-up. |
| Title lookup | Three recorded hits have the same title, but one is outside the date scope. Title hits do not supply or repair date-window pages. |
| Date window | The two good pages yield `v1` and `v2` at the inclusive boundaries. In the broken replay, the second held file says page 3, not page 2, and still signals more pages. The matching raw count does not make the window complete. No worklist or follow-up is issued from that replay. |
| Secondary index unavailable in the replay | The expected page was not supplied. `page-missing` stays visible independently of the completed direct lookups. This is missing evidence, not a search with zero matches. A separate control supplies the expected page. |
| Held PDF | The one copy is declared as `v2`. The `v1` target with the same title and DOI gets `identity-mismatch` and no PDF path. Only the `v2` target receives a path and matching digest; changed bytes invalidate the handoff. |

## Replay your own held inputs

1. Prepare separate reviewed plans for direct fields, title lookup, the date window, and the secondary index, using the [fielded intake format](fielded-search-intake.md). Reuse author, category and date fields and record a title lookup as `keyword` with its verbatim title query. Pin each file's exact bytes and keep the reviewed plan digests separate from the files. These plans describe normalized local exports, not provider-native formats. Run each plan separately:

   ```sh
   node skills/research-scholarly-search/scripts/check-fielded-search-intake.mjs PLAN PLAN_SHA256 PAGE_1 PAGE_2
   ```

   Pass pages in plan order without shifting later files into an earlier missing slot. If a separate one-page secondary plan has no held page, run it without a page argument. Record what is unavailable; do not invent a total or a blank export if you have no reviewed plan. Keep nonzero receipts and their per-query issues alongside successes rather than filling gaps with another route's matches.

2. Use the record selected from a complete replay, not the failed window or a title-only match, to prepare an exact-revision bibliography entry and held-copy decision using the `research-paper-retrieval` skill's offline handoff format. Supply the independently declared DOI, title, explicit version and PDF digest. Keep a separate reviewed digest of the decision manifest and check it against the receipt. For revisions sharing a DOI, use one target per handoff: the bibliography reconciler treats two versions of one DOI in the same worklist as unresolved.

   ```sh
   node skills/research-paper-retrieval/scripts/check-held-handoff.mjs BIBLIOGRAPHY DECISIONS
   ```

   Accept a PDF path only from `ready-for-extraction` for the exact intended record ID and version. The check validates the declaration against the bibliography and the local header and digest against the declaration. It does not inspect the PDF's identity, verify authenticity or content, or prove any claim.
