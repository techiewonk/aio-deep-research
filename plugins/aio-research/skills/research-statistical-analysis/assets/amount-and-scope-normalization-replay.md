# Amount and scope normalization replay

Use this replay when comparing financial or resource amounts across different years, currencies, or counted populations. All records in this fixture are fictional administrative examples; multipliers and exchange rates are declared assumptions, not measured market rates.

## Method and observables

- Declare the currency, price year, unit (fictional thousands here), and counted population or segment list for each estimate.
- Pin multipliers, their direction, and application order: rebase the source currency from `factor.from` to `target.year` using its source-price index first, then convert from `fx.from` to `target.currency` at the `target.year` exchange rate (`fx.year === target.year`).
- Keep both the raw input amounts and each intermediate (`rebased`, `amount`). In this fixture:
  - Input 1 (`100` in currency `S`, year `2020`, segments `['reading', 'drawing']`) rebases by `1.25` to `125` and converts by `2` to `250` in currency `N`, year `2025`.
  - Input 2 (`200` in currency `N`, year `2023`, segments `['drawing', 'music']`) rebases by `1.125` to `225` and converts by `1` to `225` in currency `N`, year `2025`.

## Negative controls and scope comparability

- Reject misaligned factor years or reversed currency conversion directions (such as `from: 'N', to: 'S'` when converting from `S` to `N`) rather than silently inverting or applying rates out of order.
- Compare scopes separately. When segments overlap partially (`['drawing']`) and no segment-level breakdown or bridge is supplied, retain the normalized amounts (`250` and `225`) but mark the comparison **incomparable** (`gap: null`). Do not subtract, sum, or infer a growth rate across unbridgeable scopes.

## Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, measured conversion rates, or scientific support.
