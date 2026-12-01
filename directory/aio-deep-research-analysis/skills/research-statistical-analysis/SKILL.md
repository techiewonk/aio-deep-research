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

## Record test selection and multiplicity

Before inspecting outcomes for a confirmatory analysis, record the analysis unit, dependence structure, estimand, meaningful effect threshold, assumptions, and the method or prespecified fallback. Count independent units, not repeated measurements, when justifying an analysis that assumes independence. If a method changes after results are seen, retain the earlier plan and label the deviation; do not silently rewrite the confirmatory analysis.

List the full family of comparisons used for the same decision, including null, failed, unrun, and later-added exploratory analyses. State which comparisons belong in each predeclared adjustment family and why. Record the error criterion and adjustment procedure, or justify why no adjustment applies. Label unadjusted and adjusted quantities and report compatible effect estimates and uncertainty. Do not infer equivalence or no effect from an inconclusive test. See the [synthetic planning and review case](references.md#comparison-family).

- [Replay a separated binary fit](references.md#clustered-binary-separation-replay): retain the declared cluster unit and withhold coefficients when the fit is unstable.
- [Check transition coverage](references-2.md#transition-telemetry-coverage): deduplicate staged events, retain eligible denominators, and do not treat missing telemetry as abandonment.
- [Trace variable roles and uncertainty calculations](references-2.md#variable-role-and-se-lineage): bind sources, scales, and roles to the declared clustering and standard-error convention.
- [Replay windowed attribution coverage](references-2.md#windowed-attribution-coverage): separate changes in counts from changes in shares, and withhold incremental attribution when records overlap or a concurrent change remains unresolved.
- [Check design-specific causal blockers](references.md#design-specific-causal-blockers): use different diagnostics for staggered adoption and cutoff designs. A stable-looking estimate does not clear failed comparison or pre-period evidence.
- [Check resampling units and planned precision](references-2.md#resampling-unit-and-precision-replay): keep repeated observations together by participant, and separate a prespecified sparse fallback from a precision calculation.
- [Replay two confirmatory outcomes](references-2.md#two-outcome-family-replay): require a defined family and verify the separate effects, marginal intervals, and adjusted p-values against reference values.
- [Replay design-bound inference](references.md#design-bound-inference-replay): distinguish independent, paired, and sparse binary designs; verify the ledger and table without switching procedures when pair IDs change.
- [Replay sparse contrasts and a comparison family](references-2.md#sparse-contrast-and-family-replay): retain null results, exact raw and adjusted values, and separately labeled interval assumptions.
- [Normalize amounts and check scope comparability](references.md#amount-and-scope-normalization-replay): rebase source price years before currency conversion and mark overlapping unbridged scopes incomparable.
- [Replay exact rank tests and a Holm family](references.md#exact-rank-and-holm-family-replay): pair exact Mann–Whitney or Wilcoxon signed-rank checks with a predeclared Holm family without using the omnibus test as a gate.
- [Audit forecast holdout windows](references.md#forecast-holdout-audit): freeze expanding chronological windows, verify feature availability timestamps, and block crossed quantiles.
- [Audit fit diagnostics and exports](references.md#fit-diagnostics-and-export-audit): enforce family-specific diagnostics, eligible-ID parity across nested fits, and fingerprint-bound table/figure inputs.
- [Run causal design diagnostics](references.md#causal-design-diagnostics): check the identifying assumption for difference-in-differences, event studies, regression discontinuity, instrumental variables, synthetic control, matching, debiased machine learning, and panel fixed effects before reporting an effect.
- [Audit embedding partitions](references.md#embedding-partition-audit): align observation IDs and separate seed variation from neighborhood sensitivity via co-membership disagreement.
- Replay modular event, denominator, and panel checks via [survival risk sets](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-survival-risk-sets.mjs), [grouped denominators](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-grouped-denominators.mjs), and [within-entity panel fits](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-statistical-analysis/scripts/check-within-entity-panel.mjs) (see [survival-grouped-and-panel-replays.md](references-2.md#survival-grouped-and-panel-replays) for the `0.2.0` compatibility entrypoint).

## Output and acceptance

Return a results table and analysis notes. Include the data and run reference, effects and uncertainty, and limitations. Check denominators and units and distinguish the intended inference from any exploratory result. Report uncertainty and null outcomes on the same terms as other results.

## Local synthetic pilot

Run `node scripts/paired-summary.mjs INPUT RUN-MANIFEST > results.json` for the bundled paired-study format. This recalculates the recorded differences, verifies the exact input hash, and returns a ledger with sample dispersion and source digests. It refuses a stale input or mismatched result. A standalone pass does not authenticate the recorded runner revision; the end-to-end pilot separately regenerates and checks the complete run receipt. `sampleSD` is `null` for one pair; the descriptive fixture does not justify an inferential interval or hypothesis test.

The optional pilot branch demonstrates a two-sided sharp-null randomization test under hypothetical independent fair assignment within each pair. Run `node scripts/paired-randomization.mjs VERIFIED-SUMMARY EXPECTED-SHA256` with the digest from the verified descriptive summary. The method accepts up to 16 integer differences with total absolute magnitude at most 16, counts all sign assignments including ties, and reports the exact tail fraction. It does not establish that the fixture was randomized, provide a confidence interval, or justify causal or population conclusions.

## Additional local fixture replays

See the [synthetic fixture index](references-2.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Analysis is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
