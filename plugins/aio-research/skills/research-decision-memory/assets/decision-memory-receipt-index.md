# Local decision-memory receipts

Use the [synthetic fixture index](verified-fragment-fixtures.md) to find the current checkout references, or go directly to the relevant check:

- [History (`lookupHistory`)](project-scoped-decision-lookups.md#history)
- [Campaign (`campaignReceipt`)](campaign-status-receipts.md#recorded-budget-and-attempts)
- [Evidence retrieval (`evidenceReceipt`)](project-scoped-decision-lookups.md#evidence-retrieval)
- [Effective-date lookup (`factAt`)](project-scoped-decision-lookups.md#effective-date-lookup)

From the checkout root, run `node --test test/research-decision-memory/scripts/check-project-scoped-decision-receipts.test.mjs` for the original R44 synthetic replay. The existing [receipt checker](../scripts/check-project-scoped-decision-receipts.mjs) reads supplied records and bytes; it does not store decisions, run a branch, or grant approval.
