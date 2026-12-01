# Audit held records before handoff

Use these checks after the first dataset profile, before producing a rank, joined brief, transformed table, or feature handoff. Keep the declared input contract independent of the candidate. Record failures with the affected outputs and leave unperformed checks open.

From the repository checkout root, use a trusted Node.js 22 or later:

```sh
node --test test/research-data-quality-audit/scripts/check-toy-record-evidence-and-lineage.test.mjs
```

The replay calls the import-only [toy checker](../scripts/check-toy-record-evidence-and-lineage.mjs) with fictional classroom and administrative records. It has no I/O beyond the test runner and does not establish authority, verify real measurements, run a model, or export data. Digests here bind UTF-8 `JSON.stringify` representations of the stated records in their declared member and array order, not original file bytes or signatures. Do not regenerate an expected pin from the candidate under review.

## Measurement identity and rank sensitivity

See [Measurement identity and rank sensitivity](measurement-identity-and-rank.md#measurement-identity-and-rank-sensitivity).

## Exposure on a frozen panel

See [Exposure on a frozen panel](frozen-panel-exposure.md#exposure-on-a-frozen-panel).

## Cleaning decision and final report

See [Cleaning decision and final report](cleaning-decision-replays.md#cleaning-decision-and-final-report).

## Coordinate and feature lineage

- `auditIntervals`: [Coverage against pinned classroom slots](pinned-slot-coverage.md#coverage-against-pinned-classroom-slots).
- `auditFeatureRows`: [Feature row lineage](feature-row-lineage.md#feature-row-lineage).

## Saved snapshot comparability

See [Saved snapshot comparability](saved-snapshot-claim-gates.md#saved-snapshot-comparability).
