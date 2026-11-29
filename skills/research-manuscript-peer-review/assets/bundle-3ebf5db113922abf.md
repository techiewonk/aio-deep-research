# Located manuscript checks

Use these local checks to turn supplied review observations into a traceable handoff. `../scripts/check-bundle-3ebf5db113922abf.mjs` exports the four checks. Build locators with `at(records, record, line)` from a map of record IDs to exact text. Each locator carries the record ID, a one-based line, the quote and the SHA-256 of the record. A change anywhere in a record requires fresh locators for that record.

## Compare overlap before drawing conclusions

Pass `reviewOverlap` the current `draft` ID, `records`, the authorized corpus allowlist (`corpusPins`, keyed by record ID and pinned to hashes) and the supplied `matches`. Give each candidate the draft and source locators (`manuscript` and `source`), a unique `id`, a reviewer `kind` and a `rationale`. For `attributed-quotation` and `disclosed-reuse`, include the draft `context` locator for the credit or disclosure. A wording match can be dismissed as boilerplate or attributed quotation, kept open for uncited or unresolved attribution, recorded as disclosed reuse, or kept at unknown permission. Disclosure is not permission. Token-set similarity is descriptive, not a threshold for any of those decisions. The checker does not discover matches, grant corpus access, verify legal permission or issue a misconduct verdict.

## Keep methods and citation decisions separate

Pass `integratedReceipt` the draft, records, the expected citation IDs and the separate methods and citation rows. A complete citation row has located claim and support; the receipt checks record coverage and locators, not scientific support. Record a disputed methods finding with its draft locator, the finding and the dissent. Even if every citation row is complete, the bundle remains incomplete: obtain a separate adjudication for that finding on the same draft revision, with evidence addressing both positions and a reasoned disposition. This bounded receipt reports the missing step; it does not process or authenticate adjudication.

## Apply the same review criteria across genres

`reviewCrosswalk` records scoped assessments under `library-review-crosswalk/1`. Supply one located assessment for each applicable criterion; do not supply an assessment for a criterion marked inapplicable by genre. For example, observed results are not assessed on a preregistration and implemented randomization is not assessed on a purely observational draft. Supply a located reviewer `causalConcern` for unsupported causal wording. To compare a completed draft's two counts, supply `countPair.abstract` and `countPair.table` locators with the same metric label in lines shaped like `Abstract — Visitors who found the exit: 18.` and `Table 1 — Visitors who found the exit: 12.`. The check routes open claim-scope and count issues separately and lists which issues constrain the recommendation. No blocker in the supplied observations is not a readiness verdict. Use the separate [applicability gate](applicability-and-critical-review-gate.md) for weighted empirical/theoretical review.

## Audit reporting against a pinned checklist

`auditReporting` uses `reportingPin` (revision and digest of the five fictional criteria). Supply exactly one assessment per criterion: `present`, `absent`, `ambiguous` or `inapplicable`, with severity and a rationale. For `present` and `ambiguous`, locate the exact supporting text; for `absent`, locate the bounded section or tally that was checked, and identify what was missing. An inapplicable item must give a scope reason and may also cite the draft. These are recorded assessments, not automated manuscript extraction or a claim of compliance with a real reporting standard.

From the source checkout root, run `node --test test/bundle-3ebf5db113922abf.test.mjs`. The fictional library-signage cases separately exercise each original scenario and the consolidated checks. They establish no human approval, release readiness, native rendering or external delivery.
