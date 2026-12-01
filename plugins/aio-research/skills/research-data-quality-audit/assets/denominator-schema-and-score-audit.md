# Local denominator and schema audit

Use these checks on small, fictional records to decide which comparisons the supplied definitions support. The module is opt-in, takes in-memory inputs, and does not run a pipeline, verify provenance, or grant access. From the repository checkout, run both sets of original and consolidated acceptance tests:

```sh
node --test test/research-data-quality-audit/scripts/check-denominator-and-schema-audits.test.mjs
```

## Observation and schema checks

| Helper | Supply | Read the result |
| --- | --- | --- |
| `auditChannels(channels)` | Two records with `id`, `viewDefinition`, `followUpDaysKey` (e.g. `14d`), `mature`, and separate `{ eligible, observed }` pairs for `view`, `completion`, and `retention`. For one bounded comparison, supply `completion.aligned` on each with a shared `basis` and subset counts. | Keep each stage's eligible denominator. Different view definitions or follow-up lengths block pooled lift; the helper never calculates lift. Immature retention keeps its counts but no rate or outcome label. The common-basis completion comparison is descriptive; the counts cannot verify that the subsets really were aligned. |
| `reconcileWindow({ total, nestedSubtotal, open })` | A total that already includes its nested subtotal, with `open` indicating whether follow-up is unfinished. | For total 10 and subtotal 4, report 10 and rate 0.4. With `open: true` the rate is provisional, not final. |

### JSON sample schema diff

`diffSamples(before, after, moves)`

**Supply:** Two parsed JSON samples and optional, nonoverlapping `{ from, to }` JSON Pointer moves. A move must map a path present only in the before sample to a path present only in the after sample.

**Read the receipt:** Lists changed paths and types, not values. Without a mapping the old and new paths are removal and addition. Arrays are compared by index; changed subtrees are summarized at the first changed path. Paths contain sample key names and must be screened before sharing. The diff describes samples, not a schema inferred for all records.

### Within-account rank

Invoke `rankAccount` separately for each roster with a fixed account, view definition, and window. A positive median yields descriptive within-account view-to-median ratios with local locators; ties share rank. A zero median yields no rank or lift. No pooled lift is computed.

## Cohort and score checks

| Helper | Supply | Read the result |
| --- | --- | --- |
| `auditActivations(cohorts)` | Two cohorts with `id`, `eligibleIds`, `activationIds`, `expectedEligible`, `tolerance` (absolute count), `loggingBasis`, and `retentionWindow`. | Count distinct eligible IDs, deduplicate in-roster activations by ID, and report excluded events and guardrail status. Out-of-tolerance counts or incompatible logging/window definitions block retention comparison. Matching definitions alone do not establish retention; no outcomes are supplied. |
| `diagnoseDropOff(channels)` | The channel records above. | Report observed completion counts and separate denominators. If rates differ, consider eligible exposure volume, audience relevance, and offer or completion friction. Recount at a common follow-up in matched intake and audience strata, then compare rates by offer within strata. Do not infer which hypothesis caused the gap. |

### Versioned score alignment

`auditScores(rows)`

**Supply:** Rows with `namespace`, `id`, `release`, `scoreBasis`, and a finite `score` or explicit `null` for unscored.

**Read the receipt:** Same ID in different namespaces stays distinct. A repeated scoped key is flagged and no score is chosen for it. Incompatible releases or score bases block pooling. `aligned` only describes the checked metadata and score presence; it is not a pooled estimate.

The [score adapter replay](metadata-adapter-replays.md) has separate original and consolidated observations: state the score basis in the original, and preserve `null` for unscored rows in the shared check. Treat duplicate-key, mixed-release and mixed-basis failures separately; no coercion or pooling.

### Observed horizon retention

Supply deduplicated, disjoint cohorts under one versioned outcome definition, one cutoff day, and one positive horizon. Call `retentionMatrix` with enrollment day, last observed day, and the measured outcome at that horizon. A cohort can include both eligible and unclassified entries. Unobserved, immature, or missing outcomes never enter the retained or nonretained denominator. A zero eligible count has no rate.

### Fully observed versioned retention

`auditVersionedRetention(definition, groups, reports)`

**Supply:** A `revision`, `unit: 'distinct-person'`, half-open integer-day `window`, and `denominatorLineage`. Give two disjoint group rosters (`id`, `eligibleIds`, `events` of `{person, day}`) and two reports with the same definition fields and keyed `totals` (`id`, `eligible`, `retained`).

**Read the receipt:** Count only distinct roster members with a return inside the window, noting repeated and out-of-roster events. Match both reports to the pinned definition and recomputed group totals by ID. If either report counts events, has a different window, uses a different revision or denominator lineage, or reports different totals, block comparison. This example assumes the declared window is fully observed.

This does not establish maturity or admissible outcomes under the separate observed-horizon rule.

`absent` means a required field or observation was not supplied; `unknown` means the available record does not establish an outcome or a comparison; `failed` means validation or a declared guardrail failed. An explicitly unscored or immature record is not a verified zero. A verified zero rate requires a zero numerator and a positive denominator; a zero denominator leaves the rate undefined (`null`). Here `verified` refers only to the supplied fictional record or count check, not independently measured data.
