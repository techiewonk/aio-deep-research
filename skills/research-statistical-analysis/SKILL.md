---
name: research-statistical-analysis
description: Plan or run statistical analyses for research and audit existing analysis results. Use for estimates, uncertainty, diagnostics, and reproducible results tables.
---

# Analyze research data

## Inputs

Use the question, study design, analysis plan, data dictionary and exact analysis-ready dataset revision, as appropriate to the task.

## Method

1. Decide whether the task is analysis planning, execution or audit. Identify primary outcomes, analysis unit, estimand or comparison, and planned versus exploratory work.
2. Check exclusions, units, sample counts, missingness, dependence and model assumptions before interpreting estimates. Document the treatment of exceptions and any versioned plan deviations.
3. Compute descriptive statistics and the estimates relevant to the design. Report effects, uncertainty, conditions and diagnostics. Use sensitivity comparisons where plausible assumptions could alter the conclusion.
4. Record the method, software or command and input revisions. Produce results with stable identifiers and enough metadata to reconstruct figures or manuscript values.

## Output and acceptance

Return a results table and analysis notes. Include the data and run reference, effects and uncertainty, and limitations. Check denominators and units and distinguish the intended inference from any exploratory result. Report uncertainty and null outcomes on the same terms as other results.

## Local synthetic pilot

Run `node scripts/paired-summary.mjs INPUT RUN-MANIFEST > results.json` for the bundled paired-study format. This recalculates the recorded differences, verifies the exact input hash, and returns a ledger with sample dispersion and source digests. It refuses a stale input or mismatched result. A standalone pass does not authenticate the recorded runner revision; the end-to-end pilot separately regenerates and checks the complete run receipt. `sampleSD` is `null` for one pair; the descriptive fixture does not justify an inferential interval or hypothesis test.
