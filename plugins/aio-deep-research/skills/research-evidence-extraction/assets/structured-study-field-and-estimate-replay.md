# Replay structured study evidence

Use the [local checker](../scripts/check-structured-study-field-and-estimate-replay.mjs) to replay field selections from an already reviewed structured derivative. The fixture uses fictional papers about sorting wooden shapes. Run from the repository root:

```sh
node --test test/research-evidence-extraction/structured-study-field-and-estimate-replay.test.mjs
```

## Prepare the derivative

Supply each function with `artifact: { bytes, sha256 }` (either directly or in the per-study input listed below). `bytes` is a UTF-8 JSON `Buffer` of at most 64 KiB; `sha256` is the independently recorded digest of those exact bytes. Record `schemaVersion: 1`, `id`, `revision`, `depth` (`full-text` or `abstract-only`), and up to 32 `sections`. Each section has an `id` unique in the derivative, `experiment`, `kind` (`abstract`, `methods`, or `results`), one-based physical `page`, printed `label`, and up to 32 keyed `fields`. Abstract-only derivatives can contain only abstract sections. Each returned field carries the derivative digest, source and revision, and page, label, section ID, section kind, and field key.

| State | When to record it |
| --- | --- |
| `reported` | A reviewed source states the value. Include `value` and, for numeric values where relevant, `unit`. |
| `unreported` | The reviewer checked the relevant full text and did not find the field. |
| `unavailable` | The reviewer could not inspect the part needed to resolve the field. For an abstract-only record, a missing methods detail is depth-limited, not evidence that the full text omits it. |
| `not-applicable` | The reviewer determined the field does not apply. |

Do not include a value or unit for the last three states. For a missing field, use the locator of the reviewed context where the limitation was recorded; it is not a citation to a value. An unlisted field is an error, not a missingness decision.

For the separate page-text field receipt, require source revision, physical page, exact page-text digest and quote, with zero-based Unicode code-point offsets and exclusive end. Withhold values from unversioned, truncated or abstract-only inputs in that receipt. `not-reported-in-reviewed-span` requires a declared reading and a verified locator within that span; it does not describe the full document or assess support.

## Select or compare records

- `extractFields(artifact, requests)` selects exact `{ experiment, section, field }` references and returns JSON-serializable records without changing their states. `indexEvidence` puts only reported fields in `bank` and missing fields in `gaps`. `normalizeLength(field)` retains the located report and adds a separate millimeter value and factor for `mm` or `cm` only.
- `extractEstimate(artifact, { experiment, section, comparator })` follows the results section's `comparisonSection` to a methods section in the same experiment. It checks the requested comparator against the reported one and returns the located comparator, estimate, and variance fields.
- `extractOutcomes(artifact, requests)` uses `{ experiment, section, kind }` and checks `kind` against the results section's `outcomeKind`. Each result keeps its located `followUp` plus the fields for that kind: binary (`arm`, `events`, `denominator`), continuous (`arm`, `n`, `mean`, `sd`), or time-to-event (`contrast`, `hazardRatio`). Missing denominators stay missing; no outcome statistics are calculated.
- `compareSplitUnits(inputs)` takes `{ artifact, experiment, methods }` per study and blocks direct comparison on differing or missing `splitUnit` values. Matching split units are not a general comparability decision. `collectEstimates(inputs)` also requires `results` per study and the results-to-methods link. It keeps each located `measure`, `estimate`, `method`, and comparison `population`; it neither pools nor picks a preferred value.
- For the shared-table check, the fixture uses the [existing table checker](../scripts/check-held-study-snapshot-and-media-receipts.mjs) on the same pinned derivative. It checks experiment identity before returning any state at the requested table row.
- For a distinct nonmedical imaging definition comparison, retain both locators with sample set, modality, task, evidence stage, and metric name, definition, units, split and page labels. Withhold comparison if a compared label or definition differs. Matching labels do not establish equivalence; a benchmark does not establish deployment evidence.

The checker validates selected relationships in held derivatives. It does not establish permissions, verify the derivative against a native paper, decide whether a claim follows, or review how a study was conducted.

## Reported and calculated estimates

Keep reported and calculated estimates separate even for the same outcome. Retain revision, group direction, measure, scale and report locator. For a derived success-proportion ratio, link each count and denominator definition to its own cell: with group A successes/other `a,b` and group B successes/other `c,d`, record `(a/(a+b))/(c/(c+d))` and the exact inputs. A zero or invalid denominator gives no ratio or invented continuity correction. Disputed denominators leave calculations provisional and excluded from pooling. The collector above does not calculate, pick, or pool estimates. Even an eligible estimate does not authorize pooling.

## Design fields and pilot recoding

Freeze the pilot codebook, applicability decisions and each located value. Keep the prior receipt and change reason; rerun only affected fields on both pilot records. Assignment studies retain arm-specific baselines and denominators; observational studies retain cohort size without inventing arms. Abstract-only depth can leave a required field unavailable, and conflicting located counts stay unresolved. A located zero is not missing. Keep labels, report counts and indicators distinct with their units, scope and locators. Counts without denominators do not establish rates; incompatible populations, periods or units do not support pooling. These fictional decisions establish no clinical or registry conclusion.

## Literal proposals and comparison cells

Check proposals only against the whole exact fixture line: `field: value unit.` or `field: value unit at condition.`. Require the source ID and UTF-8 digest and a zero-based, end-exclusive Unicode code-point span. Malformed JSON, wrong field types, missing units and unsupported assertions are separate states. Try at most the first two eligible proposals in order; repaired syntax alone does not establish support.

For comparison cells, select a sole matched candidate with its locator. An ambiguous cell retains candidate locators and no selected value. An empty candidate list yields a null `not-found` cell, not absence from the document. The same literal check serves both cases; neither is general entailment or completed reviewer adjudication.
