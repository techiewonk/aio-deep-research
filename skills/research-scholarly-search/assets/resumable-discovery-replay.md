# Replay a held discovery cursor

Replay one already-held response against the cursor saved in an interrupted discovery capture. A matching response can extend the held feed without making it complete. This check accepts only caller-supplied bytes; it does not request a page, resume an external run, or fetch an abstract.

## Run the synthetic example

From a source checkout with Node.js 22 or later:

```sh
node --test test/research-scholarly-search/resumable-discovery-replay.test.mjs
```

The example begins with overlapping July 6–13 and July 11–17, 2026 windows. `tiles` resumes at its saved cursor after page 1. Page 2 adds first-seen `tray` v1 and revised `grid` v2, but signals another page, so `tiles` stays incomplete. The `mosaics` timeout stays visible. The report records `repeat` v1 as a repeat instead of reporting it again, and excludes `outside` v1 because its July 10 revision predates the current window. The retained candidates rank by their recorded scores; the supplied `tray` text is labeled `abstract-only`.

## Supply your own held inputs

The [replay module](../scripts/check-resumable-discovery-replay.mjs) exports `replayResumableDiscovery({ baseline, current, continuation, assessment })`. Each input is `{ bytes: Buffer, sha256: '…' }`. Supply the independently recorded lowercase SHA-256 for each input. A bad pin or invalid record throws without returning a result. The module has no CLI or filesystem access.

1. Use the [dated discovery format](dated-discovery-delta.md) for `baseline` and `current`. Keep the original current snapshot unchanged, including the interrupted feed and any failures in other feeds.
2. The `continuation` object contains `checkpoint: { currentSha256, feed, afterPage, nextCursor }` and `heldResponse: { requestedCursor, nextCursor, page }`. Record the original current snapshot pin, exact feed ID, last held page number, and saved cursor in the checkpoint. The response must record the same requested cursor and contain the immediately following dated-discovery page (`{ number, hasMore, rows }`). A nonterminal response must supply a different next cursor; a terminal one must use `null`. Use only local replay tokens cleared for inclusion in the report: they are emitted verbatim.
3. Set the run ID to the SHA-256 of the UTF-8 bytes of `JSON.stringify(['resumable-discovery/v1', baselineSha256, currentSha256, continuationSha256])`, with no trailing newline. `assessment` is an array with one entry per eligible first-seen or revised work from the replay. Each entry is `{ runSha256, source, nativeId, version, score, reason, enrichment }`. Supply an integer score from 0 to 100 and a recorded reason. Use `enrichment: null` when no abstract text is supplied, or `enrichment: { scope: 'abstract-only', locator, text }` for a supplied, locatable abstract excerpt.

Encode both sidecars as UTF-8 `JSON.stringify(value) + '\n'`, without a BOM. Each input, and the derived snapshot with the appended page, is limited to 256 KiB. The original and derived snapshots also share the dated checker's feed, page and row limits.

## Interpret the result

- `replay` identifies the checkpoint, continuation pin, cursor used, page received, and the remaining cursor and feed state. The current snapshot digest under `snapshots` describes the derived bytes; `replay.checkpoint.currentSha256` preserves the original current pin. `partialCoverage` also accounts for other failed, incomplete, or missing feeds.
- `new` and `revised` share one rank order: recorded current-run score descending, then the dated checker's recorded reason order (title match before category match), then source and native ID. The module rejects an entry from another run even if the work, revision, and score match. It validates binding, not the quality of a score or the provenance of a cursor.
- `abstractEnrichment` is separate from the dated snapshot's enrichment-attempt status. It reports supplied abstract text and its locator, not verified full text, access permission, or claim support. Pins bind exact held bytes; they do not authenticate the source or validate what the excerpt says.
