# Read one held paper at the depth the question needs

Use this replay after identifying a paper version and retaining authorized local records for it. Keep metadata, the heading index, and exact passages separate; an identity question should not load the index or the text. The replay does not search, download, parse a full paper, or infer that a passage supports a claim.

## Prepare the held records

Record the paper ID and version first. Pin the exact bytes of its metadata and heading index separately with SHA-256. Verify each heading and passage locator against that version before recording it. Do not silently rebuild pins from replacement copies during replay.

| Record | UTF-8 contents | Pin |
| --- | --- | --- |
| `metadata` | JSON object: `schemaVersion: 1`, `paperId`, `version`, `title` | `paper.metadataSha256` |
| `heading-index` | JSON object: `schemaVersion: 1`, `paperId`, `version`, `sections` | `paper.headingsSha256` |
| `exact-passage` | Exact text of one retained passage, including whitespace | `passageSha256` in that section's index entry |

Each `sections` entry has a unique `sectionId`, a verbatim `heading`, a one-based physical `page` number, a one-based `paragraph` number within that heading on that page, and `passageSha256`. The index describes the held selections; it is not a claim of complete paper coverage. The replay checks the pins and the recorded paper/version binding, not whether somebody transcribed the original page correctly. Use at most 16 sections, with limits of 4 KiB of metadata, 16 KiB of heading index, and 4,000 bytes per passage.

## Run two questions against the same pin

Import [`readHeldPaper`](../scripts/check-progressive-held-paper-reading.mjs) into local Node code. Supply a synchronous `read({ paperId, version, level, sectionId })` that returns a `Uint8Array` (or `Buffer`) for that exact record, or `null` if unavailable. Only passage routes have a `sectionId`. Read lazily, enforce size limits when obtaining the bytes, and never configure this reader to search for another copy. A digest mismatch or invalid record is an error, not an unknown result.

```js
const identity = readHeldPaper({ paper, read, question: {
  id: 'q1', kind: 'identity', query: 'What is the title of this held version?',
} });
const evidence = readHeldPaper({ paper, read, question: {
  id: 'q2', kind: 'passages', query: 'What did Methods report and what can we verify about Limitations?',
  sectionIds: ['methods', 'limitations'],
} });
```

For a synthetic copy of *Synthetic Tile Count* pinned to `v2`, the first receipt stops at `metadata` with `identity-confirmed`. The second reads `metadata` → `heading-index` → `exact-passage` for `methods`. It records `2. Methods`, physical page 3, paragraph 2, and the exact text `We counted 12 blue tiles on the second pass.` followed by a newline. The located passage is `not-reviewed` for claim support.

If `limitations` is not in the held `v2` index, record `unknown` (`section-not-in-held-index`) and stop with `requested-evidence-unresolved`. This does not establish that the full paper has no such section. A held `v1` containing Limitations is not a substitute. If `v2` lists a heading but its passage is unavailable, keep the `v2` locator and record `held-passage-unavailable`, without inventing an excerpt. Retain each question's ordered trace alongside its receipt so a reviewer can see why reading stopped.
