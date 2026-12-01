import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  competingClaims, benchmarkAccessDifferences, contributionIntake, corpusAffiliations,
  cumulativeUpdate, mixedMatrix, conversionPlan, indirectEffectGate, coverageMatrix,
} from '../../../skills/research-evidence-synthesis/scripts/check-anchored-claims-and-measurements.mjs';

// All report labels, values, appraisal-like declarations and source anchors are fictional.
const anchor = (sourceId, locator) => ({ sourceId, locator,
  sourceSha256: createHash('sha256').update(`fixture-only:${sourceId}`).digest('hex') });

const scope = { population: 'beginner puzzle clubs', outcome: 'seconds to complete', comparator: 'no hint', window: 'first session' };
test('challenge to A does not support B; mismatched scope, contradictory result and formal violation stay separate', () => {
  const propositions = [
    { id: 'A', scope, statement: 'A hint shortens completion time in beginner clubs.' },
    { id: 'B', scope, statement: 'A hint lengthens completion time in beginner clubs.' },
  ];
  const [a, b] = competingClaims(propositions, [
    { id: 'E1', claimId: 'A', ...anchor('held-a', '/rows/0'), scope, kind: 'empirical', finding: 'incompatible', result: 'Declared incompatible with a shortening effect.' },
    { id: 'E2', claimId: 'B', ...anchor('held-b', '/rows/2'), scope: { ...scope, population: 'experienced clubs', outcome: 'count of puzzles completed' }, kind: 'empirical', finding: 'supports', result: 'An opposite reported direction under a changed scope.' },
    { id: 'E3', claimId: 'A', ...anchor('held-a', '/rules/0'), kind: 'assumption', finding: 'violated', assumption: 'All puzzle packs have equal numbers of pieces.', result: 'One pack has a different piece count.' },
  ]);
  assert.equal(a.disposition, 'challenged');
  assert.deepEqual(a.evidence.map(e => [e.locator, e.disposition]), [['/rows/0', 'same-scope-contradiction'], ['/rules/0', 'assumption-violation']]);
  assert.equal(b.disposition, 'unestablished');
  assert.equal(b.evidence[0].disposition, 'noncomparable');
  assert.deepEqual(b.evidence[0].scopeGap, ['population', 'outcome']);
  const [unresolved] = competingClaims(propositions, [{ ...a.evidence[0], scope: { ...scope, window: null } }]);
  assert.equal(unresolved.evidence[0].disposition, 'comparability-unresolved');
});

test('published benchmark addendum isolates two access mismatches', () => {
  const control = { trainingTestNodes: 'not-used', targetValidationLabels: 'not-used' };
  assert.equal(benchmarkAccessDifferences(control, control).disposition, 'same-declared-access');
  for (const field of Object.keys(control)) {
    assert.deepEqual(benchmarkAccessDifferences(control, { ...control, [field]: 'used' }),
      { disposition: 'noncomparable', differences: [field] });
  }
  assert.equal(benchmarkAccessDifferences(control, { trainingTestNodes: 'used' }).disposition, 'comparability-unresolved');
});

test('saved comparison preserves contribution IDs and absent property without granting verification', () => {
  const comparison = { id: 'saved-board', ...anchor('fictional-comparison', '/comparison'), contributions: [
    { id: 'C11', claim: 'Board A has a recorded score.', metric: 'completed tasks', locator: '/comparison/contributions/0' },
    { id: 'C12', claim: 'Board B has a recorded score.', locator: '/comparison/contributions/1', verification: 'verified' },
  ] };
  const result = contributionIntake(comparison);
  assert.equal(result.id, 'saved-board');
  assert.equal(result.sourceSha256, comparison.sourceSha256);
  assert.deepEqual(result.contributions.map(({ id, metric, verification }) => [id, metric, verification]), [
    ['C11', { status: 'reported', value: 'completed tasks' }, 'unverified'], ['C12', { status: 'missing' }, 'unverified'],
  ]);
  assert.throws(() => contributionIntake({ ...comparison, contributions: [comparison.contributions[0], comparison.contributions[0]] }), /duplicate/);
});

test('duplicate work counts once without flattening dated affiliations or implying citation completeness', () => {
  const paper = { id: 'W-1', year: 2020, journalCandidates: ['Fictional Puzzle Bulletin'] };
  const corpus = { snapshotId: 'export-r1', capturedOn: '2024-01-01', yearWindow: [2020, 2022], yearCoverage: [],
    papers: [paper, { ...paper }], citationCoverage: 'partial', affiliations: [
      { ...anchor('export-r1', '/affiliations/0'), authorId: 'A-1', affiliationId: 'club-red', fromYear: 2018, toYear: 2020 },
      { ...anchor('export-r1', '/affiliations/1'), authorId: 'A-1', affiliationId: 'club-blue', fromYear: 2021, toYear: 2023 },
    ] };
  const result = corpusAffiliations(corpus);
  assert.equal(result.totalWorks, 1);
  assert.deepEqual(result.duplicateRows, [{ id: 'W-1', firstIndex: 0, duplicateIndex: 1 }]);
  assert.deepEqual(result.periods, corpus.affiliations);
  assert.equal(result.citationCoverage, 'partial');
  assert.match(result.limits, /incomplete/);
});

const estimand = { population: scope.population, outcome: scope.outcome, contrast: 'hint minus no hint', window: scope.window, unit: 'seconds' };
const report = (reportId, studyId, effect, extra) => ({ ...anchor(reportId, '/effect'), reportId, studyId, estimand, effect, se: 2,
  independence: 'reviewed-independent', ...extra });
function close(actual, expected) { assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`); }

test('cumulative update preserves both intervals and excludes duplicate and incompatible reports', () => {
  const seed = { priorRevision: 'R1', nextRevision: 'R2', estimand,
    before: [report('R-A', 'A', -2), report('R-B', 'B', 0)], incoming: [
      report('R-C', 'C', 2), report('R-D', 'A', 99), report('R-E', 'E', 99, { estimand: { ...estimand, window: 'final session' } }),
    ] };
  const result = cumulativeUpdate(seed);
  assert.deepEqual(result.decisions.map(row => row.disposition), ['included', 'duplicate-report', 'incompatible-estimand']);
  assert.deepEqual(result.before.reportIds, ['R-A', 'R-B']);
  assert.deepEqual(result.after.reportIds, ['R-A', 'R-B', 'R-C']);
  assert.deepEqual([result.before.revision, result.after.revision], ['R1', 'R2']);
  assert.deepEqual(result.after.sources.map(row => row.locator), ['/effect', '/effect', '/effect']);
  close(result.before.estimate, -1);
  close(result.after.estimate, 0);
  for (const [receipt, n, center] of [[result.before, 2, -1], [result.after, 3, 0]]) {
    const margin = 3.92 / Math.sqrt(n);
    receipt.interval95.forEach((bound, i) => close(bound, center + (i ? margin : -margin)));
  }
  const noUpdate = cumulativeUpdate({ ...seed, incoming: seed.incoming.slice(1) });
  assert.deepEqual(noUpdate.before.interval95, noUpdate.after.interval95);
});

test('mixed comparison distinguishes zero, missingness and text while refusing unit ranking', () => {
  const matrix = mixedMatrix([
    { id: 'a-time', ...anchor('A', '/results/time'), field: 'time', kind: 'numeric', value: 0, unit: 'seconds' },
    { id: 'b-time', ...anchor('B', '/results'), field: 'time', kind: 'missing', reason: 'not reported' },
    { id: 'c-time', ...anchor('C', '/results/time'), field: 'time', kind: 'numeric', value: 2, unit: 'minutes' },
    { id: 'c-eligible', ...anchor('C', '/methods/eligibility'), field: 'eligibility', kind: 'text', value: 'beginner groups only' },
  ]);
  assert.deepEqual(matrix.cells.map(c => [c.locator, c.kind, c.value]), [
    ['/results/time', 'numeric', 0], ['/results', 'missing', undefined], ['/results/time', 'numeric', 2],
    ['/methods/eligibility', 'text', 'beginner groups only'],
  ]);
  assert.equal(Object.hasOwn(matrix.cells[1], 'value'), false);
  assert.deepEqual(matrix.incompatibleUnitFields, ['time']);
  assert.equal(matrix.rank, 'not-produced');
});

test('direction and scale align for independent rows but paired variance is not imputed', () => {
  const target = { construct: 'completion time', unit: 'seconds', contrast: 'hint minus no hint' };
  const effect = (id, extra) => ({ id, ...anchor(id, '/effect'), ...target, design: 'independent', effect: -90, se: 6, ...extra });
  const [first, reversed, paired] = conversionPlan(target, [effect('E1'), effect('E2', {
    contrast: 'no hint minus hint', reverseOf: target.contrast, unit: 'minutes', effect: 1.5, se: 0.1,
  }), effect('E3', { design: 'paired', pairedVariance: null })]);
  assert.deepEqual([first.alignedEffect, first.alignedSe], [-90, 6]);
  assert.deepEqual([reversed.alignedEffect, reversed.alignedSe, reversed.orientation, reversed.factor], [-90, 6, -1, 60]);
  assert.equal(paired.disposition, 'withheld');
  assert.equal(paired.reason, 'missing-paired-variance');
  assert.equal(Object.hasOwn(paired, 'alignedEffect'), false);
});

test('unresolved within-study covariance and incompatible scales block joint pooling', () => {
  const row = (id, studyId, path, scale) => ({ id, studyId, path, scale, effect: 0.2, estimand: `effect through ${path}`, ...anchor(studyId, `/paths/${id}`) });
  const rows = [row('E1', 'A', 'familiarity', 'seconds'), row('E2', 'A', 'attention', 'seconds'), row('E3', 'B', 'familiarity', 'log odds')];
  const result = indirectEffectGate(rows);
  assert.equal(result.jointPooling, 'blocked');
  assert.deepEqual(result.unresolvedStudyIds, ['A']);
  assert.deepEqual(result.reasons, ['incompatible-scales', 'distinct-estimands', 'within-study-covariance-not-resolved']);
  assert.deepEqual(result.separateReportedEstimands, rows);
});

test('only eligible completed empty cells lead to gaps; representation is not resolution or external validation', () => {
  const cell = (population, outcome, extra) => ({ population, outcome, ...anchor('desk-review', `/${population}/${outcome}`), eligible: true,
    search: 'completed', comparability: 'comparable', studies: [], ...extra });
  const study = (id, resolution) => ({ id, ...anchor(id, '/subgroups'), representation: 'represented', resolution, externalValidation: 'not-demonstrated' });
  const result = coverageMatrix(['new', 'returning'], ['time', 'accuracy', 'enjoyment'], [
    cell('new', 'time'), cell('new', 'accuracy', { search: 'unsearched' }), cell('new', 'enjoyment', { comparability: 'incomparable' }),
    cell('returning', 'time', { eligible: false }), cell('returning', 'accuracy', { studies: [study('A', 'not-reported'), study('B', 'subgroup-result')] }),
    cell('returning', 'enjoyment', { comparability: 'undetermined' }),
  ]);
  assert.deepEqual(result.apparentGapLeads, [{ population: 'new', outcome: 'time' }]);
  assert.deepEqual(result.cells.map(c => c.disposition), ['confirmed-empty', 'unsearched', 'incomparable', 'out-of-scope', 'reviewed-evidence', 'undetermined']);
  assert.deepEqual(result.cells[4].studies.map(s => [s.representation, s.resolution, s.externalValidation]), [
    ['represented', 'not-reported', 'not-demonstrated'], ['represented', 'subgroup-result', 'not-demonstrated'],
  ]);
});
