// Offline handoff checks for the synthetic discovery cases in the companion asset.
const hasValue = (quarters, quarter) => Number.isFinite(quarters[quarter]);

export function stationComparability({ referencePeriod, quarters, resolution, series }) {
  const [start, end] = referencePeriod;
  const referenceQuarters = quarters.filter(quarter => quarter >= start && quarter <= end);
  if (series.length !== 2 || referenceQuarters.length === 0) {
    throw new TypeError('Expected two series and at least one reference quarter');
  }
  const footprints = series.map(({ observations }) => Object.keys(observations)
    .filter(station => referenceQuarters.some(quarter => hasValue(observations[station], quarter)))
    .sort());
  const shared = footprints[0].filter(station => footprints[1].includes(station));
  const panels = series.map(({ id, observations }, i) => ({
    id,
    observedStations: footprints[i],
    excludedStations: footprints[i].filter(station => !shared.includes(station)),
    excludedSeasons: referenceQuarters.filter(quarter =>
      !footprints[i].some(station => hasValue(observations[station], quarter))),
    missingSharedCells: shared.flatMap(station => referenceQuarters
      .filter(quarter => !hasValue(observations[station], quarter))
      .map(quarter => ({ station, quarter }))),
  }));
  const checks = [];
  if (shared.length === 0) checks.push('no-shared-stations');
  if (panels.some(panel => panel.excludedStations.length)) checks.push('changed-station-footprint');
  if (panels.some(panel => panel.excludedSeasons.length)) checks.push('missing-season');
  if (panels.some(panel => panel.missingSharedCells.length)) checks.push('incomplete-shared-coverage');
  return {
    referencePeriod, resolution, referenceQuarters, sharedStations: shared, panels, checks,
    seasonalTreatment: 'compare matching calendar quarters only; do not impute',
    comparison: checks.length ? 'withheld' : 'coverage-compatible',
  };
}

export function filingLinkage({ form, filingId, organization, amount, filingGrain, filingAcademicYear,
  coveredCampuses, campusRosterAcademicYear, campusRoster, coverageCaveat }) {
  const issues = [];
  if (coveredCampuses.length > 1) issues.push('consolidated-filing');
  if (!filingAcademicYear || filingAcademicYear !== campusRosterAcademicYear) issues.push('academic-year-not-aligned');
  if (!coveredCampuses.length || coveredCampuses.some(campus => !campusRoster.includes(campus))) {
    issues.push('filing-campus-coverage-not-confirmed');
  }
  return {
    filing: { form, filingId, organization, amount, grain: filingGrain, academicYear: filingAcademicYear },
    rosterAcademicYear: campusRosterAcademicYear,
    coveredCampuses, coverageCaveat, issues,
    campusAllocation: 'withheld', campusAllocations: [],
  };
}

export function vintageLinkage({ demographics, crosswalk }) {
  const metadata = ({ vintage, codebook }) => ({ vintage, codebook });
  const demographicCodes = new Set(demographics.rows.map(row => row.areaCode));
  const sharedCodes = new Set(crosswalk.rows.map(row => row.areaCode).filter(code => demographicCodes.has(code)));
  const issues = [];
  if (!demographics.codebook || !crosswalk.codebook) issues.push('missing-codebook');
  if (!demographics.vintage || demographics.vintage !== crosswalk.vintage) issues.push('documented-vintage-bridge-required');
  if (!sharedCodes.size) issues.push('no-shared-code');
  return {
    demographics: metadata(demographics), crosswalk: metadata(crosswalk),
    issues, directLinkage: issues.length ? 'withheld' : 'eligible-for-key-validation',
    // This preflight never transfers rows or validates bridge cardinality.
    linkedRows: [],
  };
}

export function foodStudy({ values, sensoryArms }) {
  const composition = values.map(({ id, component, gramsPer100g, basis, source, conversion }) => {
    const factor = basis === 'as-sold' ? 1 : conversion?.dryGramsPerGramAsSold;
    if (!source || !(Number.isFinite(gramsPer100g) && gramsPer100g >= 0 && gramsPer100g <= 100) ||
        (basis !== 'as-sold' && (basis !== 'dry' || !conversion?.source || !(factor > 0 && factor <= 1)))) {
      throw new TypeError('Composition value lacks a supported mass basis or documented conversion');
    }
    return {
      id, component, source, original: { gramsPer100g, basis },
      normalized: { gramsPer100g: gramsPer100g * factor, basis: 'as-sold' },
      conversion: basis === 'dry' ? conversion : null,
    };
  });
  const sensory = sensoryArms.map(({ id, blindBroken, deviation, source }) => blindBroken
    ? { id, blindBroken, deviation, source, inference: 'descriptive-only; not evidence from a blinded arm' }
    : { id, blindBroken, inference: 'no blinding break recorded' });
  return { composition, sensory };
}
