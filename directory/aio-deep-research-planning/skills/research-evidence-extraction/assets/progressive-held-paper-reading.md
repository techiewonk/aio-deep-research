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

For a supplied answer to multiple subquestions, keep an exact selected quote, locator, and inspected scope for each independently. A copied answer still requires a relevance decision; leave an unsupported subquestion unknown in that scope rather than inventing a locator or treating it as absent.

## Two-audience evidence briefs

Use one held paper and independently pinned ordered page handoff in both views. Bind the handoff to the original digest and `pageCount`; each row has a physical `page`, `status`, `text`, `textSha256`, and one-based `headingLines`. Keep duplicate headings at their own page/line anchors. A `no-text-extracted` slot has empty held text and no heading locators; both views warn that it was unreadable. Keep `quote` and `experiment-limit` as exact lines, and `inference` and `question` as supplied annotations with `{ page, line }` or an unresolved marker. Only the deeper view adds supplied context. If supplied, the implementation excerpt has its own pinned bytes, caller-declared path and revision, `firstLine`, and `count`; both views retain that anchor or show `not available`. Neither view checks the native page tree, runs the code, or validates an inference.

## Chapter locators

Keep author assertions at their exact section locators. `text: null` leaves a section unresolved; a declared conflict pair is an analyst-inference edge, not a settled conflict. Separately, for a held edition declare inclusive printed-page windows, list held and unavailable pages in each chapter, and cite only located text. A chapter takeaway based on held excerpts does not cover an uncovered printed page. Use the [literal claim chart](held-priority-family-and-claim-locators.md#literal-claim-chart) for claim lines, not as a chapter locator.

## Scoped multisource briefs

Record direct observations with their locators; put a supplied tentative interpretation in a separate field. Count a denominator only when its recorded topic matches the question. External verification stays `not-run`. The chapter-map and brief snapshots use compact UTF-8 JSON with an independent digest and a 32 KiB limit. In these snapshots, zero-based end-exclusive offsets are JavaScript UTF-16: relative to the JSON field for a field locator, or to the entire held text field for a `line N` locator. Do not substitute the code-point convention of other evidence records.

## Line-level field ledger

For `readingLedger`, pin `{ sourceId, version, sha256, text }` and provide each paper's `availability` (`full-text` or `abstract-only`) and explicit field locators `{ line, quote }`. Use exact one-based LF or CRLF lines without separators. Keep unlocated fields and unsupported abstract-only assumptions pending. A match verifies the selected bytes, not the field assignment. It does not traverse or establish page coverage.

## Page coverage and resume

Keep the original and page-text pins separate, and retain every page disposition and any supplied section-export locator. Set an explicit reviewed cut for each window, not a keyword-based cut. Do not read denied or unavailable items. Resume without duplicating notes; quarantine prior notes if the original pin changes, and keep pending, unreadable, and excluded slots distinct.

For `readingSession`, use the same held revision and ordered physical-page inventory; `resumeAt` marks the first unread or unavailable slot. Carry fields, premises, and translations with their original selections; unknown fields stay pending and translations do not replace source evidence. `foundationBrief` consumes ordered same-revision sessions. Only entries declared `reviewed` and of kind `premise` enter the premise view; retain open author interpretations separately. Completion refers only to the declared held full-copy inventory, not appraisal. Review labels and page boundaries in these replays are input declarations, not a native appendix observation or proof of human review.
