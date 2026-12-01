# Replay revision checks on a fictional kite inventory

Run `node --test test/research-revision-verification/scripts/check-docx-review-records.test.mjs` from the source checkout with Node 22.17 or later. The `original` and `consolidated` tests are separate observations, even when two cases share a consolidated criterion. They use fictional records and first-party byte fixtures only.

## Document and tracked revisions

[Markdown findings](document-and-table-declaration-review.md#markdown-document-findings) · [HTML table declarations](document-and-table-declaration-review.md#html-table-declarations) · [Tracked and inferred projections](docx-copy-and-tracked-revision-fixtures.md#tracked-and-inferred-projections)

## Findings, assignments and bounded copy edit

[Proposal, dispute and agreed action](finding-disposition-records.md#proposal-dispute-and-agreed-action) · [Exact revision and review separation](review-assignment-reconciliation.md#exact-revision-and-review-separation) · [Tracked copy scope and protected anchors](docx-copy-and-tracked-revision-fixtures.md#tracked-copy-scope-and-protected-anchors)

The checker module is a fixture library, not a general Markdown, HTML, XML or DOCX parser. It expects the literal fixture dialects and bounded, uncompressed DOCX packages emitted by the replay. It does not follow relationships, run an Office editor, validate rendering or authorize release or delivery.

The replay uses original fictional fixtures, not upstream bodies or execution.
