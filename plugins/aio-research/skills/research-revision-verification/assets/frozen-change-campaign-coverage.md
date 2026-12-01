# Frozen change campaign coverage

Use `reconcileCampaign(index, frozenSha256, report)` from the [grouped revision checker](../scripts/check-frozen-campaign-and-deck-revision.mjs) to account for every item in a frozen change index. The function compares supplied records; it does not verify the cited evidence or confirm completion.

## Freeze the work before adjudication

Record the ordered index and keep its SHA-256 independently of the report. Hash the UTF-8 bytes of `JSON.stringify(index)`, preserving both array order and object member order; do not sort or reserialize with different formatting. Each row has `id`, `revisionSha256`, and `findingKey`. Keep change IDs unique and use the finding key to identify the underlying finding even when several change IDs refer to it.

## Classify each report row

Supply `id`, `revisionSha256`, `outcome`, `reason`, `evidenceSha256`, and `duplicateOf`. The ID and revision pin must match the frozen row.

- `closed` and `unresolved` require evidence pins. At most one such canonical row may exist per finding key.
- `duplicate` requires an evidence pin and a `duplicateOf` that points directly to a reported `closed` or `unresolved` row with the same finding key. A duplicate never increases the closed count.
- `uninspected` uses `evidenceSha256: null`. A missing report row becomes `uninspected`, with a reason and no evidence pin.

Use `duplicateOf: null` for every non-duplicate. An unknown ID, stale revision, repeated row, or invalid duplicate is an input error, not another outcome.

## Read coverage separately from completion

A returned `reportStructure: valid` means the supplied rows passed validation. Read `rows` in frozen order and check `blockers`: any unresolved or uninspected row makes `declaredCoverage` `blocked`. When no blockers remain the result is `accounted-for`, not independently verified. Both `evidenceVerified` and `campaignCompletionVerified` remain false.

See the [fictional campaign replay](frozen-campaign-and-deck-revision.md#frozen-change-campaign) for the shared checkout test and its declared coverage cases.
