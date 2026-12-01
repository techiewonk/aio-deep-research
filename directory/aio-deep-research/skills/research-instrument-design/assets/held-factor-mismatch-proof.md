# Held-out factor mismatch proof

**Result: withhold the single total.** The fictional Beacon Board scale has high synthetic internal consistency, but the held-out records violate both the planned item grouping and a check for a single common factor. No score comparisons are retained, so there is no comparison estimate or uncertainty interval to report.

## Run the check

From the skill directory, run `node scripts/check-held-factor-mismatch-proof.mjs`. The script takes no input and prints a JSON receipt for fixture version 1. Exit 0 means the script produced the receipt, not that the single score passed. Read `singleTotalInterpretation.permitted` and its `reasons` for the decision.

## Instrument and frozen checks

Beacon Board is a fictional two-factor response scale for an imaginary puzzle board: **A**, symbol alignment (A1–A4), and **B**, path tracing (B1–B4). Items use integers 1–7. A2 is the only reverse-keyed item: “I leave symbols out of alignment.” Before computing any summaries, key A2 as `8 − raw`, so 1 becomes 7 and 7 becomes 1; leave all other item values unchanged. There are no real participants, diagnostic uses, or claims of validation.

The checker generates exactly 32 reference records and 32 distinct held-out records. The item mapping, split and rules are fixed in the fixture; nothing is fitted or tuned on the held-out records. The reference split follows the intended grouping. The held-out split deliberately gives B4 a stronger association with A than with B while keeping its planned B assignment.

1. **Internal consistency:** Compute Cronbach’s alpha from the keyed item and summed-score variances. Label alpha ≥ 0.85 high in this fixture. The sum is used for the variance calculation only; this does not authorize a one-dimensional interpretation.
2. **Planned structure:** For each item, subtract its mean Pearson correlation with the other group from its mean correlation with the other items in its assigned group. Require a gap ≥ 0.20 for every item.
3. **Single-factor diagnostic:** Require `|r(A1,A2) × r(B1,B2) − r(A1,B1) × r(A2,B2)| ≤ 0.10`. Under a single common factor with uncorrelated item errors, the two products would be equal. This frozen tolerance is a toy rule, not a significance test or a substitute for factor-model estimation.
4. **Interpretation:** Either held-out structural failure blocks interpretation of the single total, regardless of alpha. Passing these toy checks would clear only this fixture gate, not establish validity.

## Expected receipt

The reference split passes the planned grouping: every gap is 0.40. In the held-out split, B4 is the only grouping failure: mean correlation 0.40 with assigned B peers versus 0.80 with A peers (gap −0.40). The held-out tetrad is 0.48, above the 0.10 tolerance. Alpha is 0.9143 on the reference split and 0.9188 on the held-out split. The higher held-out alpha does not repair either mismatch. No total or subscale effect is interpreted.

Raw record SHA-256 pins (UTF-8 compact JSON array, in row and item order, before reverse-keying):

- Reference: `375bc474e93be3887720724dd1a181b1771203fca28ac1231439e7f73dbde593`
- Held-out: `13a72a0acf074d35fb962e1add6d4749efb4d08b3d4adddad6304fc06a65d869`
