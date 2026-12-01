# Check fit, eligibility, and inference separately

This local replay uses fictional administrative and generic quantitative records. From the checkout root:

```sh
node skills/research-statistical-analysis/scripts/check-fit-forecast-and-eligibility-replay.mjs
node --test test/research-statistical-analysis/scripts/check-fit-forecast-and-eligibility-replay.test.mjs
```

## Fit and export gates

See [Model-family diagnostics and observables](fit-diagnostics-and-export-audit.md#model-family-diagnostics-and-observables), [Serialized exports and controls](fit-diagnostics-and-export-audit.md#serialized-exports-and-controls), [Multistart hold](fit-diagnostics-and-export-audit.md#multistart-hold).

## Time and comparability gates

- [Dated probability forecasts](forecast-holdout-audit.md#dated-probability-forecasts)
- [Matched return edges](event-window-eligibility.md#matched-return-edges)
- [Mature retention denominators](event-window-eligibility.md#mature-retention-denominators)

## Method and wording gates

- Apply [Record test selection and multiplicity](../SKILL.md#record-test-selection-and-multiplicity). Route unit-level right-censored durations to time-to-event review, checking the time origin, censoring and risk sets. Terminal totals alone cannot reconstruct event times or the risk sets. For the staggered adoption records, repeated units invalidate an independent pooled estimate. Record comparator eligibility, parallel untreated trends, no anticipation, and the uncertainty procedure for within-unit dependence. An unverified dependency is unsupported, not a substitute estimator. See [Staggered comparators and cutoff support](causal-design-acceptance.md#staggered-comparators-and-cutoff-support) for worked comparison-period diagnostics.
- See [Association confounding and overlap](keyed-association-and-score-handoff.md#association-confounding-and-overlap).

Dynamic-panel acceptance still requires two actual lag fits and their serial-correlation and overidentification results; this replay does not supply them. Bulk-expression workflows are outside this nonbiological fixture. No receipt establishes real-data inference, external tool execution, or validation outside these cases.
