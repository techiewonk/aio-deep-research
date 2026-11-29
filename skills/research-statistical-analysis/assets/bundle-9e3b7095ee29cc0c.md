# Synthetic comparison and reconciliation replay

From the root of the source checkout, run:

```sh
node skills/research-statistical-analysis/scripts/check-bundle-9e3b7095ee29cc0c.mjs
```

The command takes no inputs and emits two JSON receipts from fixed fictional records. Read `fragmentOne` first, then `fragmentTwo`. Revision labels identify fixture records within the checker; they are not authenticated timestamps or external provenance.

## Read an interface decision

Use `spec`, then `audit`, then `primary` and `disposition`. The pinned 1:1 comparison estimates tabbed minus plain same-window completion risk over all assigned sessions per arm. Counts are complete for the reported windows; the cumulative snapshots add fully observed sessions. Measured zero is allowed; an absent required count is not zero. Day 7 reads repeat-help only; day 14 is the prespecified primary timebox. The Pearson statistic against 1:1 is an approximate allocation diagnostic with a nominal 5% cutoff, not an efficacy look or evidence of valid randomization. It is withheld if either expected count is below five. The repeat-help rule is a separate operational threshold: an excess of at least five percentage points forces `stop-review`, retaining an allocation concern if both occur. Neither gate licenses a rerun.

For planning, fix control risk at 0.30, meaningful benefit at +0.10, design alternative at 0.50 for the variant, two-sided alpha at 0.05, and target power at 0.80. At the null boundary the variant risk is 0.40. The normal approximation is `ceil((1.959964 × sqrt(0.45) + 0.841621 × sqrt(0.46))² / 0.10²) = 356` sessions per arm. This is a planning approximation, not a power guarantee. At the final look, require at least that minimum and ten successes and failures per arm before computing the unpooled 95% Wald interval. Compare the interval to +0.10, not to zero. A favorable but under-sampled point estimate stays descriptive; an interval crossing the threshold stays inconclusive. A below-threshold interval does not establish equivalence. Even an interval wholly above the threshold would only support review, not rollout.

Check the three distinct dispositions using `mismatch` (70:30, expected 50:50, Pearson statistic 16), `imprecise` (balanced, valid interval spanning +0.10), and `breach` (repeat-help exactly at the limit). In the second receipt, `simultaneous` shows which stop takes precedence when both flags are present, and `plannedImprecise` shows a final comparison after a clean monitor.

## Read an anomaly receipt

Compare `anomaliesBefore` with `anomaliesAfter`. The reversal and N mismatch have separate hypotheses and checks; a negative point estimate in a secondary stratum is not proof of effect modification. Compare the raw 120 mm and 12 cm readings only after checking the revision mapping, item, quantity and units. Matching canonical values (120 mm) reconcile only that record. The unrelated +9 mm residual remains open with a reference-ID and calibration check. Follow-ups are proposed, not performed.

## Audit a frozen missing-data calculation

In `fragmentTwo.missing`, use the arm counts to distinguish the observed-case contrast from the all-row contrast under the three fixed fills. They have the same numerical estimate at baseline, but the same contrast formula does not make the scopes interchangeable. For each completed dataset, the checker computes the variant-minus-control mean signed change and the sum of the two sample-variance-over-N terms. It averages these terms as within-imputation variance `Ubar`, computes the sample variance `B` across the three estimates, then uses `Ubar + (1 + 1/m) × B`. A seeded report of 2 uses `Ubar` only; the pooled variance is `7/3`. The ordered shift grid `[0, -4, -12]` affects only the variant's missing score in each fill; the point contrast goes `+2, +1, -1`, reversing at -12. This arithmetic replay neither fits an imputation model nor diagnoses a missingness mechanism. It does not claim inferential coverage or a significance result from three toy fills.

No production assignment, telemetry, sensor calibration, native runtime, cross-runtime equivalence, external verification, or human review is exercised. The receipts do not authorize decisions on any real system.
