# Review context and handback

Keep three records separate: a review request and its response, a producer check, and a handback proposal and its attempt. A late response belongs to the requested revision. A passing producer check does not complete a review request, and a matching digest does not prove independent review or delivery.

## Check a local record

From the skill directory, run `node scripts/check-review-context-and-delivery.mjs PRIOR CURRENT RECORD`. Use trusted, stable local files. The checker reads two distinct candidate files (up to 1 MiB each) and one JSON record (up to 256 KiB). Use lowercase SHA-256 hex strings and short opaque IDs and labels.

- Set `kind: "review-context-and-delivery"`, `schemaVersion: 1`, `runId`, `priorSha256`, and `currentSha256`. The revision digests must match the supplied bytes. A revision pin in the records below is the pair `runId` and `candidateSha256`.
- `requests` holds up to 64 entries. Each request has a revision pin, unique `id`, `reviewerLabel`, one to 32 distinct `claimIds`, and `response: null` while queued. A response repeats the original revision pin, `requestId`, and `reviewerLabel`. It has a `recordedOn` date (`YYYY-MM-DD`), a `state` of `responded` or `unavailable`, and `observations` (empty for `unavailable`). Each observation names one requested `claimId`, gives a `verdict` (`accepted` or `rejected`), and has `evidence` with its original revision pin, `claimId`, `reviewerLabel`, and `sha256`.
- `producerCheck` is `null` or has a revision pin, `state` (`passed` or `failed`), and `evidenceSha256`. This records a producer's check only.
- `handback` is `null` or has a `proposal` with a revision pin, `id`, and `destinationLabel`, plus `attempt: null` until there is an attempt record. An attempt repeats the revision pin, `proposalId`, and `destinationLabel`. It has `state: "failed"`, `failureCode`, and `receiptSha256: null`, or `state: "receipt-recorded"` and a `receiptSha256`. A mismatched attempt remains visible as `stale-attempt`; it does not complete the proposal. `receipt-recorded` is a matching declaration, not proof of receipt by the intended party.

Exit 0 means the record was readable and structurally valid, **not** that the review or handback succeeded. Exit 2 means invalid or unreadable inputs. A response with mismatched pins is stale; a matching response with missing or stale claim evidence is partial. A newer date never overrides an old evidence pin. A response with a current rejection can be recorded as `responded`; that is task status, not finding closure. For each current request, `restartPoints` lists the exact request and claim to revisit and why, including rejections and unavailable contexts. Preserve both candidate files and the record whose `recordSha256` is reported. Obtain fresh evidence for the open claim against the current revision; don't change the old pins or erase dissent.

Use [the bounded round checker](../scripts/check-bounded-review-rounds.mjs) separately for required finding closure. At the cap, a same-digest receipt from a different run, a current partial receipt, and an absent required check remain unresolved. Neither checker inspects the cited evidence contents, authenticates reviewer labels or actual independence, performs handback, proves delivery, or authorizes release.

## Synthetic checks

From the source checkout, run `node --test test/research-revision-verification/scripts/check-review-context-and-delivery.test.mjs test/research-revision-verification/bounded-review-rounds.test.mjs`. The cases cover a late v1 response with v2 still queued, exact partial claim coverage and an unavailable context, a v2 producer check with failed handback, a stale v1 observation beside a current rejection, and a newly dated response with stale evidence and no second context. The existing bounded-round case checks the shared cap condition separately.
