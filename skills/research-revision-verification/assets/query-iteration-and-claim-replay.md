# Replay held query iterations and report claims

Use this check to trace a draft and a candidate final report back to recorded search and source revisions. It works on a bounded local receipt, not a live search or a full report. A failed lookup is part of the search history, not evidence for the claim that prompted it.

## Prepare the receipt

Pass a plain JSON-shaped object to `checkQueryIterationAndClaimReplay` from the [local checker](../scripts/check-query-iteration-and-claim-replay.mjs). Set `schemaVersion: 1` and record the inclusive publication `cutoff` as `YYYY-MM-DD`.

1. Record exactly two `queries`, numbered 1 and 2, with unique IDs and `approval: "held-approved"`. The first `priorSha256` is `null`; the second equals the first `querySha256`. Hash the UTF-8 `JSON.stringify` of `[iteration, id, approval, priorSha256, query]` for each query pin. Keep these pins with the approval records, not just the latest query text.
2. Record two to eight `attempts`, with at least one from each query. Each has its own `id` and binds `targetId`, `queryId`, and `querySha256`. For `status: "checked"`, set `reason: null` and record `source: { publishedOn, sha256, text }`, hashing the exact UTF-8 source text. For `status: "failed"`, retain the reason and set `source: null`. A subsequent success is a separate attempt; do not overwrite the failure.
3. Supply separate `draft` and `final` reports, each with its matching `stage`, a `title`, and one to eight `claims`. Each claim has `id`, `text`, `attemptId`, `queryId`, `querySha256`, `sourceSha256`, and `span`. A supported claim in this fixture must match the held text verbatim at its zero-based, end-exclusive UTF-8 byte span. For a claim whose only attempted retrieval failed, retain the attempt and query pins but set the source pin and span to `null`.
4. Supply the held `audit`, or `null` if none exists. Record `draftSha256`, `finalSha256`, `scopeSha256`, and `verdict` (`pass` or `findings`). The checker returns the report and scope digests to identify what the audit covered: report digests bind the stage, title, and ordered claim projections; the scope digest binds the cutoff, ordered query IDs and digests, and ordered attempt records with dates and source digests. These are digests of the checker's field projections, not of arbitrary JSON file formatting or extra fields. Preserve old receipts. Changed digests identify the need for a fresh audit; they do not update its verdict.

## Read the result

In the synthetic example, the draft traces the west-desk hours to the first query and held source revision; the final uses the refined query and a different source revision. The annex lookup failed. Its claim remains `unresolved` in both versions, and an audit pinned to an earlier final report is `stale-audit`. A current audit alone still cannot clear that unsupported final claim.

In a separate check, omitting the unsupported claim from the candidate final leaves the draft and failed attempt intact. A current passing audit and a cited source dated on the cutoff yield `clear-on-held-records`. Changing only the report makes the audit stale; changing only the source date to after the cutoff blocks clearance even with a current passing audit. Inspect the claim reason (`after-cutoff`) separately from the gate blocker (`unresolved-final-claims`).

Treat malformed input as a failed check, not as a clean gate. The checker does not authenticate approvals, attest review independence, assess paraphrases, verify publication dates outside the held record, or authorize release. A trace confirms an exact text match to the pinned local excerpt, not the truth of the claim.

## Workshop spare card replay

In the `2ddbf6` workshop fixture, the first held query, `fold-cards`, checks the morning card. The draft `Card notes` traces “Card A is on the yellow mat.” to `first-read` on June 1, 2025. The second query, `latest-cards`, is pinned to the first and checks the updated card. `Workshop notes` traces “Card B is on the blue mat.” to `second-read` on the June 2 cutoff. Each claim carries its own query and source digests and an exact byte span. Keep `no-card`, the second query’s failed spare-card lookup, with its reason and no source or span.

- **Original:** Changing the final title after the audit leaves both main-card claims traced, but the unresolved spare-card claim and stale audit block the final. Removing only the unsupported final claim and auditing the exact candidate clears it on held records. Keep the original draft, unresolved draft claim and failed attempt.
- **Consolidated:** Verify both main-card bindings and the failed attempt on the candidate without the unsupported final claim. A title-only change yields `stale-audit`. Independently, change only the second checked source date to June 3 and rebind the audit; `after-cutoff` still leaves the final claim unresolved. A current passing audit does not settle the date issue.

The query approvals and the audit in this example are synthetic declarations; no search or review is initiated.
