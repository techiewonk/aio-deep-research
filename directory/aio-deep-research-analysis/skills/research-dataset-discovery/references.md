# research-dataset-discovery references

Worked examples and method guides for the research-dataset-discovery skill, combined into one file for this edition. Each section starts at its own anchor.

<a id="coverage-education-and-evidence-linkage"></a>

## Local dataset discovery receipts

Use these preflight checks after recording candidate versions, coverage needs and access terms, and before proposing acquisition. They supplement the discovery skill's existing station-coverage, filing-grain and vintage checks; those receipts answer different questions and need not be repeated. This fixture operates on fictional records in memory. It does not validate real provider schemas, search or download data, infer permissions, or verify that any data were obtained.

### Coverage and sensitivity

- **Earth-science coverage — `coverageReceipt(query, records)`.** Attach the exact recorded query and source tag to each DOI-shaped placeholder. Preserve the original metadata and separately normalize west/south/east/north and inclusive start/end dates. The fixture accepts a named rectangle with paired dates or a semicolon-delimited rectangle with slash-separated dates; dates use ISO or explicit day-month-year notation. Overlapping rectangles do not imply overlapping years. Other coordinate systems, antimeridian crossings and provider formats are outside scope.
- **Gridded climate sensitivity — `climateLedger(input)`.** Treat the two downscaling alternatives as already supplied on the same grid. Compare their area-weighted means using declared positive cell areas, not equal weights or latitude alone. Record the model, scenario, `360_day` calendar, baseline, grid and both alternatives. This receipt does not perform downscaling, regridding or calendar conversion.

### Education comparability and disclosure

- **Enrollment and completions — `cohortRate(enrollment, completion)`.** Retain both denominators and eligibility definitions; do not divide a completion count by an enrollment count from a different cohort definition. Matching fixture cohort keys, eligibility definitions and positive denominators are required for a common rate.
- **Campus coverage — `campusCoverage(rows, config)`.** Key records by branch and reporting period. Show the reporting break alongside primary and mirror labels and state the mirror's coverage limits. Keep reported zero distinct from explicit unreported null. Absence from the supplied rows does not establish nonreporting in the primary dataset.
- **Earnings metrics — `earningsCrosswalk(rows)`.** Keep field identity, cohort, anchor, unit, and years since anchor alongside each value and disclosure state. Do not use a shared display label to pool fields or replace suppression with zero.
- **School dictionary — `schoolRelease(row, dictionaries)`.** Match the alias to its declared release year and log the dictionary revision; identifiers must already be strings of the declared width. Reject district-grain rows; never guess a cross-grain mapping or restore leading zeros after numeric coercion.
- **Cohort coverage — `reportedCoverage(rows)`.** Preserve suppressed, zero and out-of-coverage cells. Count only reported cells in the demonstrated denominator; that is a count of cells, not of eligible people or covered cohorts. Do not reconstruct suppressed values.
- **Assessment proficiency — `proficiency(rows)`.** Compare the declared definition, regime and population. Expose incompatible definitions and nonreported counts; do not pool. Matching labels alone would not establish disjoint populations or support a pooled estimate.
- **Pinned mirror and grade code — `mirrorGrade(candidate, pin)`.** Check exact declared release and grain before comparing the SHA-256 over the toy UTF-8 payload. Recode only from the matching release's codebook and log its revision with the original and normalized codes. A nominal mirror from another release fails even if the toy payload is byte-identical.
- **Survey waves — `waveRates(rows, idWidth)`.** Retain sampled versus universe frames and fixed-width identifiers. Withhold rates for suppressed or otherwise unreported denominators, and for reported zero denominators. A ratio for a sampled wave would describe only the supplied counts; the receipt does not infer a population estimate.

### Study and evidence linkage

- **Catalog links — `catalogLinks(input)`.** Keep project, output and relation IDs. A discovered output and a candidate edge are not evidence of the edge; match the candidate to exactly one provenance record for that relation type and both endpoints. Keep unsupported links unresolved. A listed access state is not acquisition; even an output listed as open is not marked obtained.
- **Association rows — `studyAssociations(studies, associations)`.** Keep all toy association identifiers and their study references. An empty set with available summary statistics yields a zero observed row count in this fixture; an unavailable summary yields a null count, not zero or evidence that no associations exist.

### Checkout replay

From the checkout root, run `node --test test/research-dataset-discovery/scripts/check-coverage-education-and-evidence-linkage.test.mjs`. The shared acceptance fixture exercises the receipts and refusal paths using local inputs only. A replay checks the bounded behaviors above, not any provider or operational claim.

<a id="held-number-sequence-identity"></a>

## Held integer sequence identity

A shared prefix finds candidates; it does not identify a sequence. This example uses only invented integer lists and fictional accessions. No registry, provider, or retrieval is involved.

```json
{"schemaVersion":1,"entries":[{"accession":"FICT-NUM-A","offset":0,"terms":[1,2,4,9,21],"related":[{"type":"related-sequence","accession":"FICT-NUM-B"}]},{"accession":"FICT-NUM-B","offset":3,"terms":[1,2,4,6,13],"related":[{"type":"related-sequence","accession":"FICT-NUM-A"}]}]}
```

The fixture is exactly the single JSON line above, encoded as UTF-8 without the fence or line endings. Pass those bytes to `openHeldNumberSequences` in [the bundled checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-dataset-discovery/scripts/check-held-number-sequence-identity.mjs), which checks their SHA-256 before decoding them.

- Call `snapshot.identify([1, 2, 4])` to get both candidates: `FICT-NUM-A` at index `0` and `FICT-NUM-B` at index `3`. An offset is the index of the first listed term, not an instruction to skip terms.
- Call `snapshot.identify([1, 2, 4], { accession: 'FICT-NUM-B', offset: 3 })` to check the pair against the pinned snapshot. The result selects `FICT-NUM-B` and keeps its `related-sequence` link to `FICT-NUM-A`. A missing or crossed pair leaves the candidates unresolved. Even a longer prefix that leaves only one candidate does not verify its identity.

Verification applies only to these fixture bytes. It says nothing about external sequence identities or access.

<a id="offline-catalog-and-discovery-receipts"></a>

## Offline dataset discovery receipts

Use these checks between candidate identification and acquisition planning. Supply only local metadata in the fixture shapes. The receipts preserve the input evidence and record the reason for each hold; they do not download anything, execute a notebook, resolve a live revision or establish permission. A pin is a supplied immutable identifier in these examples, not a verified provider assertion.

| Incoming evidence | Receipt and hold rule |
| --- | --- |
| Catalog cards | Look up by item type, identifier and exact requested revision, never by title or by a newer revision. Keep a missing revision unresolved. A Space or model is not a dataset; a gated dataset supplies metadata only. Keep configuration and split IDs paired. Preview length is not total population size; only a separately declared count can populate the total. |
| District and county estimates | Retain source, geography type and ID, vintage, measure, estimate and interval for each row. Hold a direct change estimate if those comparability keys differ or uncertainty is unknown. Even aligned keys only advance to method review. |
| Release component matrix | Interpret codes by field using the release-specific pinned codebook. List component availability separately. Do not trend an absent component or silently equate meanings when a reused code changed. |
| School-year measures | Compare school ID and exact school-year key together. Keep the modeled interval and meal-program proxy in distinct fields even after a valid context join; null stays null. |
| As-of shortlist | Preserve each submitted interval, anchor, clock and unit. Do not translate a discovery-age record into an as-of interval. Require covered intervals wholly inside the inclusive request window; record straddling intervals without admitting them. An empty shortlist is a valid outcome. |
| Climate subset metadata | Compare bounding box and temporal coverage as supplied under the same coordinate and time conventions. Compare calendar and the exact variable inventory independently, ignoring only variable order. Correct geography cannot excuse a calendar or variable mismatch. |
| Climate anomaly scenarios | Retain member counts, spread statistic and units, calendar and reference period per scenario. Hold direct comparison if the calendars or periods disagree. A matched period only clears this metadata check, not spatial comparability. |
| Mixed county reporting | Within one county/election/contest and candidate-return measure, compare both the single summary and the sum of distinct reporting-mode counts with a separately supplied reference total. Mark subtotals as cross-checks, and explicitly tagged non-candidate rows as outside the measure. Emit one count only if both views reconcile; otherwise hold. |
| Notebook metadata | Bind the pinned notebook to its exact provider, dataset identifier and revision. Record visibility and permitted uses per split without reading its rows. An allowed preview use cannot support a hidden-split outcome. |
| Dataset selection | Decide eligibility per provider, item and exact revision. Require documented license and access terms, intended use, known bias and split provenance for that record. Shared titles do not carry terms or provenance across records; eligibility is not transfer authorization. |
| Earth-science coverage | Apply the recorded local bounding-box and year-overlap filters separately. Keep each original extent with its axis order and a normalized west/south/east/north extent, plus the date range tied to the source record and query ID. The fixture assumes non-wrapping geographic boxes and inclusive year intervals; it does not transform coordinate systems. |

### Checkout replay

From the checkout root, run `node --test test/research-dataset-discovery/scripts/check-offline-catalog-and-discovery.test.mjs`. The single suite imports the owner-local receipt builders and uses fictional records. It covers exact match and missing-revision behavior, independent discrepancy checks, evidence retention, an empty shortlist and changes that flip a decision. Acceptance is pending replay; live tools, data access and provider behavior are outside this fixture.

<a id="verified-fragment-fixtures"></a>

## Additional synthetic fixtures

These local replays exercise specific acceptance cases. Use the recorded assumptions and limits; an unperformed test remains open. These examples do not authorize external activity.

- [Four dataset discovery checks](#vintage-grain-and-provenance-checks)
- [Offline dataset discovery receipts](#offline-catalog-and-discovery-receipts)
- [Local dataset discovery receipts](#coverage-education-and-evidence-linkage)

<a id="vintage-grain-and-provenance-checks"></a>

## Four dataset discovery checks

These examples use invented, offline records. They are pre-transfer checks, not findings about actual stations, filings, demographic tables, or food studies. The [bundled checker](https://github.com/techiewonk/aio-deep-research/blob/main/skills/research-dataset-discovery/scripts/check-vintage-grain-and-provenance.mjs) exports one function per example. Each takes the matching object from the fixture below and returns a handoff record. The checker is scoped to these example input shapes; it is not a general dataset validator or a live source adapter.

- **Station trends — `stationComparability(station)`.** Keep the reference period and the station-point, quarterly resolution. Compare observed station and quarter cells within the reference period. Report missing seasons and exclude non-shared stations; also report any missing cells within the shared footprint. Withhold a like-for-like comparison if coverage differs or reference cells are missing. Do not impute missing observations or present a slope from the reduced panel as a substitute.
- **NCCS-style Form 990 — `filingLinkage(filing)`.** Keep the filing at reporting-organization grain and record the filing coverage independently of the IPEDS-style campus roster. Compare the documented academic-year labels rather than deriving a school year from the filing date. One return covering two campuses is not two campus observations: retain the amount once at filing grain and emit no campus allocations, even if the academic-year labels are corrected.
- **NHGIS-style linkage — `vintageLinkage(vintage)`.** Keep the demographic table and the school crosswalk separately versioned, with both codebook pointers. Treat geographic codes as vintage-specific: an equal-looking code is not enough. A mismatch requires a documented, validated vintage bridge before joining demographics to schools. The example checker only assesses direct linkage; it does not apply bridges.
- **Food study — `foodStudy(food)`.** Keep composition sources, original mass bases, and the conversion reference separate from sensory protocol deviations. For the dry-basis value, multiply grams per 100 g dry matter by grams dry matter per gram as sold. The normalized composition check does not restore blinding: retain the affected arm and mark its result descriptive only.

```json
{
  "station": {
    "referencePeriod": ["2031-Q1", "2031-Q4"],
    "quarters": ["2031-Q1", "2031-Q2", "2031-Q3", "2031-Q4"],
    "resolution": { "spatial": "station point", "temporal": "calendar quarter", "unit": "fixture units" },
    "series": [
      { "id": "panel-a", "observations": { "A": {"2031-Q1": 10, "2031-Q2": 12, "2031-Q3": 15, "2031-Q4": 11}, "B": {"2031-Q1": 11, "2031-Q2": 13, "2031-Q3": 16, "2031-Q4": 12} } },
      { "id": "panel-b", "observations": { "B": {"2031-Q1": 12, "2031-Q2": 14, "2031-Q4": 12}, "C": {"2031-Q1": 11, "2031-Q2": 13, "2031-Q4": 13} } }
    ]
  },
  "filing": {
    "form": "990", "filingId": "toy-return-1", "organization": "toy-org", "amount": 600,
    "filingGrain": "reporting organization", "filingAcademicYear": "2030-31",
    "coveredCampuses": ["C1", "C2"], "campusRosterAcademicYear": "2031-32",
    "campusRoster": ["C1", "C2"],
    "coverageCaveat": "This fixture covers only the listed filing organization; no campus-level amounts or coverage of nonfilers are established."
  },
  "vintage": {
    "demographics": { "vintage": "2030", "codebook": "fixture:demographics/2030@v1#area-code", "rows": [{"areaCode": "01", "households": 20}] },
    "crosswalk": { "vintage": "2040", "codebook": "fixture:school-crosswalk/2040@v3#area-code", "rows": [{"areaCode": "01", "schoolId": "toy-school"}] }
  },
  "food": {
    "values": [
      { "id": "toy-cracker", "component": "starch", "gramsPer100g": 40, "basis": "dry", "source": "fixture:composition@v1#cracker", "conversion": {"dryGramsPerGramAsSold": 0.75, "source": "fixture:mass-log@v2#cracker"} },
      { "id": "toy-biscuit", "component": "starch", "gramsPer100g": 35, "basis": "as-sold", "source": "fixture:composition@v1#biscuit" }
    ],
    "sensoryArms": [
      { "id": "arm-a", "blindBroken": false },
      { "id": "arm-b", "blindBroken": true, "deviation": "Sample identity disclosed before rating.", "source": "fixture:sensory-log@v1#arm-b" }
    ]
  }
}
```
