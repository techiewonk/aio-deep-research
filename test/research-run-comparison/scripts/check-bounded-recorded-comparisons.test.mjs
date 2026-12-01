import assert from 'node:assert/strict';
import test from 'node:test';
import {
  matchedLedger, trajectoryReceipt, crystalReceipt, energyReceipt, buildingReceipt,
} from '../../../skills/research-run-comparison/scripts/check-bounded-recorded-comparisons.mjs';

const metric = { id: 'score', revision: 'v1', unit: 'points', role: 'proxy' };
const expected = { step: 4, axis: 'step', evaluationRevision: 'eval-v1', metric };
const pair = (arm, seed) => ({ seed, baselineId: `base-${seed}`, candidateId: `${arm}-${seed}` });
const groups = [
  { id: 'omit-a', pairs: [1, 2, 3].map(seed => pair('omit-a', seed)) },
  { id: 'omit-b', pairs: [3, 4].map(seed => pair('omit-b', seed)) },
];
const plan = { schemaVersion: 1, family: 'remove-one-component', uncertainty: 'none', ...expected, groups };
const runs = [
  ...[1, 2, 3, 4].map(seed => ({ id: `base-${seed}`, arm: 'baseline', seed })),
  ...[1, 2, 5].map(seed => ({ id: `omit-a-${seed}`, arm: 'omit-a', seed })),
  ...[3, 4].map(seed => ({ id: `omit-b-${seed}`, arm: 'omit-b', seed })),
];
// Fictional receipts using the version-1 output shape of the existing single-pair comparator.
function pairReceipt({ baselineId, candidateId }, candidateValue = 12) {
  return { schemaVersion: 1, inputSha256: 'a'.repeat(64), baselineId, candidateId, ...expected,
    factors: { status: 'not-checked' }, status: 'comparable', baselineValue: 10, candidateValue, delta: candidateValue - 10 };
}
const receipts = [pairReceipt(pair('omit-a', 1)), pairReceipt(pair('omit-a', 2), 9),
  pairReceipt(pair('omit-b', 3)), pairReceipt(pair('omit-b', 4)),
  pairReceipt({ baselineId: 'base-3', candidateId: 'omit-a-5' }),
  pairReceipt(pair('omit-a', 3))]; // A receipt alone must not resurrect an unregistered attempt.

test('seed-group ledger and figure handoff expose the planned missing ablation repeat', () => {
  const report = matchedLedger(plan, runs, receipts);
  const [a, b] = report.contrasts;
  assert.deepEqual([a.coverage, b.coverage], [{ comparable: 2, planned: 3 }, { comparable: 2, planned: 2 }]);
  assert.deepEqual([a.complete, b.complete], [false, true]);
  assert.deepEqual(a.pairs.slice(0, 2).map(p => p.delta), [2, -1]);
  const excluded = { ...pair('omit-a', 3), status: 'incomparable', reasons: ['missing-candidate'] };
  assert.deepEqual(a.pairs[2], excluded);
  assert.deepEqual(report.unusedReceipts, ['base-3/omit-a-5']);
  assert.deepEqual(report.comparison, expected);
  assert.deepEqual(report.figureHandoff, {
    family: 'remove-one-component', metricRole: 'proxy', scope: 'Descriptive matched pairs only; no inference or multiplicity adjustment.',
    contrasts: [
      { id: 'omit-a', coverage: { comparable: 2, planned: 3 }, complete: false, excluded: [excluded] },
      { id: 'omit-b', coverage: { comparable: 2, planned: 2 }, complete: true, excluded: [] },
    ],
  });
  assert.equal(Object.hasOwn(report, 'uncertainty'), false);
  assert.throws(() => matchedLedger({ ...plan, uncertainty: 'bootstrap' }, runs, receipts), /descriptive only/);
  const altered = receipts.map(r => r.candidateId === 'omit-b-4' ? { ...r, step: 5 } : r);
  const blocked = matchedLedger(plan, runs, altered);
  assert.deepEqual(blocked.contrasts[1].coverage, { comparable: 1, planned: 2 });
  assert.deepEqual(blocked.contrasts[1].pairs[1].reasons, ['pair-receipt-mismatch']);
  assert.equal(Object.hasOwn(blocked.contrasts[1].pairs[1], 'delta'), false);
  assert.throws(() => matchedLedger(plan, runs, [...receipts, receipts[0]]), /duplicate pair receipt/);
});

test('precomputed trajectory receipt preserves uneven timing and declines unequal windows', () => {
  const frames = [{ frame: 0, time: 0, value: 1 }, { frame: 1, time: 2, value: 2 }, { frame: 2, time: 7, value: 3 }];
  const base = { version: 'tile-v1', frameUnit: 'frame', timeUnit: 'ps', valueUnit: 'points', window: { start: 0, end: 7 }, frames };
  const candidate = { ...base, version: 'tile-v2', window: { start: 2, end: 7 },
    frames: frames.map(row => ({ ...row, value: row.value + 1 })) };
  const rejected = trajectoryReceipt(base, candidate);
  assert.equal(rejected.status, 'incomparable');
  assert.deepEqual(rejected.reasons, ['window-mismatch']);
  for (const side of [rejected.baseline, rejected.candidate]) {
    assert.equal(side.timeUnit, 'ps');
    assert.equal(side.frameUnit, 'frame');
    assert.deepEqual(side.timing, [{ frame: 0, time: 0 }, { frame: 1, time: 2 }, { frame: 2, time: 7 }]);
  }
  assert.deepEqual(rejected.candidate.window, { start: 2, end: 7 });
  assert.equal(Object.hasOwn(rejected, 'delta'), false);
  assert.equal(trajectoryReceipt(base, { ...candidate, window: base.window }).delta, 1);
  const shifted = candidate.frames.map((row, i) => i === 1 ? { ...row, time: 3 } : row);
  assert.deepEqual(trajectoryReceipt(base, { ...candidate, frames: shifted, window: base.window }).reasons, ['sampling-grid-mismatch']);
});

test('crystal metadata rejects both swapped lattice units and mismatched references without a phase result', () => {
  const base = { version: 'crystal-a', lengthUnit: 'angstrom', angleUnit: 'deg', energyReference: 'ref-a' };
  const candidate = { version: 'crystal-b', lengthUnit: 'deg', angleUnit: 'angstrom', energyReference: 'ref-b' };
  assert.deepEqual(crystalReceipt(base, candidate), {
    baselineVersion: 'crystal-a', candidateVersion: 'crystal-b', status: 'incomparable',
    reasons: ['candidate-lattice-units-swapped', 'energy-reference-mismatch'],
  });
  assert.equal(crystalReceipt(base, { ...base, version: 'crystal-c' }).status, 'metadata-aligned');
});

test('hourly scenario receipt gates kW/kWh, matching basis, both balances, and cost version', () => {
  const cost = { version: 'tariff-v1', costPerGridKWh: 2 };
  const units = { demand: 'kWh', generation: 'kWh', grid: 'kWh', charge: 'kWh', discharge: 'kWh', storageEnd: 'kWh' };
  const hours = [
    { hour: 0, demand: 8, generation: 9, grid: 0, charge: 1, discharge: 0, storageEnd: 1 },
    { hour: 1, demand: 10, generation: 7, grid: 2, charge: 0, discharge: 1, storageEnd: 0 },
  ];
  const base = { version: 'energy-base-v1', scenario: 'base', basis: 'load-v1', costVersion: cost.version, initialStorage: 0, units, hours };
  const low = { ...base, version: 'energy-low-v1', scenario: 'low-generation', hours: hours.map(row => ({ ...row, generation: row.generation - 2, grid: row.grid + 2 })) };
  const badUnit = energyReceipt(base, { ...low, units: { ...units, charge: 'kW' } }, cost);
  assert.deepEqual(badUnit.reasons, ['candidate-charge-unit-mismatch']);
  assert.equal(Object.hasOwn(badUnit, 'costDelta'), false);
  assert.deepEqual(energyReceipt(base, { ...low, hours: low.hours.map(row => ({ ...row, hour: row.hour + 1 })) }, cost).reasons, ['scenario-basis-mismatch']);
  assert.deepEqual(energyReceipt(base, { ...low, costVersion: 'tariff-v2' }, cost).reasons, ['candidate-assumption-mismatch']);
  const badBalance = energyReceipt(base, { ...low, hours: low.hours.map((row, i) => i === 1 ? { ...row, storageEnd: 1 } : row) }, cost);
  assert.deepEqual(badBalance.reasons, ['energy-balance-mismatch']);
  assert.equal(Object.hasOwn(badBalance, 'costDelta'), false);
  const good = energyReceipt(base, low, cost);
  assert.equal(good.status, 'comparable');
  assert.deepEqual(good.cost, { ...cost, basis: 'fictional-credit-per-grid-kWh' });
  assert.deepEqual(good.balances.map(row => [row.scenario, row.gridKWh]), [['base', 2], ['low-generation', 6]]);
  for (const row of good.balances) assert.deepEqual(row.hours, [0, 1].map(hour => ({ hour, supplyResidualKWh: 0, storageResidualKWh: 0 })));
  assert.equal(good.costDelta, 8);
});

test('building revisions compare respective gross-area intensities only under matched weather', () => {
  const base = Object.freeze({ version: 'building-a-v1', kind: 'prediction', weather: 'weather-v1', period: 'year-1',
    energyUnit: 'kWh', areaUnit: 'm2', energy: 10000, grossArea: 100 });
  const candidate = Object.freeze({ ...base, version: 'building-b-v1', energy: 12000, grossArea: 150 });
  const observed = Object.freeze({ ...base, version: 'building-meter-v1', kind: 'observation', energy: 11000, weather: 'observed-weather-v1' });
  const good = buildingReceipt(base, candidate, observed);
  assert.equal(good.status, 'comparable');
  assert.equal(good.unit, 'kWh/m2');
  assert.deepEqual(good.predictions.map(row => [row.version, row.kind, row.intensity]),
    [['building-a-v1', 'prediction', 100], ['building-b-v1', 'prediction', 80]]);
  assert.deepEqual(good.measuredBaseline, { version: observed.version, kind: 'observation', weather: observed.weather, period: observed.period, intensity: 110 });
  assert.equal(good.delta, -20);
  const bad = buildingReceipt(base, { ...candidate, version: 'building-b-v2', weather: 'weather-v2' }, observed);
  assert.equal(bad.status, 'incomparable');
  assert.deepEqual(bad.reasons, ['weather-mismatch']);
  assert.equal(Object.hasOwn(bad, 'delta'), false);
});
