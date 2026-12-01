---
name: research-sample-justification
description: Justify sample size, precision or case selection. Return a traceable artifact, not a completion claim without evidence.
---

# Justify sample size, precision or case selection

## Required inputs

Design, unit of analysis, expected uncertainty, attrition or selection constraints. If a required input, permission or approval is missing, say which activity is blocked and what can still be checked safely.

## Method

1. Choose a precision, power or qualitative coverage rationale.
2. State assumptions and distinguish units of observation from independent units of analysis.
3. Check plausible scenarios without overwriting the original declaration.

## Plan precision for one mean of independent unit summaries

Use `scripts/plan-precision.mjs` when the estimand is a mean with one scalar summary per independent unit. Freeze the UTF-8 JSON declaration with the protocol before inspecting outcomes, record its SHA-256 in the frozen revision receipt, and keep that receipt separately. Pipe the exact declaration bytes to `node scripts/plan-precision.mjs EXPECTED_PROTOCOL_SHA256` from this bundle, using the digest from that receipt. The digest binds the report to the precision declaration bytes; the `protocolRevision` label links them to the wider protocol. Neither proves the timing of the freeze or who authorized it.

Use [the synthetic declaration](assets/synthetic-precision-declaration.json) as the schema example. Declare the outcome and its units, the independent unit, the number of measurements per unit, and the rule for obtaining one summary per unit. Enter the planned SD **of the unit summaries**, the target half-width in the same units, and an explicit fixed critical multiplier, with a basis for the SD and the multiplier. Repeated readings within a unit do not create more independent units. For example, 36 participants with four readings each are 36 units, not 144. If the summaries or their SD cannot be justified, do not substitute a per-reading SD or inflate the unit count.

The helper uses the symmetric planning approximation `half-width ≈ multiplier × planned SD / √n`. It requires `max(1, ceil((multiplier × planned SD / target half-width)²))` complete units. For a declared attrition fraction `p/q` at the unit level, it then requires `ceil(complete × q / (q − p))` recruits. Enter `0 ≤ p < q` (use `0/1` for no attrition) and a nonnegative cap in independent units. The SD may be zero with a defensible basis; target width, multiplier and measurement count must be positive. Supply decimal quantities as quoted unsigned base-10 strings (up to 18 digits on either side of the point, no exponent) and counts and attrition components as quoted unsigned integer strings (up to 18 digits). Use no leading zeros except for zero itself or a fraction below one. Results are exact integer strings, not floating-point approximations of the ceilings.

For the synthetic declaration, `(2 × 3 / 1)² = 36`. With no attrition and a cap of 36, the receipt reports `within-cap-under-declared-assumptions` (exit 0). With planned attrition `1/5`, the same 36 complete units require `ceil(36 × 5 / 4) = 45` recruits. Keeping the cap at 36 returns `cap-exceeded` with both counts (exit 1). A malformed declaration, duplicate key, or digest mismatch returns exit 1 without a plan. Record a separate labeled declaration and digest for each scenario; never relax assumptions or switch revisions silently to fit a cap.

This is a fixed-SD, fixed-multiplier approximation, not a power calculation or simulation. It does not estimate the SD, choose the multiplier, guarantee interval coverage, adjust for clustering or a finite population, model missingness or the chance of retaining enough units, or handle hierarchical, multiple-endpoint, or sequential designs. Being within the stated cap does not demonstrate scientific validity, recruitment feasibility in practice, or permission to recruit. Review those separately.

## Handoff

Sampling justification and sensitivity scenarios. Identify exact sources or revisions, observed checks, assumptions and unresolved limitations. Label proposed or unperformed actions rather than claiming they happened.

## Acceptance check

A reviewer can reproduce the rationale and identify assumptions that change feasibility. If the check fails, return to the stage that owns the source artifact and keep the finding open.

## Additional local fixture replays

See the [synthetic fixture index](references.md#verified-fragment-fixtures) for scope-specific checks and known gaps.

---

*AIO Deep Research: Planning is a guides-only edition. Scripts named in this guide ship in the full aio-deep-research plugin; see https://github.com/techiewonk/aio-deep-research#readme.*
