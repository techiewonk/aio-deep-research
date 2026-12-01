# Survey scoring handoff

Keep raw responses and typed missingness, separate flags from explicit exclusion decisions, and bind derived receipts to their instrument and cleaned data. Report denominators for the actual decision unit: items, scored responses, complete pairs or a declared per-release design. These controls use fictional classroom records, not response-validity evidence, approval or inference.

## Release-qualified item crosswalk

Define equivalence per item, not per dataset. For the fictional school-bus yes/no item, `bus_now` and `bus_typical` are different field names for the same question by fixture definition. The duration items have different scopes, and clubs coverage is absent in the second release. Mark them `approximate` and `unavailable`, respectively; neither can enter a pooled denominator. Cite a release and codebook location for every mapping, including unavailable fields.

Keep the raw code and its release-specific reason. `-9` is refusal in `A@2040` but inapplicable in `B@2041`, where `-8` is refusal. Check the country/respondent/wave key before using the rows. Validate a crosswalk's item vintage against its associated extract before scoring or counting; pretending the second extract is from 2040 is not alignment.

For the exact item, the per-release weighted yes rates are `2/3` and `1/4`, with 2 valid responses out of 3 and 4 respectively. Keep the named weight, strata and cluster fields and the row-level values in each receipt. The rates are separate descriptive summaries: different collection years prevent treating them as a same-year contrast. The fixture does not estimate design-adjusted uncertainty.

This comparison is not questionnaire scoring or design-adjusted inference.

## Response cards and cleaned bytes

For the 1–5 response cards, reverse B with `6 − B`. Keep structural `skip` distinct from an accidental `null`; require at least two answered items for a mean. Exclude only the flagged card named in the fixture decision, and keep the other flagged card. The audit expects five input, one excluded, four retained and three scored. Two retained cards have complete items; the receipt identifies their IDs as the reliability scope without estimating reliability. The scoring definition, attrition and reliability scope point to the SHA-256 of the exact cleaned JSON bytes. A digest identifies bytes, not approval or evidence about actual respondents.

The classroom export below reuses this scoring convention, not this card count or reliability scope.

## Questionnaire profile keys

Use an explicit header map and retain respondent, task, profile and source column. A completed task with two selections is invalid. An unfinished task remains incomplete. Neither yields a selected profile.

## Instrument-bound survey export

Use the [1–5 reverse-score and two-answer rule](survey-scoring-handoff.md#response-cards-and-cleaned-bytes) with structural skips distinct from accidental blanks. Record attention and straight-line flags separately from explicit exclusions. The sample-table field `excluded` counts all unscored rows; use the eligibility ledger to distinguish an explicit exclusion from a retained response below the scoring minimum. Report exact agreement only among complete rating pairs, retain reliability scope and its cleaned digest, and reject a table with a stale instrument digest.

This classroom case does not reuse the cross-owner questionnaire or its denominator.
