# Check a moved result in the rendered deck

A byte replay can confirm slide order in the kit without showing how the slides appear on screen. Check both the evidence and presenter-note associations by stable slide ID, then inspect the actual notes-free HTML before and after the move.

## Replay the synthetic move

1. Copy the [synthetic workspace](synthetic/outline.json) to an empty local directory. In a fresh copy of the outline named `legend-outline.json`, set `figure.caption` to `Legend: dark teal is the placement marker; light teal is the comparison marker.` Leave all other fields unchanged. For the recorded pins below, write the JSON as UTF-8 using `JSON.stringify(outline)` (no trailing newline).
2. From the skill directory, run these commands with the absolute path to that writable workspace in place of `WORKSPACE`. Stop if any command fails. The bundled [Markdown edit](synthetic/editable-outline.md) moves `result` from second to third and edits surrounding text; the result slide itself is unchanged.

   ```sh
   node scripts/deck.mjs build WORKSPACE legend-outline.json notes.json before
   node scripts/markdown-outline.mjs WORKSPACE legend-outline.json 44b8d945a7b1cbf3b63c579806c5d8e8a987e42913fe017d0a637cb18404d90d editable-outline.md > WORKSPACE/candidate.json
   node scripts/deck.mjs build WORKSPACE candidate.json notes.json moved
   node scripts/deck.mjs verify WORKSPACE legend-outline.json notes.json before
   node scripts/deck.mjs verify WORKSPACE candidate.json notes.json moved
   ```

3. Compare the private receipts and notes locally. Both receipts should bind `result` to claim `paired-mean` and evidence `paired-result` at `synthetic-ledger-v1` → `/meanDifference`. Compare the exact evidence SHA-256 and the private-note text by ID, not by array index. `SYNTHETIC-PRIVATE-NOTE-41` should belong only to `result` in each private notes file and be absent from both viewing files. Do not open the private files in the render session.
4. With an explicitly selected, trusted preinstalled Chromium executable, use a fresh local test profile offline. Inspect only `before/public/deck.html` and `moved/public/deck.html`. Confirm the on-screen order by position and slide number, not just the navigation order. The moved result should still display its exact statement, embedded figure, and `Evidence paired-result · /meanDifference`. The repository’s native replay is opt-in via an absolute executable path in `AIO_TEST_MOVED_DECK_CHROMIUM`; a missing setting means rendering was **not tested**.

## Reuse the held visual case

In a separate copy of the moved HTML, replace `figcaption{margin-top:6px}` with `figcaption{margin-top:6px;width:6ch;overflow:hidden;white-space:nowrap}`. The copy is a negative review specimen, not a verified kit artifact. Inspect it at the same viewport: the result should remain third, but its legend should now be clipped. Do not modify the verified HTML.

For this exact copy, the version 1 visual review declares `intro` and `close` clear with `numeric: null`. It declares `result` clipped and sets `numeric` to `{ "status": "conflict", "ocrText": "7", "reviewedText": "1" }`. The numbers are fixture declarations, not readings produced by OCR. Pass the copy and declaration to `scripts/visual-evidence.mjs` with the copy’s SHA-256, numeric slide ID `result`, and expected IDs `intro close result`. Expect exit `2`, with only `result` held for `legend-clipped` and `numeric-conflict`. The checker does not render or run OCR; the native layout check observes the clipping separately.

## Recorded local observation

Chrome `158.0.8127.88`, 1024 × 1440 CSS pixels, scale 1, offline. The live layout check required all three slides to be visible with non-overlapping vertical bounds, verified the title, statement, number and evidence label on the result, and captured a PNG for each view. The order changed from `intro → result → close` (`02 / 03`, result top 474.39 px) to `intro → close → result` (`03 / 03`, result top 814.39 px). The clipped copy retained that order and failed the legend bounds check. The exact private note text was absent from viewing bytes and rendered text in all three views.

| Exact item | SHA-256 |
|---|---|
| Editable Markdown | `f7d024a1a2f70ff614323cc9d9d2a5348b8eeb6d951310ce58b9bab49e7dcfc6` |
| Reviewed caption variant | `44b8d945a7b1cbf3b63c579806c5d8e8a987e42913fe017d0a637cb18404d90d` |
| Staged candidate | `fcb1bf4e3c593b4199b4be51b4cfc60038a087b0bc4c8aa9a9d3362f607fd167` |
| Unchanged held evidence | `2ad351b84b4e3856ac01502b73229c69d66bdabdbb3373fc116d5d791eaa446e` |
| Unchanged notes input | `c7031d00e47d0cc3f8d98b6c08c32c67f10f0d11d49a51d288620b1fa05bbba6` |
| Before HTML | `a6db288a7fadf50701b3498f02d9233813b70fbd936ce3e299dbbd4bcc2628aa` |
| Moved HTML | `73cd06b937fc8e71dd744fc94e51aaa554424c3fa2294e40face6227ec7e8dd1` |
| Clipped HTML | `a2311e7c0c0c1fbd9b547f392074027736b3f88514d88259c01182ec041e712f` |
| Clipped-copy declaration | `59790ed7f7269381b0b3e6efebd901ace7dfce3f0fb3ac98145b7b1cd20245eb` |
| Before PNG, this run | `ec076b2ba7bec5b451dd062090ea76266dc60366aa72f488b203e2eac5e099d9` |
| Moved PNG, this run | `70b51651fbc0797a017563d748dda4bbaf313ae530de41f7d6d1007a308fcb5a` |
| Clipped PNG, this run | `a58cd74139ff7cbf810dbc12e63e041c14043a44a9eec6c3d0ad41d54bd18242` |

PNG digests identify this observation; different browser versions or fonts can change them. This checks one synthetic HTML deck and viewport. It does not verify print pagination, a native presentation file, OCR accuracy, or release readiness.
