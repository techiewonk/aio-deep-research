import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  filingLinkage, foodStudy, stationComparability, vintageLinkage,
} from '../../../skills/research-dataset-discovery/scripts/check-vintage-grain-and-provenance.mjs';

const asset = new URL('../../../skills/research-dataset-discovery/assets/vintage-grain-and-provenance-checks.md', import.meta.url);
const fixture = JSON.parse(readFileSync(asset, 'utf8').match(/```json\r?\n([\s\S]+?)\r?\n```/)[1]);

test('station record identifies the reference period, missing season and changed footprint', () => {
  const { station } = fixture;
  const record = stationComparability(station);
  assert.deepEqual(record.referencePeriod, ['2031-Q1', '2031-Q4']);
  assert.equal(record.seasonalTreatment, 'compare matching calendar quarters only; do not impute');
  assert.deepEqual(record.resolution, { spatial: 'station point', temporal: 'calendar quarter', unit: 'fixture units' });
  assert.deepEqual(record.sharedStations, ['B']);
  assert.deepEqual(record.panels, [
    { id: 'panel-a', observedStations: ['A', 'B'], excludedStations: ['A'], excludedSeasons: [], missingSharedCells: [] },
    { id: 'panel-b', observedStations: ['B', 'C'], excludedStations: ['C'], excludedSeasons: ['2031-Q3'],
      missingSharedCells: [{ station: 'B', quarter: '2031-Q3' }] },
  ]);
  assert.deepEqual(record.checks, ['changed-station-footprint', 'missing-season', 'incomplete-shared-coverage']);
  assert.equal(record.comparison, 'withheld');

  const complete = structuredClone(station);
  complete.series[1].observations.B['2031-Q3'] = 0;
  complete.series[1].observations.C['2031-Q3'] = 12;
  assert.deepEqual(stationComparability(complete).checks, ['changed-station-footprint']);
  complete.series[1].observations.A = complete.series[1].observations.C;
  delete complete.series[1].observations.C;
  assert.equal(stationComparability(complete).comparison, 'coverage-compatible');
});

test('consolidated Form 990 amount remains at filing grain and the academic-year mismatch is visible', () => {
  const { filing } = fixture;
  const record = filingLinkage(filing);
  assert.deepEqual(record.filing, {
    form: '990', filingId: 'toy-return-1', organization: 'toy-org', amount: 600,
    grain: 'reporting organization', academicYear: '2030-31',
  });
  assert.equal(record.rosterAcademicYear, '2031-32');
  assert.deepEqual(record.coveredCampuses, ['C1', 'C2']);
  assert.equal(record.coverageCaveat, filing.coverageCaveat);
  assert.match(record.coverageCaveat, /nonfilers/);
  assert.deepEqual(record.issues, ['consolidated-filing', 'academic-year-not-aligned']);
  assert.equal(record.campusAllocation, 'withheld');
  assert.deepEqual(record.campusAllocations, []);
  const aligned = filingLinkage({ ...filing, campusRosterAcademicYear: '2030-31' });
  assert.deepEqual(aligned.issues, ['consolidated-filing']);
  assert.equal(aligned.campusAllocation, 'withheld');
  assert.deepEqual(aligned.campusAllocations, []);
});

test('matching-looking demographic and school codes cannot bypass a vintage mismatch', () => {
  const { vintage } = fixture;
  assert.equal(vintage.demographics.rows[0].areaCode, vintage.crosswalk.rows[0].areaCode);
  const record = vintageLinkage(vintage);
  assert.deepEqual(record.demographics, { vintage: '2030', codebook: 'fixture:demographics/2030@v1#area-code' });
  assert.deepEqual(record.crosswalk, { vintage: '2040', codebook: 'fixture:school-crosswalk/2040@v3#area-code' });
  assert.deepEqual(record.issues, ['documented-vintage-bridge-required']);
  assert.equal(record.directLinkage, 'withheld');
  assert.deepEqual(record.linkedRows, []);
  // A shared vintage does not make unequal keys match.
  const aligned = { ...vintage, crosswalk: { ...vintage.crosswalk, vintage: '2030',
    codebook: 'fixture:school-crosswalk/2030@v1#area-code' } };
  assert.equal(vintageLinkage(aligned).directLinkage, 'eligible-for-key-validation');
  aligned.crosswalk.rows = [{ areaCode: '02', schoolId: 'toy-school' }];
  assert.deepEqual(vintageLinkage(aligned).issues, ['no-shared-code']);
  assert.equal(vintageLinkage(aligned).directLinkage, 'withheld');
});

test('food composition is normalized with provenance without repairing the broken sensory blind', () => {
  const { food } = fixture;
  const record = foodStudy(food);
  assert.deepEqual(record.composition, [
    { id: 'toy-cracker', component: 'starch', source: 'fixture:composition@v1#cracker',
      original: { gramsPer100g: 40, basis: 'dry' }, normalized: { gramsPer100g: 30, basis: 'as-sold' },
      conversion: { dryGramsPerGramAsSold: 0.75, source: 'fixture:mass-log@v2#cracker' } },
    { id: 'toy-biscuit', component: 'starch', source: 'fixture:composition@v1#biscuit',
      original: { gramsPer100g: 35, basis: 'as-sold' }, normalized: { gramsPer100g: 35, basis: 'as-sold' }, conversion: null },
  ]);
  assert.deepEqual(record.sensory, [
    { id: 'arm-a', blindBroken: false, inference: 'no blinding break recorded' },
    { id: 'arm-b', blindBroken: true, deviation: 'Sample identity disclosed before rating.',
      source: 'fixture:sensory-log@v1#arm-b', inference: 'descriptive-only; not evidence from a blinded arm' },
  ]);
  const undocumented = structuredClone(food);
  delete undocumented.values[0].conversion.source;
  assert.throws(() => foodStudy(undocumented), /documented conversion/);
});
