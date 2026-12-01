import assert from 'node:assert/strict';
import test from 'node:test';
import {
  auditReporting, describeToyDistribution, multiverseLedger, omissionReport,
  refitCartLedger, reviewReference, specificationLedger,
} from '../../../skills/research-sensitivity-analysis/scripts/check-specification-multiverse-and-reporting-audit.mjs';

const rowIds = Array.from({ length: 28 }, (_, i) => `cart-${i + 1}`);
const commonIds = rowIds.slice(0, 8);
const fit = (source, rows, coefficient, interval, blocks, se) => ({
  source, rows, n: rows.length, coefficient, interval, estimand: 'sorting-speed contrast, items/window',
  fixedEffects: 'depot', clustering: 'shift', blocks, ...(se === undefined ? {} : { se }),
});
const frozenFits = () => [
  fit('fixture:fits@1#original', rowIds, 9, [6, 12], [], 1.5),
  fit('fixture:fits@1#restricted', commonIds, 4, [4, 4], [], 0),
  fit('fixture:fits@1#adjusted', [...commonIds].reverse(), 2, [0, 4], ['cart-load']),
];

test('F1 separates sample, same-sample adjustment and total shift', () => {
  const result = specificationLedger(frozenFits());
  assert.deepEqual(result.fits.map(f => [f.role, f.n, f.coefficient]), [
    ['original-baseline', 28, 9], ['restricted-baseline', 8, 4], ['same-sample-adjusted', 8, 2],
  ]);
  assert.deepEqual(result.droppedRows, rowIds.slice(8));
  assert.equal(result.addedBlock, 'cart-load');
  assert.deepEqual(result.shifts, { sample: -5, sameSampleAdjustment: -2, total: -7 });
  assert.match(result.interpretation, /includes sample and adjustment/);
});

test('F1 independently reconciles frozen source metadata and distinguishes missing SE from zero', () => {
  const source = frozenFits();
  const { fits } = specificationLedger(source);
  for (const [i, row] of source.entries()) {
    assert.deepEqual(fits[i], { ...row, se: row.se ?? null, seStatus: i === 2 ? 'unknown' : 'recorded',
      role: ['original-baseline', 'restricted-baseline', 'same-sample-adjusted'][i] });
  }
  assert.equal(fits[1].se, 0);
  assert.equal(fits[2].se, null);
  for (const [field, value, error] of [
    ['n', 9, /inconsistent sample/], ['rows', rowIds.slice(1, 9), /differ from common/],
    ['fixedEffects', 'none', /changed fixedEffects/], ['clustering', 'depot', /changed clustering/],
    ['estimand', 'items per cart', /changed estimand/], ['blocks', [], /confounder block/],
  ]) {
    const changed = frozenFits();
    changed[2][field] = value;
    assert.throws(() => specificationLedger(changed), error);
  }
});

test('F1 shifted welfare-table reference blocks comparison without an endpoint decision', () => {
  const frozen = { id: 'fictional-reference', revision: 'a'.repeat(64) };
  const table = {
    reference: { ...frozen, revision: 'b'.repeat(64) },
    rows: [{ id: 'anon-0', alert: null }, { id: 'anon-1', alert: { locator: 'fixture:welfare@2#anon-1' } }],
  };
  const row = { observed: table.reference, alert: table.rows[1].alert };
  assert.deepEqual(reviewReference({ frozen, ...row }), {
    comparability: 'blocked-reference-shift', frozen, observed: row.observed, alertLocator: row.alert.locator,
  });
  assert.equal(reviewReference({ ...row, frozen, observed: frozen }).comparability, 'reference-match-only');
});

test('F1 registered null omission and favorable alternative mislabel are distinct from exploration', () => {
  const plan = [
    { id: 'main', role: 'confirmatory', source: 'plan@1#main' },
    { id: 'late-window', role: 'exploratory', source: 'plan@1#late' },
    { id: 'other-depot', role: 'exploratory', source: 'plan@1#depot' },
  ];
  const ledger = [
    { id: 'main', outcome: 'null', source: 'runs@1#main' },
    { id: 'late-window', outcome: 'positive', source: 'runs@1#late' },
    { id: 'other-depot', outcome: 'negative', source: 'runs@1#depot' },
  ];
  const draft = [
    { id: 'late-window', role: 'confirmatory', source: 'draft@1#results' },
    { id: 'other-depot', role: 'exploratory', source: 'draft@1#exploration' },
  ];
  assert.deepEqual(auditReporting(plan, ledger, draft), {
    flags: [
      { id: 'main', issue: 'omitted-registered-result', outcome: 'null', planSource: 'plan@1#main', resultSource: 'runs@1#main' },
      { id: 'late-window', issue: 'role-mismatch', expectedRole: 'exploratory', outcome: 'positive', planSource: 'plan@1#late', resultSource: 'runs@1#late', draftSource: 'draft@1#results' },
    ],
    exploration: [{ id: 'other-depot', outcome: 'negative', draftSource: 'draft@1#exploration', resultSource: 'runs@1#depot' }],
  });
  assert.throws(() => auditReporting(plan, ledger.slice(1), draft), /ledger does not match plan/);
});

function seeded(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
}

function toyValues(seed, weights) {
  const edges = [0, 0.04, 0.05, 0.06, 1];
  const random = seeded(seed);
  return Array.from({ length: 12000 }, () => {
    const draw = random();
    let k = 0, cdf = weights[k];
    while (k < weights.length - 1 && draw >= cdf) cdf += weights[++k];
    return edges[k] + random() * (edges[k + 1] - edges[k]);
  });
}

// A fictitious follow-up subset is selected by a queue flag, not by any interim value.
// Its follow-up scores are simulated from a different distribution by construction.
function toyContinuation(seed) {
  const random = seeded(seed);
  const observations = Array.from({ length: 12000 }, () => {
    const followUp = random() < 0.12;
    const initial = random();
    return { followUp, final: followUp ? 0.04 * random() : initial };
  });
  const followed = observations.filter(row => row.followUp).length;
  assert.ok(followed > 0 && followed < observations.length);
  return observations.map(row => row.final);
}

test('F2 distinguishes seeded uniform, boundary-distorted, and selectively continued toy shapes', () => {
  const fixtures = [
    [() => toyValues(177, [0.04, 0.01, 0.01, 0.94]), 'local-windows-near-uniform'],
    [() => toyValues(412, [0.04, 0.038, 0.002, 0.92]), 'localized-threshold-distortion'],
    [() => toyContinuation(398), 'broad-small-value-excess'],
  ];
  for (const [generate, shape] of fixtures) {
    const result = describeToyDistribution(generate());
    assert.deepEqual(result, describeToyDistribution(generate()));
    assert.equal(result.shape, shape);
    assert.equal(result.n, 12000);
    assert.match(result.limitation, /no inferred selection mechanism or individual misconduct/);
    assert.equal(Object.hasOwn(result, 'individual'), false);
  }
  assert.throws(() => describeToyDistribution([0.05]), /2000 valid values/);
  const mixed = toyValues(770, [0.15, 0.038, 0.002, 0.812]);
  assert.equal(describeToyDistribution(mixed).shape, 'other-or-mixed');
});

test('F2 identifies the largest shift and independently rejects the wrong interval and wrong run count', () => {
  const context = 'toy mean-difference; fixed synthesis; 95% interval';
  const resultRow = (study, estimate, interval) => ({ study, source: `fixture:omissions@1#${study}`, context, estimate, interval });
  const runs = [resultRow('C', 1.125, [0.75, 1.5]), resultRow('A', 0.875, [0.5, 1.25]), resultRow('B', 0.375, [0.125, 0.625])];
  const roster = ['A', 'B', 'C'].map(study => ({ study, source: `fixture:omissions@1#${study}` }));
  const supplied = { baseline: resultRow('full', 1, [0.5, 1.5]), roster, runs };
  const expected = 'Across 3 omission runs, the largest absolute estimate shift from the baseline was observed when omitting B (0.375; interval [0.125, 0.625]).';
  const report = omissionReport(supplied, expected);
  assert.deepEqual(report.largestShifts, [{ ...roster[1], estimate: 0.375, interval: [0.125, 0.625], shift: 0.625 }]);
  assert.deepEqual(report.table.map(row => row.study), ['A', 'B', 'C']);
  assert.equal(report.sentence, expected);
  assert.equal(report.draftStatus, 'matches-canonical');
  assert.equal(omissionReport(supplied, expected.replace('[0.125, 0.625]', '[0.25, 0.625]')).draftStatus, 'rejected-canonical-mismatch');
  assert.equal(omissionReport(supplied, expected.replace('3 omission', '2 omission')).draftStatus, 'rejected-canonical-mismatch');
  const stale = [{ ...runs[0], source: 'fixture:omissions@2#C' }, ...runs.slice(1)];
  assert.throws(() => omissionReport({ ...supplied, runs: stale }), /stale run/);
  const tied = [{ ...runs[0], estimate: 1.625, interval: [1.5, 2] }, ...runs.slice(1)];
  assert.deepEqual(omissionReport({ ...supplied, runs: tied }).largestShifts.map(row => row.study), ['B', 'C']);
});

test('F2 actually refits the baseline on complete rows and separates shifts without inventing uncertainty', () => {
  const design = [[-1, 0], [-1, 0], [-1, 0], [-1, 1], [1, 0], [1, 1], [1, 1], [1, 1]];
  const rows = design.map(([x, z], i) => ({ id: rowIds[i], x, z, y: 2 * x + 8 * z - 4 }));
  for (let i = 8; i < 28; i++) {
    const x = i < 18 ? -1 : 1;
    rows.push({ id: rowIds[i], x, y: 11 * x, ...(i % 2 ? { z: null } : {}) });
  }
  const ledger = refitCartLedger(rows, 'fixture:cart-data@1');
  assert.deepEqual(ledger.droppedRows, rowIds.slice(8));
  assert.deepEqual(ledger.fits.map(f => [f.source, f.n, f.coefficient, f.seStatus, f.interval]), [
    ['fixture:cart-data@1#original', 28, 9, 'unknown', null],
    ['fixture:cart-data@1#restricted', 8, 4, 'unknown', null],
    ['fixture:cart-data@1#adjusted', 8, 2, 'unknown', null],
  ]);
  assert.deepEqual(ledger.fits[1].rows, commonIds);
  assert.deepEqual(ledger.fits[1].rows, ledger.fits[2].rows);
  assert.deepEqual(ledger.fits.map(f => [f.estimand, f.fixedEffects, f.clustering]), Array(3).fill(['x slope in items/window (x coded -1/+1)', 'none', 'none']));
  assert.deepEqual(ledger.shifts, { sample: -5, sameSampleAdjustment: -2, total: -7 });
  const changed = rows.map((row, i) => i < 8 ? row : { ...row, y: row.y + 7 * row.x });
  assert.deepEqual(refitCartLedger(changed, 'fixture:cart-data@2').fits.map(f => f.coefficient), [14, 4, 2]);
  assert.throws(() => refitCartLedger(rows.map(row => ({ ...row, z: (row.x + 1) / 2 })), 'fixture:cart-data@3'), /rank-deficient/);
});

test('F2 displays the whole admissible multiverse and documents the exclusion in plan order', () => {
  const estimand = 'signed items/window contrast at target depot';
  const plan = [
    { id: 'primary', primary: true, admissible: true, source: 'plan@1#1' },
    { id: 'window-a', admissible: true, source: 'plan@1#2' },
    { id: 'window-b', admissible: true, source: 'plan@1#3' },
    { id: 'window-c', admissible: true, source: 'plan@1#4' },
    { id: 'ineligible', admissible: false, source: 'plan@1#5', reason: 'uses a different response metric' },
  ].map(spec => ({ ...spec, estimand: spec.admissible ? estimand : 'items/cart' }));
  const runs = [
    { id: 'window-b', status: 'completed', estimate: -3, significance: 0.001, typicality: 0.9, source: 'run@1#3' },
    { id: 'window-a', status: 'completed', estimate: 0, significance: 1, typicality: 0.1, source: 'run@1#2' },
    { id: 'primary', status: 'completed', estimate: 2, source: 'run@1#1' },
    { id: 'window-c', status: 'failed', reason: 'no variation', source: 'run@1#4' },
  ].map(run => ({ ...run, estimand }));
  assert.deepEqual(multiverseLedger(plan, runs), [
    { id: 'primary', role: 'primary', planSource: 'plan@1#1', runSource: 'run@1#1', status: 'completed', estimate: 2, estimand },
    { id: 'window-a', role: 'alternative', planSource: 'plan@1#2', runSource: 'run@1#2', status: 'completed', estimate: 0, estimand },
    { id: 'window-b', role: 'alternative', planSource: 'plan@1#3', runSource: 'run@1#3', status: 'completed', estimate: -3, estimand },
    { id: 'window-c', role: 'alternative', planSource: 'plan@1#4', runSource: 'run@1#4', status: 'failed', estimate: null, reason: 'no variation', estimand },
    { id: 'ineligible', role: 'alternative', planSource: 'plan@1#5', status: 'excluded', reason: 'uses a different response metric' },
  ]);
  assert.throws(() => multiverseLedger(plan, runs.slice(0, -1)), /wrong run roster/);
  assert.throws(() => multiverseLedger(plan, [{ ...runs[0], estimand: 'items/cart' }, ...runs.slice(1)]), /changed estimand/);
});
