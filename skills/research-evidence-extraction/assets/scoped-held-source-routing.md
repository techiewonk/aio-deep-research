# Routing questions to held sources

Use this procedure when the material is already held locally and you need to preserve which question each record belongs to. Choose the routes before replay. A DOI question can point to a held scholarly export; an institution-policy question can point to a held page. Keep their exact query IDs distinct, and record failures under the query that encountered them. No step searches, fetches, retries, decides what route to take, or verifies what a claim means.

## Record and replay

1. Keep the original question or query text alongside its exact `queryId` in your local notes. In a [mixed-source packet manifest](../scripts/mixed-source-evidence-packet.mjs), give each excerpt or failed attempt its own `decisionKey`. Keep `sourceId`, `sourceRef`, and `capturedOn` with the record. Record `publishedOn` separately; use `null` when it is not known. For each available excerpt, pin the entire held file's bytes and record its exact locator. Text spans are zero-based Unicode code-point offsets with an exclusive end.
2. Replay the full manifest locally and keep the resulting packet as the inventory. Only a `checked` record with `status: "available"` supplies an excerpt. A pinned snippet is still attribution only. Keep unavailable and failed records separate from successful captures, with their limitations and without citations.
3. To hand off two attributed candidates, make a second manifest containing just the checked page, its snippet, the metadata-only hit, and its failed fetch. Keep the four records and snapshot bytes unchanged. Replay that manifest and follow the [query-linked evidence brief](query-linked-evidence-brief.md) for declaration shape, framing, and invocation. Give the verbatim four-record packet and compact declarations independent, previously recorded SHA-256 pins. Keep the full packet with the brief: the brief emits one checked citation and does not carry the other excerpts or resolve conflicts. A fresh pin over changed input does not establish what was originally reviewed.

## What to preserve

| Held input | Required record |
| --- | --- |
| DOI and policy questions | Keep the scholarly export and policy excerpt under their respective query IDs, with exact references, capture dates, and a separate failure record for each branch. |
| Institution fields | Capture the name and founding date under different locators, even when they share one snapshot pin. Keep a field with no checked selection unknown. |
| Two supplied pages and one unavailable page | Keep both checked page selections and retain the unavailable record. Cite the known page's exact held excerpt, not the snippet that led to it. |
| Dated versions disagree | Keep both selections under the recorded source reference with their own dates, locators, and pins. Attribute each version separately; do not select a winner. A question with only an inaccessible link remains unresolved. |
| Mixed questions | Keep scholarly and general query records separate. Reuse the exact authorized snapshot without changing its pin or locator, and leave an unavailable branch incomplete. |

A checked excerpt identifies the recorded words, not whether the snippet or candidate is true. If the snippet and excerpt disagree, report the disagreement rather than treating the citation as confirmation. A missing publication date is not filled from capture time.

From the repository checkout root, run the local synthetic exercise and the underlying contract tests (Node.js; no network or additional dependencies):

```sh
node --test test/research-evidence-extraction/scoped-held-source-routing.test.mjs test/research-evidence-extraction/scripts/mixed-source-evidence-packet.test.mjs test/research-evidence-extraction/query-linked-evidence-brief.test.mjs
```
