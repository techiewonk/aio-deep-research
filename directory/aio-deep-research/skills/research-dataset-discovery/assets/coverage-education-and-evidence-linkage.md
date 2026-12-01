# Local dataset discovery receipts

Use these preflight checks after recording candidate versions, coverage needs and access terms, and before proposing acquisition. They supplement the discovery skill's existing station-coverage, filing-grain and vintage checks; those receipts answer different questions and need not be repeated. This fixture operates on fictional records in memory. It does not validate real provider schemas, search or download data, infer permissions, or verify that any data were obtained.

## Coverage and sensitivity

- **Earth-science coverage — `coverageReceipt(query, records)`.** Attach the exact recorded query and source tag to each DOI-shaped placeholder. Preserve the original metadata and separately normalize west/south/east/north and inclusive start/end dates. The fixture accepts a named rectangle with paired dates or a semicolon-delimited rectangle with slash-separated dates; dates use ISO or explicit day-month-year notation. Overlapping rectangles do not imply overlapping years. Other coordinate systems, antimeridian crossings and provider formats are outside scope.
- **Gridded climate sensitivity — `climateLedger(input)`.** Treat the two downscaling alternatives as already supplied on the same grid. Compare their area-weighted means using declared positive cell areas, not equal weights or latitude alone. Record the model, scenario, `360_day` calendar, baseline, grid and both alternatives. This receipt does not perform downscaling, regridding or calendar conversion.

## Education comparability and disclosure

- **Enrollment and completions — `cohortRate(enrollment, completion)`.** Retain both denominators and eligibility definitions; do not divide a completion count by an enrollment count from a different cohort definition. Matching fixture cohort keys, eligibility definitions and positive denominators are required for a common rate.
- **Campus coverage — `campusCoverage(rows, config)`.** Key records by branch and reporting period. Show the reporting break alongside primary and mirror labels and state the mirror's coverage limits. Keep reported zero distinct from explicit unreported null. Absence from the supplied rows does not establish nonreporting in the primary dataset.
- **Earnings metrics — `earningsCrosswalk(rows)`.** Keep field identity, cohort, anchor, unit, and years since anchor alongside each value and disclosure state. Do not use a shared display label to pool fields or replace suppression with zero.
- **School dictionary — `schoolRelease(row, dictionaries)`.** Match the alias to its declared release year and log the dictionary revision; identifiers must already be strings of the declared width. Reject district-grain rows; never guess a cross-grain mapping or restore leading zeros after numeric coercion.
- **Cohort coverage — `reportedCoverage(rows)`.** Preserve suppressed, zero and out-of-coverage cells. Count only reported cells in the demonstrated denominator; that is a count of cells, not of eligible people or covered cohorts. Do not reconstruct suppressed values.
- **Assessment proficiency — `proficiency(rows)`.** Compare the declared definition, regime and population. Expose incompatible definitions and nonreported counts; do not pool. Matching labels alone would not establish disjoint populations or support a pooled estimate.
- **Pinned mirror and grade code — `mirrorGrade(candidate, pin)`.** Check exact declared release and grain before comparing the SHA-256 over the toy UTF-8 payload. Recode only from the matching release's codebook and log its revision with the original and normalized codes. A nominal mirror from another release fails even if the toy payload is byte-identical.
- **Survey waves — `waveRates(rows, idWidth)`.** Retain sampled versus universe frames and fixed-width identifiers. Withhold rates for suppressed or otherwise unreported denominators, and for reported zero denominators. A ratio for a sampled wave would describe only the supplied counts; the receipt does not infer a population estimate.

## Study and evidence linkage

- **Catalog links — `catalogLinks(input)`.** Keep project, output and relation IDs. A discovered output and a candidate edge are not evidence of the edge; match the candidate to exactly one provenance record for that relation type and both endpoints. Keep unsupported links unresolved. A listed access state is not acquisition; even an output listed as open is not marked obtained.
- **Association rows — `studyAssociations(studies, associations)`.** Keep all toy association identifiers and their study references. An empty set with available summary statistics yields a zero observed row count in this fixture; an unavailable summary yields a null count, not zero or evidence that no associations exist.

## Checkout replay

From the checkout root, run `node --test test/research-dataset-discovery/scripts/check-coverage-education-and-evidence-linkage.test.mjs`. The shared acceptance fixture exercises the receipts and refusal paths using local inputs only. A replay checks the bounded behaviors above, not any provider or operational claim.
