# Revalidate work after an instrument revision

When an approved measure changes, preserve the old records for audit, but do not treat them as current. Reopen collection and downstream analysis; leave an independent literature appraisal complete if its own inputs are unchanged.

## Synthetic replay

The fixture represents a public aggregate survey with two made-up areas and no respondent records. The proxy changes from counts of yes responses about walking to a clinic to counts about taking a bus to a clinic. Neither proxy is validated, and the fixture supports no health inference. The replay checks dependency bookkeeping, not the adequacy of either measure.

- **Before feasibility review:** the access screen holds the handoff, collection waits for feasibility, and analysis waits for collection. The unrelated appraisal can still be selected for review.
- **Reviewed v1:** a separately recorded mock decision is bound to the v1 proxy and feasibility declaration. The seeded collection and analysis receipts are current only for their recorded dependencies. A proposed handoff alone is not a review decision.
- **Proxy v2, review pending:** replacing only the proxy leaves the old collection and analysis receipts stale. A v1 approval or feasibility review does not apply to v2, even if copied into the worklist. An explicitly pending v2 decision still blocks the chain. The independently completed appraisal remains current.

## Verify in a source checkout

From the repository root, with Node.js 22 or newer:

```sh
node --test test/research-workflow-routing/instrument-revision-dependencies.test.mjs
```

The fixture uses separate SHA-256 pins for the original and revised proxy bytes, the feasibility declarations, and the synthetic receipts. Checkpoint replay is bound to the original checkpoint bytes: a changed artifact yields `revalidation-required`; a mismatched receipt or unparseable worklist is rejected without a resume report. The feasibility checker rejects hash mismatches, malformed UTF-8, duplicate keys, and out-of-schema declarations. The readiness selector is exercised with fixture-generated worklists; its proposed selection is not authentication or authorization.

To resume real work, return to the instrument and feasibility owners for a decision covering the new revision. Recheck whether existing data are suitable or collection needs to be repeated, then rerun and verify dependent analysis against the new collection record. Keep the old decisions and receipts as history; do not re-pin them to make the checks pass. Leave any validity claim open until supported separately.
