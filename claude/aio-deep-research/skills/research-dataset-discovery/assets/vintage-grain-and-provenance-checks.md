# Four dataset discovery checks

These examples use invented, offline records. They are pre-transfer checks, not findings about actual stations, filings, demographic tables, or food studies. The [bundled checker](../scripts/check-vintage-grain-and-provenance.mjs) exports one function per example. Each takes the matching object from the fixture below and returns a handoff record. The checker is scoped to these example input shapes; it is not a general dataset validator or a live source adapter.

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
