# Fit diagnostics and export audit

Use this replay to check model-family diagnostics, residual dependence and influence flags, eligible-ID parity across nested fits, and fingerprint-bound table/figure exports. Reuse [binary separation and eligible-ID checks](clustered-binary-separation-replay.md) for binary fits and [uncertainty lineage](variable-role-and-se-lineage.md) for fit provenance.

## Model-family diagnostics and observables

- **Continuous linear models:** For `y ~ 1 + predictor`, block singular or near-singular designs (`diagnostic: 'ill-conditioned'`, `effect: null`) before coefficient export.
- **Binary fits:** Check for complete separation (`[0, 0, 1, 1]` -> `complete separation`, `export: false`) before interpreting coefficients or evaluating dispersion, contrasting with a non-separated control (`[0, 1, 0, 1]` -> `not separated`). Reuse the separation replay.
- **Count models:** Respect exposure (unit here) and compare residual variation to the working count variance rather than a Gaussian fit. In the intercept-only toy (`[1, 1, 9, 9]`), `quasi-Poisson` retains the Poisson rate estimate (`exp(logRate) = 5`) and inflates its log-rate SE by `sqrt(dispersion)` (`dispersion = 64/15`, `se = sqrt(16/75)`). Report both the log-rate Wald interval and the exponentiated endpoints on the rate scale. The flag and intervals illustrate the calculation, not a universally applicable model-selection rule.
- **Ordered residuals and influence:** Report lag-one residual autocorrelation (`lagOne = 20/32 > 0.5`) and the uncertainty method. The replay contrasts independent-error OLS SE (`sqrt(32/360)`) with an uncorrected Bartlett lag-one HAC SE (`sqrt(88)/60`) for the same frozen fit; the lag and flag threshold are illustrative, not generally adequate. For leverage/influence (`s5` at `(8, 20)` with `beta = 39/19`), keep row IDs with Cook's distance and inspect the largest value (`s5`, `Cook's D > 1`); flagging is not automatic exclusion.

**Finite fit with an offset.** For the two-group count fit, include `log(exposure)` with fixed coefficient 1. The fitted group rate is total count divided by total exposure, not the mean of row rates. The positive log rate ratio `log(3)` is a diagnostic only in `count-wide`. This toy replay blocks model-based exports when Pearson/df exceeds 2; that threshold is not a formal dispersion test. Direct comparison of `count-wide` with `count-trimmed` is blocked because only the former includes `ticket-2`. Pearson 36 on 6 residual degrees of freedom is a finite-fit variance failure, not binary separation. See [Nested eligibility and export binding](fit-diagnostics-and-export-audit.md#nested-eligibility-and-export-binding) for the shared row-ID rule.

## Nested eligibility and export binding

- A nested-fit comparison (`y ~ 1 + x` vs `y ~ 1 + x + alt` where `s2` lacks `alt`) must use identical eligible IDs (set equality invariant to row order), not equal row counts.
- Record fit IDs, specification, row IDs, coefficient scale, and uncertainty method. Bind table rows and figure inputs to a SHA-256 fingerprint of the fit and uncertainty record; reject a stale figure input after a specification (`class-linear-v2`) or uncertainty (`independent` vs `HAC-lag-1`) change. Regenerate from the approved frozen record only when explicitly replaying the example. The original figure-input check does not inspect graphical output; the standalone SVG replay below checks the exported marks.

## Serialized exports and controls

- **Positive counts:** Preserve the four eligible row IDs, unit exposure, working and selected families, dispersion flag, and uncertainty method in a fit record beside the CSV. Read back both intercept rows and match their fit ID and fingerprint to that record. On the `log-rate` row use `log(5) ± 1.96*sqrt(16/75)`; on the `rate` row exponentiate each bound separately and distinguish those transformed bounds from the delta-method SE. Reject a log-scale lower bound in the rate row and a mislabeled rate row. At the same mean and exposure, `[4, 5, 5, 6]` gives dispersion `2/15` and retains the working Poisson family.
- **Nested fit:** Fit `y ~ 1 + x` on `a`–`e` and `y ~ 1 + x + alt` on `a`–`d`, keeping the `e: missing alt` exclusion and recording both fit IDs when blocking direct comparison. A reduced refit on `a`–`d` has its own ID and is eligible for comparison; replacing `d` with `e` in the expanded ID set still blocks it. The shared-row reduced estimate for `x` is `2` (SE `sqrt(5)`); the expanded export has intercept `10`, `x = -1` (SE `sqrt(2)`), and `alt = 3` (SE `1`). Match the exported terms, SEs, bounds, fit ID, fingerprint, and eligible IDs to the pinned expanded fit. The bounds use `estimate ± 1.96*SE` as a fixture convention, not as recommended inference with one residual degree of freedom. Reject substitution of the reduced `x` estimate or full-data reduced fingerprint independently.
- **Influence and SVG:** Keep `s5` and its Cook's distance in the diagnostic readback. For the original `x` specification (`beta = 39/19`, `SE = sqrt(75)/38`) and regenerated `alt` specification, write and read back a coefficient CSV and a standalone SVG. Match the visible fit ID and validate the interval line's `x1`/`x2` and the dot's `cx` against the table and the fixture oracle (`x = 100 + 20*value`). Reject the old SVG against the new table, an old interval line transplanted into the new SVG, and a missing dot even when the new fingerprint is intact.

**Table and appendix.** The separate control, `count-clean`, supplies illustrative model-based 95% Wald bounds on the log-rate scale. Reconcile both the table and the appendix against the accepted fit ID, dataset revision, input digest, eligible rows, interval method, term names, estimates, and bounds. Matching IDs without matching bounds is insufficient. This fixture does not validate small-sample interval coverage or supply a general count-model remedy.

## Replay from the repository checkout

```sh
node --test test/research-statistical-analysis/statistical-replays-and-export-fidelity.test.mjs
```

This is a deterministic local fixture, not evidence of live collection, human behavior, scientific support, or a production fit. The SVG check reads drawable vector geometry from file bytes; it does not exercise browser rendering, rasterization, a native plotting backend, or visual QA.

The expression module case requires expression-specific inputs; both spectrum cases require spectrum-specific processing and match evidence; the instrument case requires human-trait orientation and validity diagnostics. Those units remain open rather than substituting toy joins, similarities, or coefficient checks for the requested domain evidence.

## Multistart hold

A small gradient at both starts is not closure. Retain both minimizations of `(x²−1)² + 0.2(x³/3−x)`, including their starting values, gradients and objective values. The two local minima are near `−1` and `+1`, with objective gap `4/15`. Withhold inference until the material discrepancy and interval method have been reviewed.
