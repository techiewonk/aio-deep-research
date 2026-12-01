# Missing-data audits

Keep observed-case summaries, single-fill lineage and pooling over multiple completed datasets separate. These fictional arithmetic checks do not identify the missingness mechanism.

## Frozen fill pooling and shift sensitivity

In `fragmentTwo.missing` from the [compatibility replay](interface-comparison-and-anomaly-reconciliation.md#audit-a-frozen-missing-data-calculation), use the arm counts to distinguish the observed-case contrast from the all-row contrast under the three fixed fills. They have the same numerical estimate at baseline, but the same contrast formula does not make the scopes interchangeable. For each completed dataset, the checker computes the variant-minus-control mean signed change and the sum of the two sample-variance-over-N terms. It averages these terms as within-imputation variance `Ubar`, computes the sample variance `B` across the three estimates, then uses `Ubar + (1 + 1/m) × B`. The complete-case variance is `8/3`. A seeded report of `2` uses `Ubar` only; `B = 1/4` and the pooled variance is `7/3`. The ordered shift grid `[0, -4, -12]` affects only the variant's missing score in each fill; the point contrast goes `+2, +1, -1`, reversing at -12. This arithmetic replay neither fits an imputation model nor diagnoses a missingness mechanism. It does not claim inferential coverage or a significance result from three toy fills.

## Single fill and donor lineage

Fit a within-stratum mean only from observed training rows (minimum two). For the tiny stratum use its prespecified constant, not a donor from elsewhere. Leave the entirely empty stratum missing. Freeze observed values, keep donor IDs and reconcile four missing inputs as two filled and two residual. The fill ledger is separate from [Frozen fill pooling and shift sensitivity](missing-data-audits.md#frozen-fill-pooling-and-shift-sensitivity); do not feed single fills into its uncertainty calculation.
