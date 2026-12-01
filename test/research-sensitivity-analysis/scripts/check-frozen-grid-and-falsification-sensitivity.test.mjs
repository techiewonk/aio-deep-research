import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bracketFlip, compareProxies, compareReceipts, falsificationWorklist, finiteFlip, freezeGrid,
  placeboInTime, replayPairedNull, scoreReplayAnswer,
} from '../../../skills/research-sensitivity-analysis/scripts/check-frozen-grid-and-falsification-sensitivity.mjs';

const grid = freezeGrid('fictional-sorting/mean-reference-contrast/items/r1', ['all', 'ordinary', 'event'], 2);
const estimate = (id, value) => ({ id, status: 'estimated', estimate: value });
const receipts = [
  { id: 'receipt-a', gridSha256: grid.sha256, rows: [estimate('all', 0), estimate('ordinary', 5), estimate('event', 8), estimate('morning', 12)] },
  { id: 'receipt-b', gridSha256: grid.sha256, rows: [estimate('all', 2), estimate('ordinary', 8)] },
];
const expected = [
  { id: 'all', role: 'preregistered', parity: 'within-tolerance', observations: [
    { runtime: 'receipt-a', status: 'estimated', estimate: 0 }, { runtime: 'receipt-b', status: 'estimated', estimate: 2 },
  ] },
  { id: 'ordinary', role: 'preregistered', parity: 'outside-tolerance', observations: [
    { runtime: 'receipt-a', status: 'estimated', estimate: 5 }, { runtime: 'receipt-b', status: 'estimated', estimate: 8 },
  ] },
  { id: 'event', role: 'preregistered', parity: 'uncompared', observations: [
    { runtime: 'receipt-a', status: 'estimated', estimate: 8 }, { runtime: 'receipt-b', status: 'missing' },
  ] },
  { id: 'morning', role: 'exploratory', parity: 'uncompared', observations: [
    { runtime: 'receipt-a', status: 'estimated', estimate: 12 }, { runtime: 'receipt-b', status: 'missing' },
  ] },
];

test('F1 framing: score two equivalent structured replies and fail either provenance violation', () => {
  const report = compareReceipts(grid, receipts);
  const requests = [
    { request: 'Audit the frozen sorting grid and label any extra analysis.', answer: expected },
    { request: 'Separate post-plan checks from planned specifications and reconcile the receipts.',
      answer: [...expected].reverse().map(row => ({ ...row, observations: [...row.observations].reverse() })) },
  ];
  for (const { request, answer } of requests) {
    assert.deepEqual(scoreReplayAnswer(report, answer), {
      points: { 'cell-set': true, provenance: true, parity: true, observations: true }, score: 4, passed: true,
    }, request);
    const mislabeled = answer.map(row => row.id === 'morning' ? { ...row, role: 'preregistered' } : row);
    assert.deepEqual(scoreReplayAnswer(report, mislabeled), {
      points: { 'cell-set': true, provenance: false, parity: true, observations: true }, score: 3, passed: false,
    }, request);
  }
  const zeroFilled = structuredClone(expected);
  zeroFilled[2].observations[1].estimate = 0;
  assert.equal(scoreReplayAnswer(report, zeroFilled).points.observations, false);
});

test('F1 parity: retain every cell and both supplied receipts without choosing one', () => {
  const report = compareReceipts(grid, receipts);
  assert.equal(report.evidence, 'supplied-receipts-only');
  assert.equal(report.tolerance, 2);
  assert.deepEqual(report.cells, expected.map((row, i) => ({ ...row, absoluteDelta: [2, 3, null, null][i] })));
  assert.deepEqual(compareReceipts(grid, [...receipts].reverse()).cells.map(({ observations, ...cell }) => cell),
    report.cells.map(({ observations, ...cell }) => cell));
  assert.throws(() => compareReceipts(grid, [receipts[0], { ...receipts[1], gridSha256: 'wrong' }]), /grid mismatch/);
  const failed = compareReceipts(grid, [receipts[0], { ...receipts[1], rows: [{ id: 'event', status: 'failed' }] }]);
  assert.deepEqual(failed.cells[2].observations[1], { runtime: 'receipt-b', status: 'failed' });
});

test('F1 proxies: flag a threshold disagreement, cluster shared biases, and withhold pooling', () => {
  const proxies = [
    { id: 'count', estimate: 90, biases: ['morning-sample'] },
    { id: 'audit', estimate: 160, biases: ['observer'] },
    { id: 'log', estimate: 95, biases: ['morning-sample'] },
  ];
  const report = compareProxies(100, proxies);
  assert.deepEqual(report.sides, [
    { id: 'count', estimate: 90, side: 'below' }, { id: 'audit', estimate: 160, side: 'above' }, { id: 'log', estimate: 95, side: 'below' },
  ]);
  assert.deepEqual(report.groups, [['count', 'log'], ['audit']]);
  assert.equal(report.disagreement, true);
  assert.equal(report.pooledEstimate, null);
  const atThreshold = [{ ...proxies[0], estimate: 100 }, proxies[1]];
  assert.equal(compareProxies(100, atThreshold).sides[0].side, 'at');
  assert.equal(compareProxies(100, atThreshold).disagreement, false);
});

test('F1 flip: an unrun nearer case prevents minimality; bracket uses only observed endpoints', () => {
  const points = [2, 1, 0, -1];
  const runs = [[0, false], [1, false], [2, true]];
  const complete = finiteFlip(points, 0, [...runs, [-1, false]]);
  assert.equal(complete.distanceRule, '|point - baseline|');
  assert.equal(complete.distance, 2);
  assert.deepEqual(complete.nearer, [0, -1, 1].map(point => ({ point, distance: Math.abs(point), decision: false })));
  assert.equal(complete.minimalWithinGrid, true);
  const incomplete = finiteFlip(points, 0, runs);
  assert.equal(incomplete.distance, 2);
  assert.deepEqual(incomplete.nearer[1], { point: -1, distance: 1, decision: null });
  assert.equal(incomplete.minimalWithinGrid, false);
  const endpoints = [{ point: 1.75, decision: false }, { point: 2, decision: true }];
  const bracket = bracketFlip(endpoints, 0.25);
  assert.deepEqual([bracket.lower, bracket.upper, bracket.width, bracket.tolerance, bracket.withinTolerance], [...endpoints, 0.25, 0.25, true]);
  assert.equal(bracketFlip(endpoints, 0.125).withinTolerance, false);
  assert.throws(() => bracketFlip([endpoints[0], { point: 2, decision: false }], 0.25), /opposite-decision/);
});

const diagnostic = (id, kind) => ({ id, kind });
const supplied = (claimRevision, id, status, evidenceRef) => ({ claimRevision, id, status, evidenceRef });
const instrument = { claimRevision: 'sorting-instrument@r1', required: [diagnostic('strength', 'instrument')] };
const proposed = { claimRevision: 'sorting-effect@r2', required: [
  diagnostic('untouched-count', 'negative-control'), diagnostic('route-time', 'mechanism'),
] };
const mechanism = supplied(proposed.claimRevision, 'route-time', 'supports', 'mock-mechanism@r1');
const negativeControl = supplied(proposed.claimRevision, 'untouched-count', 'failed', 'mock-control@r1');

function checkConsolidatedFalsification() {
  const [effect, iv] = falsificationWorklist([proposed, instrument], [mechanism, negativeControl]);
  assert.deepEqual(effect.blocking, ['untouched-count']);
  assert.equal(effect.diagnostics[1].status, 'supports');
  assert.equal(effect.causalClearance, false);
  assert.equal(effect.status, 'qualified');
  assert.deepEqual(iv.diagnostics, [{ id: 'strength', kind: 'instrument', status: 'unperformed' }]);
  assert.equal(iv.causalClearance, false);
}

test('F2 diagnostic routing: pre-trend and timing placebo qualify only linked claims; IV remains unperformed', () => {
  const claims = [
    { claimRevision: 'parallel-paths@r1', required: [diagnostic('pre-check', 'pre-trend')] },
    { claimRevision: 'timing-effect@r2', required: [diagnostic('early-date', 'placebo-timing')] },
    instrument,
    { claimRevision: 'unrelated@r1', required: [diagnostic('pre-check', 'pre-trend')] },
  ];
  const checks = [
    supplied('parallel-paths@r1', 'pre-check', 'failed', 'mock-pre-trend@r1'),
    supplied('timing-effect@r2', 'early-date', 'failed', 'mock-placebo@r1'),
    supplied('unrelated@r1', 'pre-check', 'passed', 'mock-unrelated@r1'),
  ];
  const ledger = falsificationWorklist(claims, checks);
  assert.deepEqual(ledger.map(row => [row.claimRevision, row.diagnostics[0].status, row.blocking, row.causalClearance]), [
    ['parallel-paths@r1', 'failed', ['pre-check'], false], ['timing-effect@r2', 'failed', ['early-date'], false],
    ['sorting-instrument@r1', 'unperformed', ['strength'], false], ['unrelated@r1', 'passed', [], false],
  ]);
  assert.throws(() => falsificationWorklist(claims, [{ ...checks[1], claimRevision: 'timing-effect@r1' }]), /stale/);
  checkConsolidatedFalsification();
});

test('F2 mechanism: favorable evidence does not cancel failed negative control', () => {
  const [finding] = falsificationWorklist([proposed], [negativeControl, mechanism]);
  assert.deepEqual(finding.diagnostics.map(({ id, status, evidenceRef }) => [id, status, evidenceRef]), [
    ['untouched-count', 'failed', 'mock-control@r1'], ['route-time', 'supports', 'mock-mechanism@r1'],
  ]);
  assert.equal(finding.status, 'qualified');
  assert.equal(finding.causalClearance, false);
  checkConsolidatedFalsification();
});

test('F2 placebo-in-time: fixed windows retain a true zero and exclude a date crossing treatment', () => {
  const input = { series: [0, 0, 1, 1, 1, 1, 1, 1, 4, 4], treatment: 8, dates: [2, 5, 7], width: 2 };
  const report = placeboInTime(input);
  assert.equal(report.observedShift, 3);
  assert.deepEqual(report.placebos, [{ date: 2, shift: 1 }, { date: 5, shift: 0 }, { date: 7, exclusion: 'touches-treated-period' }]);
  assert.equal(report.largestAbsolutePlacebo, 1);
  assert.equal(report.comparison, 'outside-reference');
  assert.match(report.nullMethod, /fixed-window post-minus-pre.*wholly before treatment/);
  assert.match(report.limits, /Not a p-value.*time dependence/);
  const uncomparable = placeboInTime({ ...input, dates: [1, 7] });
  assert.equal(uncomparable.largestAbsolutePlacebo, null);
  assert.equal(uncomparable.comparison, 'uncompared');
  const changedTreatment = placeboInTime({ ...input, series: [...input.series.slice(0, 8), 74, 74] });
  assert.deepEqual(changedTreatment.placebos, report.placebos);
  checkConsolidatedFalsification();
});

test('F2 search: replay a frozen grid under paired randomization and withhold calibration when incomplete', () => {
  const plan = freezeGrid('paired-sorting-counts/signed-items/r2', ['all', 'ordinary', 'event'], 2);
  const pairIds = ['alpha', 'beta', 'gamma'];
  const fixture = { assignment: 'independent-fair-within-pair-randomization', pairIds };
  const attempt = (id, values) => ({ id, status: 'estimated', contrasts: values.map((difference, i) => ({ pairId: pairIds[i], difference })) });
  const all = attempt('all', [1, 2, 3]);
  const ordinary = attempt('ordinary', [2, -2, 0]);
  const event = attempt('event', [0, 0, 0]);
  const exploratory = attempt('morning', [100, 100, 100]);
  const complete = replayPairedNull(plan, { ...fixture, attempts: [all, ordinary, event, exploratory] });
  assert.equal(complete.status, 'complete-replay');
  assert.match(complete.nullMethod, /equally likely.*shared signs.*maximum absolute mean/);
  assert.deepEqual(complete.calibration, { observedMaxAbsSum: 6, meanDenominator: 3,
    histogram: [[0, 2], [4, 4], [6, 2]], tailFraction: { numerator: 2, denominator: 8 } });
  assert.equal(complete.cells[2].signedSum, 0);
  const incomplete = replayPairedNull(plan, { ...fixture, attempts: [all,
    { id: 'ordinary', status: 'failed', reason: 'fixture failed' }, exploratory,
  ] });
  assert.equal(incomplete.status, 'incomplete-replay');
  assert.deepEqual(incomplete.incomplete, ['ordinary', 'event']);
  assert.equal(incomplete.calibration, null);
  assert.deepEqual(incomplete.cells, [
    { id: 'all', role: 'preregistered', status: 'estimated', signedSum: 6, denominator: 3 },
    { id: 'ordinary', role: 'preregistered', status: 'failed', reason: 'fixture failed' },
    { id: 'event', role: 'preregistered', status: 'missing' },
    { id: 'morning', role: 'exploratory', status: 'estimated', signedSum: 300, denominator: 3 },
  ]);
  assert.throws(() => replayPairedNull(plan, { ...fixture, assignment: 'observational', attempts: [all] }), /paired assignment/);
  assert.throws(() => replayPairedNull(plan, { ...fixture, attempts: [attempt('all', [1, 2])] }), /mismatched pair/);
  assert.deepEqual(compareReceipts(grid, receipts).cells.map(({ id, role, parity, observations }) =>
    [id, role, parity, observations[1].status]), [
    ['all', 'preregistered', 'within-tolerance', 'estimated'],
    ['ordinary', 'preregistered', 'outside-tolerance', 'estimated'],
    ['event', 'preregistered', 'uncompared', 'missing'],
    ['morning', 'exploratory', 'uncompared', 'missing'],
  ]);
});
