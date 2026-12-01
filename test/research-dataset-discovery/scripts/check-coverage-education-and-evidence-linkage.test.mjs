import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  coverageReceipt, cohortRate, campusCoverage, earningsCrosswalk, schoolRelease, catalogLinks,
  studyAssociations, reportedCoverage, climateLedger, proficiency, mirrorGrade, waveRates,
} from '../../../skills/research-dataset-discovery/scripts/check-coverage-education-and-evidence-linkage.mjs';

test('earth coverage keeps each extent and its DOI, source and query', () => {
  const query = { id: 'q1', expression: 'toy rectangle around 12 E, 46 N' };
  const records = [
    { doi: '10.0000/mock.a', source: 'card-a', metadata: { format: 'named',
      bounds: { west: 10, south: 44, east: 14, north: 48 }, dates: ['2001-01-01', '2002-12-31'] } },
    { doi: '10.0000/mock.b', source: 'card-b', metadata: { format: 'delimited',
      bounds: '12;46;16;50', dates: '01.01.2005/31.12.2006' } },
  ];
  const receipts = coverageReceipt(query, records);
  assert.deepEqual(receipts.map(row => row.normalized), [
    { bbox: [10, 44, 14, 48], start: '2001-01-01', end: '2002-12-31' },
    { bbox: [12, 46, 16, 50], start: '2005-01-01', end: '2006-12-31' },
  ]);
  for (const [i, row] of receipts.entries()) {
    assert.deepEqual([row.doi, row.source, row.original, row.query],
      [records[i].doi, records[i].source, records[i].metadata, query]);
    assert.notEqual(row.original, records[i].metadata);
  }
  assert.throws(() => coverageReceipt(query, [{ ...records[1], metadata: { ...records[1].metadata,
    dates: '30.02.2005/31.12.2006' } }]), /invalid day/);
});

test('keep both enrollment and completion denominators without a common rate', () => {
  const enrollment = { cohort: 'term-a', eligibility: 'all first-term registrants', denominator: 120 };
  const completion = { cohort: 'term-a', eligibility: 'full-time first-term registrants', denominator: 80, numerator: 50 };
  assert.deepEqual(cohortRate(enrollment, completion), { enrollment, completion, commonRate: null,
    reason: 'different-cohort-or-denominator' });
  assert.equal(cohortRate(completion, completion).commonRate, 0.625);
});

test('branch-period card retains reporting break and mirror limits alongside zero and null', () => {
  const config = { mirror: 'copy-a', primary: 'register-a', mirrorLimits: 'mirror contains only listed branch-periods',
    regimes: [{ id: 'old', from: 2020 }, { id: 'new', from: 2021 }] };
  const rows = [
    { branch: 'branch-a', year: 2020, state: 'reported', value: 2 },
    { branch: 'branch-a', year: 2021, state: 'reported', value: 0 },
    { branch: 'branch-b', year: 2021, state: 'unreported', value: null },
  ];
  assert.deepEqual(campusCoverage(rows, config), { mirror: config.mirror, primary: config.primary,
    mirrorLimits: config.mirrorLimits, break: { year: 2021, before: 'old', after: 'new' },
    rows: rows.map((row, i) => ({ ...row, regime: i === 0 ? 'old' : 'new' })) });
  assert.throws(() => campusCoverage([...rows, rows[1]], config), /duplicate branch-period/);
});

test('earnings metrics with matching labels but distinct horizons retain their definitions and suppression', () => {
  const early = { field: 'income_3', label: 'Median income', cohort: 'entry group A', anchor: 'entry',
    unit: 'fictional credits', horizonYears: 3, state: 'reported', value: 40 };
  const late = { ...early, field: 'income_7', cohort: 'completion group A', anchor: 'completion', horizonYears: 7, value: 55 };
  const suppressed = { ...late, cohort: 'completion group B', state: 'suppressed', value: null };
  assert.deepEqual(earningsCrosswalk([early, late, suppressed]), [early, late, suppressed]);
  assert.throws(() => earningsCrosswalk([{ ...suppressed, value: 0 }]), /only for reported cells/);
});

test('school aliases are release-specific and school identifiers retain width and grain', () => {
  const dictionaries = [
    { year: 2019, revision: 'dict-a', idWidth: 5, aliases: { n: 'enrollment' } },
    { year: 2020, revision: 'dict-b', idWidth: 5, aliases: { registered: 'enrollment' } },
  ];
  const row = { year: 2020, grain: 'school', id: '00124', field: 'registered', value: 15 };
  assert.deepEqual(schoolRelease(row, dictionaries), { ...row, canonicalField: 'enrollment', dictionary: 'dict-b' });
  assert.throws(() => schoolRelease({ ...row, year: 2019 }, dictionaries), /not declared for year/);
  assert.throws(() => schoolRelease({ ...row, grain: 'district' }, dictionaries), /not school grain/);
  assert.throws(() => schoolRelease({ ...row, id: 124 }, dictionaries), /fixed-width string/);
});

test('project graph links require typed evidence and discovery never implies obtaining an output', () => {
  const project = 'proj-a';
  const outputs = [{ id: 'doc-a', access: 'listed-open' }, { id: 'data-a', access: 'restricted' }];
  const links = [
    { id: 'link-a', project, output: 'doc-a', type: 'reports', evidenceId: 'e1' },
    { id: 'link-b', project, output: 'data-a', type: 'produces', evidenceId: 'e2' },
    { id: 'link-c', project, output: 'data-a', type: 'uses', evidenceId: 'e2' },
  ];
  const evidence = links.slice(0, 2).map(({ evidenceId, output, type }) => ({ id: evidenceId, project, output, type, source: 'toy catalog' }));
  assert.deepEqual(catalogLinks({ project, outputs, links, evidence }), { project,
    outputs: outputs.map(row => ({ ...row, discovered: true, obtained: false })),
    links: links.map((row, i) => ({ ...row, status: i < 2 ? 'supported-in-fixture' : 'unresolved', evidence: evidence[i] ?? null })) });
});

test('study joins distinguish unavailable statistics from zero observed associations', () => {
  const studies = [
    { id: 'study-a', statistics: 'available', source: 'toy index' },
    { id: 'study-b', statistics: 'unavailable', source: 'toy index' },
    { id: 'study-c', statistics: 'available', source: 'toy index' },
  ];
  const associations = [
    { id: 'assoc-a', study: 'study-a', source: 'toy rows' },
    { id: 'assoc-b', study: 'study-a', source: 'toy rows' },
  ];
  assert.deepEqual(studyAssociations(studies, associations), [
    { ...studies[0], associations, observedCount: 2 },
    { ...studies[1], associations: [], observedCount: null },
    { ...studies[2], associations: [], observedCount: 0 },
  ]);
  assert.throws(() => studyAssociations(studies, [{ ...associations[0], study: 'unknown' }]), /orphan study/);
});

test('coverage denominator counts only reported cells, including zero', () => {
  const rows = [
    { cohort: 'a', state: 'suppressed', value: null },
    { cohort: 'b', state: 'reported', value: 0 },
    { cohort: 'c', state: 'out-of-coverage', value: null },
  ];
  assert.deepEqual(reportedCoverage(rows), { rows, denominator: { cells: 1,
    scope: 'reported cells only, including reported zero; not all eligible cohorts or people' } });
});

test('paired climate alternatives use the same unequal areas, model, scenario, calendar and baseline', () => {
  const grid = [{ id: 'low', latitude: 0, area: 3 }, { id: 'high', latitude: 60, area: 1 }];
  const choices = [{ method: 'choice-a', values: { low: 10, high: 18 } }, { method: 'choice-b', values: { low: 14, high: 10 } }];
  const input = { model: 'model-a', scenario: 'scenario-a', calendar: '360_day', baseline: 'toy years 01–20', grid, choices };
  assert.deepEqual(climateLedger(input), { ...input,
    choices: [{ ...choices[0], mean: 12 }, { ...choices[1], mean: 13 }] });
  assert.throws(() => climateLedger({ ...input, choices: [choices[0], { ...choices[1], values: { low: 14 } }] }), /unpaired/);
});

test('proficiency measures with incompatible definitions and suppression are not pooled', () => {
  const rows = [
    { jurisdiction: 'region-a', definition: 'threshold-a', regime: 'exam-a', population: 'year 4', tested: 20, state: 'reported', value: 12 },
    { jurisdiction: 'region-b', definition: 'threshold-b', regime: 'exam-b', population: 'year 4', tested: 30, state: 'suppressed', value: null },
  ];
  assert.deepEqual(proficiency(rows), { rows, issues: ['incompatible-assessments', 'incomplete-counts'], pooledRate: null });
});

test('reject a different release even with identical bytes; recode accepted bytes with their codebook', () => {
  const payload = '{"grade":"K0"}';
  const sha256 = createHash('sha256').update(payload).digest('hex');
  const accepted = { source: 'mirror-a', release: 'r1', grain: 'school', payload };
  const pin = { release: 'r1', grain: 'school', sha256, codebook: { revision: 'book-r1', release: 'r1', grades: { K0: 'entry grade' } } };
  assert.deepEqual(mirrorGrade(accepted, pin), { source: 'mirror-a', release: 'r1', grain: 'school', sha256,
    grade: { original: 'K0', normalized: 'entry grade', codebook: 'book-r1' } });
  assert.throws(() => mirrorGrade({ ...accepted, source: 'mirror-b', release: 'r2' }, pin), /different release/);
  assert.throws(() => mirrorGrade({ ...accepted, payload: `${payload}\n` }, pin), /different file identity/);
  assert.throws(() => mirrorGrade(accepted, { ...pin, codebook: { ...pin.codebook, release: 'r2' } }), /not declared for release/);
});

test('survey wave retains string ID and frame and withholds suppressed subgroup rate', () => {
  const rows = [
    { wave: 'w1', frame: 'universe', id: '0012', subgroup: 'group-a', numerator: 5, denominator: { state: 'reported', value: 20 } },
    { wave: 'w2', frame: 'sampled', id: '0012', subgroup: 'group-a', numerator: 2, denominator: { state: 'suppressed', value: null } },
  ];
  assert.deepEqual(waveRates(rows, 4), [{ ...rows[0], rate: 0.25 }, { ...rows[1], rate: null }]);
  assert.throws(() => waveRates([{ ...rows[1], denominator: { state: 'suppressed', value: 0 } }], 4), /only for reported cells/);
});
