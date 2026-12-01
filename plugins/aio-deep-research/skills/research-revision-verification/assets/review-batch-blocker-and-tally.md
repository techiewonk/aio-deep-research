# Review batch blockers and current finding tally

Use this opt-in sidecar when one local result must distinguish a genuinely absent optional source from an unreadable required source and count repeated findings on the current bytes. Keep using the scoped-review checker for multi-path lens receipts. The sidecar does not change that checker's inputs, statuses, or malformed-input handling.

```sh
node skills/research-revision-verification/scripts/check-review-batch-blocker-and-tally.mjs ARTIFACT-DIRECTORY REVIEW-RECORD
```

Select a trusted, quiescent local directory and a local UTF-8 JSON record. No candidate file is executed. The record has `kind: "review-batch-blocker-and-tally"`, `schemaVersion: 1`, and `batches` (at most 32; at least one required). Each batch has a unique `id`, a boolean `required`, one relative `path` (use `/` separators), and a `receipt`. A receipt is either `null` or an object with `sha256` (the exact bytes the reviewer read) and `findings` (at most 32 entries; use `[]` if none). Each finding has an `id`, one-based `line`, and `text` (the exact nonempty line without its terminator, up to 512 characters). Use lower-case ASCII IDs with digits, hyphens, or underscores, starting with a letter or digit. Pin the receipt from the reviewed copy, not by hashing the current file to make an old receipt pass.

| Batch status | Interpretation |
| --- | --- |
| `current` | The artifact matches the receipt and the receipt declares no findings. |
| `optional-absent` | An optional path is absent and there is no receipt. |
| `missing-path-batch` | The artifact is readable, but there is no receipt. |
| `missing-artifact` | The path is absent despite being required or cited. |
| `unreadable-artifact` | The path ends in a directory instead of a file, or access to it is denied. |
| `stale-read` | The artifact's current digest differs from the receipt; its findings do not enter the tally. |
| `findings` | The receipt matches the current bytes and every reported line matches its stated text. |

The JSON result gives a record digest, per-batch status and digests, blocking batch IDs, and `currentFindingCount` with the exact `currentFindings`. Repeated reports of the same ID and exact path, digest, line, and text count once, with all contributing batch IDs. Different IDs at the same anchor stay separate. One current ID with conflicting anchors is invalid.

Exit `0` means `clean` within the supplied batches; only `current` and `optional-absent` are nonblocking. Exit `1` means `blocked`, even if the tally is zero. Exit `2` means invalid input or inspection failure, with no JSON result. Duplicate keys, unknown fields, traversal, links, oversize inputs (more than 1 MiB per file), and mismatched current anchor text are not converted into readiness results. The tally checks receipt identity and anchors; it does not establish reviewer independence, finding correctness, or release readiness.
