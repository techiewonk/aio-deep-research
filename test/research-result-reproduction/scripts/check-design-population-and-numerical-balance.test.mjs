import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  checkDesignTrace, checkField, checkFractionGrid, draftCrosswalk, evaluateToy, reconcilePopulation, replayGates,
} from '../../../skills/research-result-reproduction/scripts/check-design-population-and-numerical-balance.mjs';

const sha = data => createHash('sha256').update(data).digest('hex');
const recordSha = record => sha(JSON.stringify(record));

 test('fictional handbook choices and one-factor runs bind exact configs and result bytes', () => {
  const plan = {
    choices: [
      { locator: 'fictional-handbook@r2 §2 ¶1', field: 'fill', value: 'zero' },
      { locator: 'fictional-handbook@r2 §2 ¶2', field: 'window', value: 2 },
    ], split: 'holdout-A', metric: 'absolute-error', factor: 'window',
  };
  const handbook = new Map([
    ['fictional-handbook@r2 §2 ¶1', { fill: 'zero' }],
    ['fictional-handbook@r2 §2 ¶2', { window: 2 }],
  ]);
  for (const { locator, field, value } of plan.choices) assert.equal(handbook.get(locator)[field], value);
  const run = (window, pinned) => {
    const config = { fill: 'zero', window, split: plan.split, metric: plan.metric };
    const history = [null, 2, 4].map(n => n ?? (config.fill === 'zero' ? 0 : NaN));
    const score = config.split === 'holdout-A' && config.metric === 'absolute-error'
      ? Math.abs(5 - history.slice(-window).reduce((sum, n) => sum + n, 0) / window) : NaN;
    return { config, resultBytes: Buffer.from(`error\n${score}\n`), pinnedResultSha256: sha(pinned) };
  };
  const baseline = run(2, 'error\n2\n');
  const ablation = run(3, 'error\n3\n');
  const good = checkDesignTrace(plan, baseline, ablation);
  assert.equal(good.comparable, true);
  assert.deepEqual(good.changed, ['window']);
  assert.deepEqual(good.choices, plan.choices);
  assert.deepEqual(good.runs, [baseline, ablation].map(row => ({
    configSha256: recordSha(row.config), resultSha256: row.pinnedResultSha256,
  })));
  for (const field of ['split', 'metric']) {
    const bad = checkDesignTrace(plan, baseline, { ...ablation, config: { ...ablation.config, [field]: 'other' } });
    assert.equal(bad.comparable, false);
    assert.ok(bad.issues.includes(`${field}-mismatch`));
  }
  assert.deepEqual(checkDesignTrace(plan, baseline, { ...ablation, resultBytes: Buffer.from('error\r\n3\r\n') }).issues,
    ['result-byte-mismatch:1']);
});

test('equal estimates do not excuse a different sample or a substituted variable and attrition step', () => {
  const rows = [
    { id: 'a', minutes: 1, alternate: null, items: 2 },
    { id: 'b', minutes: 2, alternate: 2, items: 4 },
    { id: 'c', minutes: null, alternate: 3, items: 6 },
    { id: 'd', minutes: 3, alternate: null, items: null },
  ];
  const criteria = [{ id: 'summary/slope', tolerance: 0.01 }];
  const measuredOutcome = rows.filter(row => row.items !== null);
  const eligible = measuredOutcome.filter(row => row.minutes !== null);
  const [first, last] = eligible;
  const reference = { variable: 'minutes', eligibleIds: eligible.map(row => row.id),
    attrition: [['observed-outcome', ['d']], ['measured-predictor', ['c']]],
    cells: { 'summary/slope': (last.items - first.items) / (last.minutes - first.minutes), 'memo/other': 10 } };
  function alternateRun(variable, drop, firstStep) {
    let count = 0, x = 0, y = 0, xx = 0, xy = 0;
    const eligibleIds = [], missing = [];
    for (const row of rows) {
      if (row.items === null) continue;
      const v = row[variable];
      if (v === null || row.id === drop) { missing.push(row.id); continue; }
      eligibleIds.push(row.id);
      count++; x += v; y += row.items; xx += v * v; xy += v * row.items;
    }
    return { variable, eligibleIds, attrition: [[firstStep, ['d']], ['measured-predictor', missing]],
      cells: { 'summary/slope': (count * xy - x * y) / (count * xx - x * x), 'memo/other': 99 } };
  }
  const matched = reconcilePopulation(criteria, reference, alternateRun('minutes', null, 'observed-outcome'));
  assert.equal(matched.equivalent, true);
  // The second implementation uses an available substitute only for missing predictor values and drops a different row.
  rows[2].minutes = rows[2].alternate;
  const differentSample = reconcilePopulation(criteria, reference, alternateRun('minutes', 'a', 'observed-outcome'));
  assert.deepEqual(differentSample.eligibleIds, [['a', 'b'], ['b', 'c']]);
  assert.deepEqual(differentSample.cells, [{ id: 'summary/slope', expected: 2, actual: 2, withinTolerance: true }]);
  assert.deepEqual(differentSample.issues, ['sample-mismatch', 'attrition-mismatch']);
  assert.equal(differentSample.equivalent, false);
  rows[2].alternate = 3.001;
  const substituted = reconcilePopulation(criteria, reference, alternateRun('alternate', null, 'substitute-screen'));
  assert.equal(Math.round(substituted.cells[0].actual * 100) / 100, 2);
  assert.equal(substituted.cells[0].withinTolerance, true);
  assert.deepEqual(substituted.issues, ['sample-mismatch', 'attrition-mismatch', 'variable-substitution']);
  assert.equal(substituted.equivalent, false);
  assert.deepEqual(reconcilePopulation(criteria, reference, { ...reference, cells: {} }).issues, ['named-cell-mismatch']);
});

test('nested school-event filters keep parent and global denominators separate', () => {
  const events = [1, 2, 3, 4, 5].map(score => ({ score }));
  const transform = { revision: 'doubled@1', scale: 2 };
  const gate = { parent: { id: 'level-1', minimum: 6, transformRevision: transform.revision },
    child: { parentId: 'level-1', maximum: 8, transformRevision: transform.revision },
    counts: { numerator: 2, parentDenominator: 3, globalDenominator: 5 } };
  assert.deepEqual(replayGates(events, transform, gate), { issues: [], counts: gate.counts });
  assert.deepEqual(replayGates(events, transform, { ...gate, counts: { ...gate.counts, parentDenominator: 5 } }).issues,
    ['count-mismatch']);
  for (const [field, value, issue] of [
    ['parentId', 'other', 'wrong-parent'], ['transformRevision', 'doubled@0', 'wrong-transform-revision'],
  ]) assert.deepEqual(replayGates(events, transform, { ...gate, child: { ...gate.child, [field]: value } }),
    { issues: [issue], counts: null });
});

test('seeded line extraction at two times checks coordinates, units and worst error', () => {
  let seed = 7;
  const xs = [0, 1].map(() => (seed = (5 * seed + 1) % 16));
  const line = { y: 2, xs, times: [0, 2], tolerance: 0.125 };
  const field = { axes: ['x', 'y', 'time'], units: 'points', at: (x, y, t) => 2 * x + 3 * y + 4 * t };
  const reference = [
    { x: 4, y: 2, time: 0, value: 14 }, { x: 5, y: 2, time: 0, value: 16 },
    { x: 4, y: 2, time: 2, value: 22 }, { x: 5, y: 2, time: 2, value: 24 },
  ];
  assert.deepEqual(checkField(field, line, reference), { status: 'line-matches', samples: reference, maxAbsoluteError: 0 });
  assert.equal(checkField({ ...field, axes: ['y', 'x', 'time'] }, line, reference).status, 'axis-mismatch');
  assert.equal(checkField({ ...field, units: undefined }, line, reference).status, 'unit-mismatch');
  assert.equal(checkField(field, { ...line, y: 3 }, reference).status, 'location-mismatch');
  assert.equal(checkField({ ...field, at: (x, y, t) => field.at(x, y, t) + 0.25 }, line, reference).status,
    'reference-error');
});

test('toy binary fractions flag nonconservation independently of nested-grid stability', () => {
  const row = (grid, x, first, second) => ({ grid, x, first, second });
  const coarse = [row('coarse', 0, 0, 1), row('coarse', 1, 1, 0)];
  const refined = [row('refined', 0, 0, 1), row('refined', 0.5, 0.5, 0.75), row('refined', 1, 1, 0)];
  const tolerances = { balanceTolerance: 1e-6, stabilityTolerance: 1e-6 };
  assert.deepEqual(checkFractionGrid(coarse, refined, tolerances), {
    balance: 'nonconserving', badPoints: [{ grid: 'refined', x: 0.5 }],
    gridStability: 'stable-at-shared-points', experimentalEvidence: 'not-obtained',
  });
  refined[1].second = 0.5;
  refined[2] = row('refined', 1, 0.75, 0.25);
  assert.deepEqual(checkFractionGrid(coarse, refined, tolerances), {
    balance: 'conserving', badPoints: [], gridStability: 'changed-at-shared-points', experimentalEvidence: 'not-obtained',
  });
});

test('draft receipt separates matching rerun, plan deviation, failed rerun and absent review', () => {
  const frozenPlan = { id: 'classroom-plan@1', threshold: 2, order: 1 };
  const scores = [1, 3, 4];
  const reference = evaluateToy(scores, frozenPlan);
  assert.equal(reference, 2);
  const evaluation = { threshold: 3, order: 4, outcomesSeenOrder: 3, type: 'planned' };
  const changed = draftCrosswalk(frozenPlan, evaluation, reference, [{ id: 'run-2', value: evaluateToy(scores, evaluation) }]);
  assert.equal(changed.numericalReplay, 'matches');
  assert.equal(changed.planSha256, recordSha(frozenPlan));
  assert.equal(changed.evaluationSha256, recordSha(evaluation));
  assert.notEqual(changed.planSha256, changed.evaluationSha256);
  assert.equal(changed.wording, 'no-confirmatory-wording');
  assert.ok(changed.issues.includes('threshold-substitution'));
  assert.ok(changed.issues.includes('timing-not-pre-outcome'));

  const exploration = { ...evaluation, type: 'exploratory' };
  const failures = [];
  try { evaluateToy([], exploration); } catch (error) { failures.push({ id: 'run-3', failure: error.message }); }
  const exploratory = draftCrosswalk(frozenPlan, exploration, reference, failures);
  assert.equal(exploratory.wording, 'no-confirmatory-wording');
  assert.equal(exploratory.numericalReplay, 'not-matched');
  assert.equal(exploratory.evaluationType, 'exploratory');
  assert.equal(exploratory.independentReview, 'not-obtained');
  assert.deepEqual(exploratory.failures, [{ id: 'run-3', failure: 'invalid fictional scores' }]);
  assert.ok(exploratory.issues.includes('exploratory-evaluation'));
  assert.ok(exploratory.issues.includes('rerun-failure-retained'));
});
