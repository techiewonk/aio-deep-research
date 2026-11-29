# Replay a held metadata harvest

Use this check when two saved metadata batches overlap and the cursor for the next batch has expired. The check reads only the bytes you supply. It cannot contact a provider, renew a cursor, or fetch a paper.

## Run the synthetic replay

From the checkout root, using Node.js 22 or later:

```sh
node --test test/held-harvest-tombstone-replay.test.mjs
```

The first batch leaves `synthetic-page-2` pending. The second batch matches that checkpoint, repeats one observation, replaces its metadata with a newer observation, and records a tombstone for `record-02`. Another observation of `record-02` after the tombstone stays in history without reviving it; `record-020` is unaffected. A separate held receipt marks `synthetic-page-3` expired. The report keeps that cursor and the last good batch pin, with `complete: false`.

## Supply held inputs

The [checker](../scripts/check-held-harvest-tombstone-replay.mjs) exports `replayHeldHarvest({ first, second, expiry })`. Supply each input as `{ bytes: Buffer, sha256 }` with the independently recorded lowercase SHA-256 of those exact UTF-8 JSON bytes. Each input is capped at 64 KiB and each batch at 100 rows. Use date-only `YYYY-MM-DD` values and exact, case-sensitive synthetic identifiers and cursor labels. Do not supply credentials, full text, or live provider tokens. Malformed, mismatched, or unpinned inputs throw without producing a report.

- A batch has `{ source, page, capturedOn, parentSha256, requestedCursor, nextCursor, rows }`. The first uses `page: 1` and `null` for both parent and requested cursor. Omit `second` to inspect the interrupted checkpoint. The second uses `page: 2`, the same source, the first batch's exact pin, and its saved cursor. `nextCursor: null` is an explicit terminal batch; otherwise the cursor must advance.
- A metadata row has `{ id, kind: 'metadata', sourceDate, title }`. A tombstone has exactly `{ id, kind: 'deleted', sourceDate }`. `sourceDate` is the source's record datestamp, not the batch capture date. Both are kept in history, along with the originating page and pin.
- The optional expiry receipt has `{ source, afterPage: 2, batchSha256, cursor, observedOn, status: 'expired' }`. It must match the second batch's pin and saved cursor. It changes the resume state to `expired` without advancing the checkpoint or substituting a new cursor.

## Read the result

Each exact ID has one current observation and a history in receipt order. Repeats do not create another current record, and older same-kind observations do not displace newer ones. A tombstone takes precedence over metadata for that ID throughout the held replay: a later metadata observation is not proof that the source restored it. For live entries use only records whose `current.kind` is `metadata`.

`complete` describes the held sequence only: an explicit terminal batch can set it to `true`; a missing terminal batch or recorded expiry cannot. Pins verify byte identity, not provider authenticity, corpus completeness, or permission to retrieve anything. The checker does not save state to disk; retain the pinned inputs to replay the checkpoint.
