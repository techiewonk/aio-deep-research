# Fictional baseline and model tables

Use this contract for the local two-arm, two-model fixture only. As in the paired table renderer, the ledger is the source of truth, missing values are not zeros, and each view carries its source digest. The paired-summary and randomization exporters use different input formats and remain unchanged.

## Baseline table and callout

`baselineTable(cohort, expectedSha256)` takes a version-one `fictional-cohort` with rows keyed by unique IDs. Each row declares arm A or B, `minutes`, `points`, and `tray`. Use explicit `null` for missing values and declare all tray levels, including unused ones. Both arms must be present. The returned Markdown and structured counts show pooled and arm-specific totals, usable values, and missing values for each variable. Divide missing counts by that scope's total and tray-level counts by the usable tray N. With no usable trays, the percentage is undefined, not zero. Correlation uses only rows with both numeric values and labels that pairwise N separately; correlation is undefined with fewer than two pairs or no variation.

`baselineCallout(cohort, expectedSha256, { scope, level, language })` formats one tray cell in English (`en`) or Chinese (`zh`). The callout carries the cell identity, count, denominator and ledger digest. `auditCallout` rejects deviations from that same cell and rendering; it is not a general prose parser. For example, B has three rows but only one usable tray record, so the round-tray statement is 1/1, not 1/3.

## Linked model table and companion panels

`modelReview(ledger, expectedSha256, cohort, cohortSha256)` takes a version-one `fictional-model-review` pinned to the cohort digest. It reads two supplied model records, each with its own model ID, estimator, sample IDs and N, fixed-effects label, fit measure, uncertainty basis and two ordered term results. Clustered uncertainty requires the cluster label and count. The output keeps full numeric values in the structured table, formats estimates and SEs to two decimals in the LaTeX fragment text, and emits companion panel data keyed by panel label and model ID. The significance mark uses the supplied p value with a strict 0.05 cutoff; the fixture does not derive p values from SEs or fit models.

Use sample membership, not the equality of Ns, to decide whether columns report identical samples. Report each N and the overlap. The structured balance summary gives arm totals, usable minutes N and mean minutes within each model's sample. The rendered notes name the comparison group, sample difference, estimators and uncertainty bases. `auditModelReview` rebuilds the expected views from the pinned ledgers and rejects edits to table content, companion data or fragment text. It does not render a figure, invoke Stata or a notebook, compile a manuscript, measure typeset width, or verify vector export or readability.

## Checkout replay

Digests refer to UTF-8 bytes of `JSON.stringify` output with the fixture's key order. Pass the expected digest from the frozen input, never one regenerated from a candidate edit. From the repository root, replay the shared fixture with:

```sh
node --test test/research-statistical-tables/baseline-denominators-and-linked-model-tables.test.mjs
```
