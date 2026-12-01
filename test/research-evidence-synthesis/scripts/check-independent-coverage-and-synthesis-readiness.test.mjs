import assert from 'node:assert/strict';
import test from 'node:test';
import { independentCoverage, coverageAudit, indirectFeasibility, synthesisHandoff, certaintyProfiles,
  marketCoverage, scenarioComparison, regularityRecord } from '../../../skills/research-evidence-synthesis/scripts/check-independent-coverage-and-synthesis-readiness.mjs';

// All identifiers, locators and observations below are fictional workshop fixture data.
const nodes = ['A', 'B', 'C', 'D'].map(id => ({ id }));
const edges = [
  { id: 'ab', a: 'A', b: 'B', studyId: 'pair-1', ref: 'mock-1:p2', verified: true, modifiers: { population: 'introductory' } },
  { id: 'bc', a: 'B', b: 'C', studyId: 'pair-2', ref: 'mock-2:p4', verified: true, modifiers: { population: 'advanced' } },
];

test('independence is additional to reviewed grouping; continue if an independent stratum is short', () => {
  const reports = [
    { id: 'R1', stratum: 'intro', collection: 'C1', lineageBreakRef: 'mock-1:collection' },
    { id: 'R2', stratum: 'intro', collection: 'C1', lineageBreakRef: 'mock-2:collection' },
    { id: 'R3', stratum: 'advanced', collection: null, lineageBreakRef: null },
    { id: 'R4', stratum: 'intro', collection: 'C2', lineageBreakRef: 'mock-4:separate-intake-log' },
  ].map((row, i) => ({ ...row, sourceSha256: String(i + 1).repeat(64) }));
  const grouping = { unresolvedPaths: ['R3'], groups: [[0, 1], [2], [3]].map(indices => ({ evidencePaths:
    indices.map(i => ({ id: reports[i].id, sourceSha256: reports[i].sourceSha256 })) })) };
  const reqs = [{ id: 'intro', minimum: 2 }, { id: 'advanced', minimum: 1 }];
  const result = independentCoverage(grouping, reports, reqs);
  assert.equal(result.independentCollections, 2);
  assert.deepEqual(result.groups.map(group => [group.reportIds, group.countable]), [[['R1', 'R2'], true], [['R3'], false], [['R4'], true]]);
  assert.deepEqual(result.unresolvedPaths, ['R3']);
  assert.deepEqual(result.strata.map(row => row.status), ['met-on-held-records', 'open']);
  assert.equal(result.stopping, 'continue: unmet independent coverage');
  assert.equal(independentCoverage(grouping, reports.map(row => row.id === 'R4' ? { ...row, lineageBreakRef: null } : row), reqs).independentCollections, 1);
  assert.throws(() => independentCoverage(grouping, reports.slice(1), reqs), /reconcile/);
});

test('coverage ranking separates unsearched, single lineage, and unverified links', () => {
  const audit = coverageAudit(nodes, [
    { id: 'empty', search: 'not-searched', priority: 3, links: [] },
    { id: 'thin', search: 'searched', priority: 1, links: ['report-1', 'report-2'].map(id => ({ id, status: 'verified', lineage: 'same', ref: `${id}:table` })) },
    { id: 'weak', search: 'searched', priority: 2, links: [{ id: 'pending-link', status: 'unverified' }] },
  ], edges);
  assert.deepEqual(audit.ranked, ['empty', 'weak', 'thin']);
  assert.deepEqual(audit.cells.map(row => [row.state, row.search, row.verified, row.pending]), [
    ['empty', 'not-searched', 0, []], ['single', 'searched', 1, []], ['unverified', 'searched', 0, ['pending-link']],
  ]);
  assert.deepEqual(audit.isolated, ['D']);
});

test('a connected bridge with different populations does not justify an indirect comparison', () => {
  const result = indirectFeasibility(nodes, edges, ['A', 'B', 'C'], ['population']);
  assert.equal(result.status, 'not-justified');
  assert.deepEqual(result.legs.map(leg => leg[0].studyId), ['pair-1', 'pair-2']);
  assert.deepEqual(result.components, [['A', 'B', 'C'], ['D']]);
  assert.deepEqual(result.disconnected, ['D']);
  assert.deepEqual(result.mismatches, [{ key: 'population', status: 'mismatch', values: ['introductory', 'advanced'] }]);
  assert.equal(indirectFeasibility(nodes, edges, ['A', 'B', 'C'], ['sessionLength']).mismatches[0].status, 'missing');
});

const protocol = { revision: 'mock-v1', outcome: 'completion', estimand: 'completion rate ratio', measure: 'rate ratio', unit: 'ratio', window: '30 min', designs: ['assigned', 'record-review'] };
const extraction = (id, overrides = {}) => ({ id: `E-${id}`, studyId: id, reportId: `R-${id}`, outcome: 'completion',
  design: 'assigned', estimand: protocol.estimand, measure: protocol.measure, unit: protocol.unit, window: protocol.window,
  ref: `mock-${id}:table`, uncertaintyRef: `mock-${id}:interval`, lineage: id, reportedResult: '1.12 ratio', ...overrides });
const appraisal = (id, overrides = {}) => ({ id: `A-${id}`, studyId: id, outcome: 'completion', design: 'assigned',
  version: 'mock-assigned-v2', ref: `mock-${id}:methods`, reporting: 'complete', bias: 'low', ...overrides });

test('locked screening and extraction hand off incompatible estimands once per study with scoped certainty', () => {
  const eligible = (id, studyId) => ({ id, studyId, status: 'included', reason: 'matched eligibility' });
  const screened = [eligible('R-1', '1'), eligible('R-1-copy', '1'), eligible('R-2', '2'), eligible('R-3', '3'),
    { id: 'R-excluded', status: 'excluded', reason: 'other outcome' }];
  const extracted = [extraction('1'), extraction('2'), extraction('3', { design: 'record-review', estimand: 'rank of completion',
    measure: 'ordinal rank', unit: 'levels', reportedResult: '3 of 5' })];
  const reviewed = [appraisal('1'), appraisal('3', { design: 'record-review', version: 'mock-records-v1', bias: 'selection unclear' })];
  const certainty = { id: 'completion', judgment: 'limited', rationale: 'The ordinal measure addresses a different estimand; do not integrate it as a rate ratio.', studyIds: ['1', '3'] };
  const result = synthesisHandoff(protocol, screened, extracted, reviewed, certainty);
  assert.equal(result.disposition, 'narrative-only');
  assert.equal(result.pooledEstimate, null);
  assert.match(result.reason, /Incompatible/);
  assert.deepEqual(result.evidence.map(row => [row.id, row.aliases, row.compatible, row.ref]), [
    ['E-1', ['R-1', 'R-1-copy'], true, 'mock-1:table'], ['E-2', ['R-2'], true, 'mock-2:table'], ['E-3', ['R-3'], false, 'mock-3:table'],
  ]);
  assert.deepEqual(result.missingAppraisal, ['2']);
  assert.equal(result.certainty.outcome, 'completion');
  assert.equal(result.certainty.status, 'unassessed');
  assert.equal(result.certainty.rationale, certainty.rationale);
  assert.equal(synthesisHandoff(protocol, screened, extracted, [...reviewed, appraisal('2')], certainty).certainty.judgment, 'limited');
  assert.throws(() => synthesisHandoff(protocol, screened, [...extracted, extraction('1', { id: 'duplicate', reportId: 'R-1-copy' })], reviewed, certainty), /Duplicate/);
  assert.throws(() => synthesisHandoff(protocol, screened, extracted.slice(0, 2), reviewed, certainty), /locked included/);
});

test('certainty is by outcome, not by reporting status, appraisal totals, or repeated direction', () => {
  const rows = [extraction('1', { lineage: 'shared' }), extraction('2', { design: 'record-review', lineage: 'shared' }),
    extraction('1', { outcome: 'accuracy', denominatorStatus: 'suppressed', uncertaintyRef: null })];
  const reviews = [appraisal('1', { bias: 'high: assignment confounded' }), appraisal('2', { design: 'record-review',
    version: 'mock-records-v1', reporting: 'methods incomplete', bias: 'unresolved', score: 0 }),
  appraisal('1', { id: 'A-accuracy-1', outcome: 'accuracy', reporting: 'denominator omitted', score: 99 })];
  const proposals = [
    { id: 'completion', judgment: 'limited', rationale: 'Narrow intervals, but the two reports reuse one collection and assignment is confounded.', studyIds: ['1', '2'] },
    { id: 'accuracy', judgment: 'limited', studyIds: ['1'] },
  ];
  const [completion, accuracy] = certaintyProfiles(rows, reviews, proposals);
  assert.equal(completion.judgment, 'limited');
  assert.equal(completion.independentLineagesDeclared, 1);
  assert.deepEqual(completion.records.map(row => [row.reporting, row.bias, row.appraisalVersion, row.appraisalRef]), [
    ['complete', 'high: assignment confounded', 'mock-assigned-v2', 'mock-1:methods'],
    ['methods incomplete', 'unresolved', 'mock-records-v1', 'mock-2:methods'],
  ]);
  assert.equal(accuracy.missingRationale, true);
  assert.deepEqual(accuracy.suppressedDenominators, ['1']);
  assert.deepEqual(accuracy.missingUncertainty, ['1']);
  assert.equal(accuracy.status, 'unassessed');
  const [upgraded] = certaintyProfiles(rows, reviews, [{ ...proposals[0], judgment: 'high', upgradeForReplication: true }]);
  assert.equal(upgraded.unsupportedReplication, true);
  assert.equal(upgraded.judgment, null);
  const [scoreOnly] = certaintyProfiles(rows, reviews, [{ ...proposals[0], rationale: null }]);
  assert.equal(scoreOnly.missingRationale, true);
  assert.equal(scoreOnly.judgment, null);
});

test('market ledger uses a scoped denominator, never turns unknown into zero, and labels growth', () => {
  const scope = { definition: 'puzzle kits', geography: 'East', period: 'Y1', unit: 'kits' };
  const participant = (id, amount, changes = {}) => ({ id, ...scope, kind: 'participant', amount, ref: `${id}:table`, ...changes });
  const entries = [participant('A', 50), participant('B', 30), participant('C', null),
    participant('west', 75, { geography: 'West' }), participant('later', 50, { period: 'Y2' }),
    participant('revenue', 20, { unit: 'tokens' }), participant('trade', 100, { kind: 'trade' }), participant('sub', 30, { kind: 'substitute' })];
  const r = marketCoverage(scope, entries, 100, { rate: 0.05, horizon: 'Y2' });
  assert.equal(r.knownShare, 0.8);
  assert.ok(Math.abs(r.uncoveredShare - 0.2) < 1e-12);
  assert.deepEqual(r.compatible.map(row => [row.id, row.share]), [['A', 0.5], ['B', 0.3]]);
  assert.deepEqual(r.outsideScope, ['west', 'later', 'revenue', 'trade']);
  assert.deepEqual(r.missing, ['C']);
  assert.deepEqual(r.substitutes, ['sub']);
  assert.equal(r.fullMarketConcentration, null);
  assert.deepEqual(r.growth, { horizon: 'Y2', rate: 0.05, kind: 'assumption' });
});

test('short-term recorded hours and headcount stay separate from hypothetical exposure paths', () => {
  const r = scenarioComparison([{ id: 'hours', window: 'month 1', hoursChange: -8, headcountChange: 0, ref: 'fixture:summary' }], [
    { id: 'gradual', horizon: 'year 1', assumption: 'optional scheduling templates', exposureByGroup: [{ group: 'desk', share: 0.2 }] },
    { id: 'broad', horizon: 'year 3', assumption: 'templates at all desks', exposureByGroup: [{ group: 'desk', share: 0.6 }] },
  ]);
  assert.deepEqual(r.observed.map(row => [row.window, row.hoursChange, row.headcountChange, row.kind]), [['month 1', -8, 0, 'observed-in-held-record']]);
  assert.deepEqual(r.modeled.map(row => [row.horizon, row.exposureByGroup[0].share, row.kind]), [['year 1', 0.2, 'projected-exposure'], ['year 3', 0.6, 'projected-exposure']]);
  assert.equal(r.displacementConclusion, null);
});

test('corroboration and exception links survive; a separate single setting does not generalize', () => {
  const item = (id, setting, role) => ({ id, setting, role, studyId: `study-${id}`, ref: `fixture-${id}:result` });
  const example = regularityRecord([item('orig', 'East', 'supports'), item('corrob', 'West', 'supports'), item('except', 'West', 'exception')]);
  assert.equal(example.status, 'corroborated-in-held-settings');
  assert.deepEqual(example.support.map(row => row.ref), ['fixture-orig:result', 'fixture-corrob:result']);
  assert.deepEqual(example.exceptions.map(row => row.ref), ['fixture-except:result']);
  const one = regularityRecord([item('single', 'East', 'supports')]);
  assert.equal(one.status, 'unreplicated');
  assert.equal(one.generalization, null);
});
