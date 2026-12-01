# Local checks for comparability and lineage

Use these checks on small fictional teaching or administrative records before comparing outputs. Each check returns a local receipt, not a validation of an instrument, dataset, or causal claim. The helpers take in-memory data, do not change the inputs, and do not collect records.

## Format snapshot comparison

From the checkout root, this example compares two aggregate bulletin snapshots. The poster total rose by three; the other format is absent from the second period, so there is no comparable overall trend.

```sh
node --input-type=module -e "import {compareFormatSnapshots} from './skills/research-data-quality-audit/scripts/check-batch-occurrence-recording-and-retention-audits.mjs'; const first={period:'p1',measure:'count-v1',days:14,formats:[{format:'poster',total:12},{format:'notice',total:3}]}; const second={period:'p2',measure:'count-v1',days:14,formats:[{format:'poster',total:15}]}; console.log(compareFormatSnapshots(first,second));"
```

### Matched format and period

`compareFormatSnapshots(left, right)`

**Supply:** Distinct period labels (`period`), measurement revision (`measure`), period length (`days`), and one `{format, total}` per observed format in each snapshot.

**Read the receipt:** Compare shared formats only when the metric and period length agree. List formats observed on just one side; do not fill an absent count with zero. An explicit observed zero is a count, not a missing format. `comparable` describes the checked basis and coverage, not the direction of a pooled trend.

Missing formats are distinct from equal-direction changes of a stored series.

## Decide what can be compared

- [Crossed batch contrast](#crossed-batch-contrast)
- [Credited occurrence intake](#credited-occurrence-intake)
- [Disposition-aware export reload](study-chunk-and-export-compatibility.md#disposition-aware-export-reload)
- [Format snapshot comparison](#format-snapshot-comparison)
- [Fully observed versioned retention](denominator-schema-and-score-audit.md#fully-observed-versioned-retention)

### Crossed batch contrast

`auditBatchSignal(rows, {batches, groups})`

**Supply:** Two ordered batch labels and two ordered group labels; rows with unique `id`, `batch`, `group`, and a small integer `value`.

**Read the receipt:** Check all four cell counts first. With equally sized, nonempty cells, subtract each batch mean and add the grand mean. `before` and `after` report second-minus-first marginal mean differences on both axes. A toy preservation result requires reduced absolute batch contrast and a nonzero group contrast unchanged within numerical tolerance. A confounded design has no corrected rows; its two raw contrasts cannot identify separate effects. Unequal cells are outside this checker’s scope.

### Credited occurrence intake

`auditOccurrenceIntake(dataset, policy)`

**Supply:** A saved fictional catalog with `id`, `query`, `attribution`, `license`, and `rows`; each row has `id`, `match`, `taxonId`, `date` (`YYYY-MM-DD`), `latitude`, `longitude`, `uncertainty`, and `area`. Set `asOf`, `maxUncertainty` (in the same declared units), and `effortByArea` (`area`, `visits`).

**Read the receipt:** Hold non-exact matches, invalid or future dates, out-of-range coordinates, over-threshold uncertainty, and rows from undeclared or unsampled areas. Never swap coordinates automatically: reversal can leave both numbers in range. Retain the query and credit on the receipt; unequal or zero declared effort makes retained rows `coverage-limited`, not invalid. Equal visits do not establish representative coverage. Match labels and licensing are supplied, not verified here.

For the field-card replay, keep opaque card receipt IDs distinct from the occurrence labels used for duplicate checks. Quarantine every member of a repeated occurrence key and retain credit for the dataset. This is not taxon resolution, a Darwin Core validator, or an estimate of sampling bias.

## Reuse the stage and cohort checks

For fictional notices with equal observed reach but different eligible follow-through, use [the local denominator audit](denominator-schema-and-score-audit.md) for stage-specific eligibility and any bounded common-audience comparison, rather than one overall conversion rate.

When follow-up is incomplete, use [the retention matrix](alignment-and-eligibility-audit.md) for the observed-horizon eligibility rule, not the fully observed versioned-report comparison.

Compound-specific canonicalization, descriptor replay, and scaffold grouping remain outside these local checks. A generic join by ID would not demonstrate that the upstream identities or descriptors were correct.
