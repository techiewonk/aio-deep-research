# Specification and cohort sensitivity receipts

These checks use fictional sorting records. The receipts preserve what's registered, what's recorded, and what's missing. They do not authenticate a registration, attest to observed activity, grant consent, benchmark a system, or make a release decision.

## Audit the specification search

Freeze the estimand, three binary axes, incompatibility rules, and one eligible primary before tallying results. Option indices form the specification IDs. Match runs to the frozen roster and distinguish excluded combinations, eligible omissions, and recorded failures. Use the existing multiverse ledger for recorded-run validation and the existing reporting audit for omissions and role labels. Keep the primary in the receipt even if the draft drops it; keep post-hoc runs exploratory even when their estimates look favorable. In this toy example only, `null` labels an exactly zero estimate, not a statistical or equivalence conclusion.

In the shared fixture, combining window, analysis unit, and summary yields eight combinations. Batch calibration is unavailable, excluding `011` and `111`. Of six eligible specifications only four are recorded. `010` and `101` are missing; the audit verdict is withheld. The primary `000` remains registered with a zero result. The draft both omits `000` and tries to promote favorable post-hoc specification `100`; these are separate flags. `complete-ledger-only` means the supplied roster and draft pass these bounded checks, not that the analysis itself is valid.

## Replay a recorded branch rule under a toy null

Use the supplied branch log, not a reconstructed rule inferred from favorable results. The fixture fixes a seed and seven synthetic pairs of null draws, consuming both draws on every trial. It uses a fixed 0.05 toy rejection threshold and classifies each primary draw into one of three branches. Count primary rejections and routed selections separately. The modeled counts are two and three, respectively; they are not estimates of a real false-positive rate. If any branch is unrecorded, including one not reached by that seed, withhold the replay result and do not return partial counts.

## Check selection and proxy sensitivity

The fictional study design freezes cohort membership, comparator eligibility, and both cutoffs. Eligibility comes from the design roster, not the measurement rows. First apply roster eligibility, then remove entries with separately documented measurement anomalies, then apply each identical proxy threshold to both arms. Slot count is an imperfect capacity proxy because it ignores slot size. Keep reasons and composition (IDs and counts by cart type) visible at each step; the exclusions and each cutoff can change who is represented.

The anomalous duplicate tally changes candidate composition from one compact and two wide carts to one compact and one wide cart. The out-of-window comparator never becomes eligible. At thresholds of at least 3 and at least 8 slots, the candidate-minus-comparator mean contrast changes from +0.5 to −4. Withhold any stable-direction claim; the two contrasts describe distinct selected cohorts and do not identify a causal effect. A cutoff with an empty arm cannot yield a direction.

## Local replay

From the checkout root, run `node --test test/research-sensitivity-analysis/scripts/check-specification-and-cohort-sensitivity.test.mjs`.
