# Local statistical acceptance replay

From the source checkout root, run the shared acceptance fixture:

```sh
node --test test/research-statistical-analysis/design-routing-and-point-loss-tails.test.mjs
```

The records are fictional classroom and administrative examples. The checks cover local arithmetic, design routing, and rejection rules; they do not validate an external analysis engine.

## Pooling and extraction blockers

See [Extraction acceptance and stale exports](study-effect-ledger-and-meta-analysis-exports.md#extraction-acceptance-and-stale-exports).

## Route by design, not the endpoint label

`routeDesign(brief, checkpoint?)` records the selected method, rejected alternative, and any permitted fallback. The same label, `completion`, routes to inverse-variance pooling for independent study effects, a paired bootstrap for repeated learners, or Kaplan–Meier for independent request durations. The last route requires an origin, censoring rule, and explicit event and censor codes. The paired route resamples learner pairs, not visits. Only a prespecified enumeration fallback with two to six complete pairs can activate, and only at the declared resampler-unavailable checkpoint. This is a routing receipt, not a bootstrap implementation or a guarantee that assumptions hold. See also [Record test selection and multiplicity](../SKILL.md#record-test-selection-and-multiplicity) for the shared selection rule.

## Event ledgers and log-rank inputs

See [Completion events and log-rank inputs](survival-risk-sets.md#completion-events-and-log-rank-inputs). For the CLI, see the [event-ledger compatibility replay](survival-grouped-and-panel-replays.md#check-the-survival-ledger).

## Tied point-loss tails

`tailStats` treats point changes as equally likely and defines loss as the negative of change. At confidence level α, VaR is the loss at sorted rank `ceil(n × α)`. Expected shortfall is the mean over the worst `1 − α` mass, taking only the needed fraction of any observation at the boundary. For losses `[-2, 0, 2, 4, 4, 8]` at α = 7/12, VaR is 4 and expected shortfall is `(8 + 4 + 0.5 × 4) / 2.5 = 5.6`. `compareTailScenarios` suppresses differences when point units, horizon, or confidence level change. These worksheet points are not financial observations or investment advice.

## Score handoff scope

See [Administrative score revisions](keyed-association-and-score-handoff.md#administrative-score-revisions). Domain-specific scoring examples remain open.
