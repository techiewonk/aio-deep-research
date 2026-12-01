# Derivative fidelity worklist

Use this offline check when several supplied documents restate the same frozen result. It compares declared claim fields and checks a few exact phrases in supplied excerpts. It does not extract claims from arbitrary prose, decide whether a claim follows from evidence, author a summary, or publish any candidate. Keep drafts offline regardless of the receipt status.

From the checkout root, pipe a local UTF-8 JSON worklist into `node skills/research-claim-audit/scripts/check-derivative-fidelity-worklist.mjs`. Run the fictional examples with `node --test test/research-claim-audit/scripts/check-derivative-fidelity-worklist.test.mjs`.

For compatibility with v0.2.0, `node skills/research-claim-audit/scripts/check-derivative-fidelity-worklist.mjs` still accepts the same worklist on stdin.

## Prepare the worklist

Use `schemaVersion: 1`, `kind: "derivative-fidelity-worklist"`, and nonempty `results` and `drafts` arrays. Prepare a new worklist when a held result, draft, or brief changes.

- Each canonical result has a unique `resultId`, exact `revision` and `locator`, and held source `text`. Attach the required `population`, `uncertainty` and `limitation` phrases, exact `quotation` text, integer `count` and `denominator`, `relation` (`association` or `causation`), and `certainty` (`tentative` or `certain`). Set `display` to `{ "amount": "1.50", "unit": "s" }` or another bounded decimal in seconds (`s`) or milliseconds (`ms`). Use the already approved displayed value, not the unrounded estimate. Unit conversion is exact and never rounds again.
- Each occurrence has a unique `id`, a `brief` label, the shared `resultId`, exact draft `revision` and `locator`, and excerpt `text`. Record what the excerpt actually says in `observed`: `population`, `quotation`, `count`, `denominator`, `display`, `relation`, and `certainty`. Omit an absent count, denominator, population, or quotation; never fill it from the ledger. Supply different result IDs for different cohorts or result definitions.
- Optionally attach brief-specific `vocabulary: { "approved": [...], "prohibited": [...] }` and a positive integer `wordLimit`. Words are runs of Unicode letters or digits. The prohibited terms and required phrases are matched as consecutive case-insensitive words; punctuation separates words. Approved vocabulary is retained for review, not required to occur. Quotations must match exactly. For a short summary, supply the proposed condensation, not just a word count, and retain the required qualifiers in it.

## Read the receipt

A well-formed worklist yields a receipt containing the input SHA-256, occurrence findings with both draft and source locators, and differing declared counts grouped by result ID. Exit `1` means blocked; each finding identifies the affected occurrence. Exit `0` means `declared-fields-match` only. A structurally invalid worklist yields an error and exit `2`, without a receipt. The receipt does not contain or send a platform post.

A matching receipt does not prove the supplied excerpts, extracted fields, exact phrases, locators, or revisions are accurate or complete. For example, phrase presence cannot establish that a caveat governs the right sentence. Inspect the held source and draft to settle those questions and any unresolved findings. The checkout tests use fictional evidence and do not establish any external access, human review, approval, or publication.
