# Reporting crosswalk and conditional outline rubric

This local replay uses a fictional venue, fictional reviews and toy puzzle-study outlines. It does not perform peer review, authenticate signers, check a real venue, establish scientific support or authorize submission.

## Recheck the reporting crosswalk after layout changes

Use `reviewReporting` in [the bundled checker](../scripts/check-reporting-crosswalk-and-conditional-outline.mjs). Supply the `criteriaPin`, the prior and final rendered records, and the prior checklist. Each rendered record declares `design` (`trial` or `observational`), `window` (`fixed` or `adaptive`) and ordered pages of `{ region, quote }` rows. Compute each record's `revision` with `renderRevision`. These records represent paginated text supplied to the check; the checker does not generate or extract a PDF. Use an exact locator `{ revision, page, line, region, quote }` with one-based page and line numbers.

1. Record the prior checklist against its own revision and rule pin. Include the two fixture countersigner labels and the prior item locators. If starting from an approved outline, pin the planned item IDs with `outlineRevision` and attach the approval decision at that revision. Neither prior countersignature nor outline approval carries over as final evidence.
2. Recheck the item in the final record. Add it to `currentChecks` as `kind: 'evidence'` only after reviewing the quoted text against the criterion. A moved exhibit is a candidate locator, not confirmation. A removed paragraph is unreported; a confounder noted only in the outline remains pending. A generic Methods heading does not answer an analysis-handling question. The fictional venue requires body prose for the outcome window even if the graphical abstract states it.
3. For an N/A claim use `kind: 'not-applicable'`. Under these fictional rules only the stopping-rule item can use N/A, and only with a declared fixed window, an explicit rationale and a final body locator. Review whether that passage actually supports the rationale; the checker checks the record and location, not semantic entailment.
4. Return the item state, rule pin, final revision, valid locator or candidate, and closure request. For the unreported allocation, request a final Methods passage; for the moved flow figure, request a fresh check at the new page; for an unsupported N/A, request stopping rules or a supported rationale. Do not report checklist completion while any item is open.

## Apply the outline rubric before prose review

Use `reviewOutline` with the stated objective and reviewer-extracted comparator and recruitment slots. A descriptive objective makes causal identification inapplicable, with a reason. A causal objective with no comparator is absent; mentioning a comparator without identifying the group and its selection is partial. Filling those slots records specification, not identification validity. In either type of outline, assess eligible population and recruitment approach on a separate row. A missing recruitment plan stays absent regardless of the identification result.
