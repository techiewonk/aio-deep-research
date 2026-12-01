# Study-level meta-analysis replay

Use this local replay to check that a pooled caption, forest data, and diagnostic coordinates are all derived from the same study-level ledger. The fixture models fictional sorting-tray comparisons. From the checkout root, run:

```sh
node --test test/research-statistical-analysis/scripts/check-study-effect-ledger-and-meta-analysis-exports.test.mjs
```

## Build the ledger

`buildMetaLedger(studies, contract)` accepts one declared independent log-ratio estimate per study. Specify the common baseline, outcome, and ratio measure; do not combine unlike outcomes or ratio measures just because they share a log scale. Reversed comparisons negate the log effect and reciprocate and swap the ratio interval endpoints. The log-scale standard error is unchanged. Keep excluded IDs, supplied numeric values, and reasons in the ledger; unresolved scales and zero standard errors never contribute to the pool. Duplicate study IDs stop the replay rather than silently double-counting an estimate.

Use fixed-effect weights `w = 1 / SE²`. The pooled log effect is `sum(w × effect) / sum(w)` and its standard error is `1 / sqrt(sum(w))`. Form a normal 95% interval on the log scale using `±1.96 × SE`, then exponentiate the estimate and endpoints for ratio display. Record `Q = sum(w × (effect − pooled effect)²)`, `df = k − 1`, and `I²` as a fraction: zero when `Q ≤ df`, otherwise `1 − df / Q`. The fixture's hand reference is a pooled log effect of `0.375`, log bounds `[0.179, 0.571]`, and `Q = 24.5` on 3 degrees of freedom.

## Check the derived records

- **Caption:** `captionRecord` creates structured values for the pooled estimate, interval, and heterogeneity. Use `captionMismatches` before rounding for display. A caption with one study's bounds in place of the pooled bounds fails even if its pooled estimate is correct. This check does not parse free text.
- **Forest:** `metaExports` uses the existing forest CSV and log-ratio projection, with one row per accepted study and one overall row. The exclusions travel with the export but do not become plotted effects. `verifyMetaExports` checks the numeric rows, ordered plot geometry, diagnostics, and exclusions against the ledger.
- **Baujat:** Each study's horizontal coordinate is its contribution to `Q`. Its vertical coordinate is the squared change in pooled log effect on omitting that study, divided by the variance of the leave-one-out estimate. Keep the omission estimate and both coordinates in the numeric contribution record. A large contribution does not by itself justify dropping a study.
- **Radial:** Use `1 / SE` on the horizontal axis and `effect / SE` on the vertical axis, after harmonizing direction. Join coordinates to the ledger by study ID, not by coordinate or row label guessed from a display.

The pool digest identifies the frozen derived ledger, not the authenticity or provenance of underlying records. This replay implements no random-effects fitting, outcome selection, or study appraisal. The fixed-effect interval is a reference calculation, not a recommendation to use a common-effect model when studies disagree. The small-study bias check is explicitly not performed; this records a limitation, not evidence of no bias.

## Binary zero-cell forest

For the fictional activity studies, the four cells are successes and failures in the first arm followed by successes and failures in the second. Declare the zero rule before calculating: add `0.5` to all four cells of a study only if a cell is zero. A missing arm blocks calculation. Form each log odds ratio and use the sum of reciprocal cells as its variance. Use [the shared log-scale pooling and display rule](study-effect-ledger-and-meta-analysis-exports.md#build-the-ledger). Study odds ratios are `1/81` and `4`; the overall log estimate is `(81 log(1/81) + 320 log(4))/401` with variance `360/401`. Each one-study subtotal inherits its study's estimate; the overall row is not a subtotal.

Keep CSV row ID, label, kind, subgroup, correction, estimate and endpoints. Audit the forest projection against the CSV before rendering: a ratio of `1` is the null line, both endpoints and the point are mapped on the log axis, and a renaming, reorder, or kind change blocks output. The small monochrome SVG is a fixture for checking marks against rows, not a publication renderer. The fixed-effect computation is an arithmetic reference, not evidence that an underlying common-effect model is justified.

Use the direction rule in [Build the ledger](study-effect-ledger-and-meta-analysis-exports.md#build-the-ledger): `0.5 [0.25, 1]` in the reverse direction becomes `2 [1, 4]` only if baseline, outcome and ratio scale are compatible. Keep the complete original record, including its direction, estimate and interval, alongside the inverted record.

## Independent standardized effects

Use the independence, compatibility and inverse-variance rules in [Build the ledger](study-effect-ledger-and-meta-analysis-exports.md#build-the-ledger), recording each instrument along with the study ID, endpoint and direction, scale, effect, standard error, and inclusion status or reason. For independent groups with comparable endpoints on different instruments and aligned direction, a standardized mean difference in pooled within-study SD units can be appropriate; it does not make different constructs comparable. The fixture uses large-sample Cohen's d: pooled variance is the degrees-of-freedom weighted group variance, and the approximate sampling variance is `(n1+n0)/(n1*n0) + d²/(2*(n1+n0))`. Missing SDs are not zeros; keep such rows excluded. For small samples, justify a bias correction and interval method rather than treating this toy approximation as exact.

The forest data and table reuse each row's effect and `estimate ± 1.96*SE`; generate pooled and every leave-one-out interval from the same ledger and recompute Q each time. For four equal-SE effects `[0,0,0,5]`, the mean is 1.25, the interval is `[0.27,2.23]`, and Q is 18.75. Omitting 5 yields mean and Q of zero, and the interval crosses zero. Retain the unfavorable omissions as well; Q is not proof of homogeneity or a license to pool. This fixture exports forest data, not a rendering.

## Extraction acceptance and stale exports

`checkedPool(rows, contract)` adds a preflight to the [Build the ledger](study-effect-ledger-and-meta-analysis-exports.md#build-the-ledger). Declare the target follow-up day and retain unique extraction IDs, cohort IDs, and variance on the input rows. A shared cohort ID flags **each** affected row; wrong follow-up and missing or invalid variance are reported on their own rows. Any of these blocks the full result, even when other rows would suffice for a pool. With a clean preflight, the existing ledger retains incompatible scales or endpoints as exclusions, not as forest rows. At least two compatible independent studies are required.

The acceptance cases use two, three, and four eligible effects with equal weights. Hand references cover the fixed-effect estimate, Wald interval, Cochran's Q, and I². Keep the extraction inputs with the result: the existing plot revision identifies the numerical pooling ledger, not the original extraction file. Verify exported forest data against the ledger before reuse; an edited effect invalidates the old export. With these small fixtures, no small-study bias test is performed. Do not interpret that omission as evidence that bias is absent.
