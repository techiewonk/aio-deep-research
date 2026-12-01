# Held protocol review checks (R20)

Use these desk checks with exact, locally supplied records. They complement the owner's pinned revisions, finding ledger and independent closure review; they do not replace them. The checkout fixture uses only fictional administrative and educational records. Nothing here registers a plan, grants access, approves work, interprets a clinical protocol, or verifies an identity or disclosure.

## Plan rehearsal and prospective evidence

- **Pre-analysis plan.** Pin the plan, instrument and rehearsal worksheet. Before freeze, confirm that the outcome field maps to actual worksheet codes, including a separate missing code, and that a named multiplicity family covers the declared contrasts with a named adjustment. Missing or unmapped codes and an incomplete family block the rehearsal. The toy quiz uses available-case mean when missingness is at or below 25% and available-case median above it. Rehearse the threshold and the triggered fallback with different seeded worksheets. Compare the recorded estimator with the estimator derived from the frozen rule for that worksheet. A different choice at or after declared outcome access is a deviation, even if that estimator is permitted in another branch. Timestamps are supplied declarations, not observed access. A real independent reviewer still needs to implement the frozen plan from the instrument and worksheet and record the exact candidate and verdict.
- **Prospective evidence table.** Preserve both rounds of the toy archive-lookup dialogue, the narrower conditional claim, and the rival explanation. List the exact wording allowed for each of three possible results; the overlap result leaves both explanations open. Rank proposed replays by the number of explanations they could uniquely favor, then by lower cost. This checks a supplied decision table, not the validity of its inferences or the results of an experiment.

The neighboring `research-preregistration` design-matrix and chronology checkers cover declared design links and changed outcome measures, respectively. Neither rehearses an estimator from worksheet encodings or compares that result to a later estimator choice. Use them for their existing handoffs, not as proof of implementability or timing provenance.

## Scope and versioned evidence

- **Borderline feature.** Cite both conflicting histories by revision and location; do not infer a verdict from their order or from a proposed edit. Compare a separately supplied edit record and its candidate to the pinned section list. The selected section must match the recorded replacement exactly, and all other sections and their order must be unchanged. The fixture verifies only this comparison. The owner verdict and real edit authority remain pending.
- **Expense answer.** Use the owner-local helper that mirrors the literal-span verifier in `research-evidence-extraction`. Match the held policy ID, revision and text digest before citing the expense cap. Record the exact excerpt and its half-open Unicode code-point span. A missing answer stays unknown: no parking policy, entitlement or exclusion is inferred. This is a narrow literal check, not a search or general question-answering engine.
- **Snapshot provenance.** Select the requested `(persistent ID, revision)` from held citation-only records, never from latest-by-default. Do not choose among duplicate matches. Compare the requested author revision, retain the selected record digest, and flag missing credit, conflicting attributions and references to absent label IDs. These labels describe an administrative intake document; no procedure text is loaded or executed. The neighboring held citation audit can compare bibliographic candidates, but does not bind this requested revision to its internal reference labels.

## Calendar and count checks

- **Window metadata.** Convert exact UTC instants to dates in the declared timezone; the local baseline is day zero. Apply inclusive local calendar-day bounds, not elapsed 24-hour offsets. Reject ambiguous local timestamps and invalid calendar dates rather than guessing. Mark a held follow-up early, late, in window, or not held. This does not schedule visits.
- **Report metadata.** Preserve raw rows and count each case key once within its recorded stratum. Conflicting stratum assignments require review. Check dictionaries, eligibility and denominator bases before allowing a pooled comparison. A raw count lead can disappear after deduplication; neither layer supports incidence, risk or causation. These are invented queue-report counts, not a safety analysis.

Run the shared acceptance fixture from the checkout root:

```sh
node --test test/research-protocol-review/scripts/check-held-review-records.test.mjs
```

A passing fixture would establish the behavior of these local checks on the supplied records only. It would not close a review finding or establish independent observation, actual access, authorization, or permission to disclose.
