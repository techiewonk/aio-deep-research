import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adapterReceipt, bellProbabilities, bellReplay, crosswalk, downstream, earlyStop, heatMode, independence,
  notebookInputs, reconcile, refinement, rotationReceipt, simulationIntegrity, spectrumReceipt, variationalReplay,
} from '../../skills/research-code-verification/scripts/check-offline-verification-receipts.mjs';

const close = (actual, expected, tolerance = 1e-12) => {
  assert.equal(actual.length, expected.length);
  actual.forEach((x, i) => assert.ok(Math.abs(x - expected[i]) <= tolerance, `${x} vs ${expected[i]}`));
};

test('delegated dispositions bind independent checks to exact revisions', () => {
  const complete = (...dependencies) => ({ complete: true, dependencies });
  const candidate = complete('pair-helper@a');
  const reference = complete('closed-form@b');
  assert.equal(independence(candidate, complete('pair-helper@a')), 'shared');
  assert.equal(independence(candidate, { complete: false, dependencies: [] }), 'unknown');
  assert.equal(independence(candidate, reference), 'independent');
  const sum = (...values) => values.reduce((a, b) => a + b, 0);
  const workerValue = sum(2, 4, 6);
  const analytic = 3 * (2 + 6) / 2;
  const assignments = [
    { id: 'a', revision: 'record-1', inventory: candidate, origin: 'worker', outcome: 'reported' },
    { id: 'b', origin: 'worker', outcome: 'skipped' },
    { id: 'c', revision: 'record-2', inventory: candidate, origin: 'fallback', outcome: 'reported' },
  ];
  const pass = { id: 'a', revision: 'record-1', inventory: reference, outcome: workerValue === analytic ? 'pass' : 'fail' };
  assert.deepEqual(reconcile(assignments, [pass, { ...pass, id: 'c' }]), [
    { id: 'a', origin: 'worker', disposition: 'closed' },
    { id: 'b', origin: 'worker', disposition: 'skipped' },
    { id: 'c', origin: 'fallback', disposition: 'unverified' },
  ]);
  assert.equal(reconcile(assignments, [{ ...pass, inventory: candidate }])[0].disposition, 'unverified');
});

test('reviewed sinusoid export needs a matching peak and frequency axis', () => {
  const record = { samples: [0, 1, 0, -1, 0, 1, 0, -1], sampleRateHz: 8, expectedHz: 2,
    exportRows: [[0, 0], [1, 0], [2, 4], [3, 0], [4, 0]], axisUnit: 'Hz', toleranceHz: 1e-12 };
  assert.deepEqual(spectrumReceipt(record), { referenceHz: 2, exportedHz: 2, axisUnit: 'Hz', status: 'match', runtime: 'untested' });
  assert.equal(spectrumReceipt({ ...record, axisUnit: 's' }).status, 'discrepant');
  assert.equal(spectrumReceipt({ ...record, exportRows: [[1, 4], [2, 0]] }).status, 'discrepant');
});

test('quantum toy references retain noise, step failure, and simulated-only traces', () => {
  close(bellProbabilities(0), [0.5, 0, 0, 0.5]);
  close(bellProbabilities(0.25), [0.375, 0.125, 0.125, 0.375]);
  for (const [flipChance, reference] of [[0, [0.5, 0, 0, 0.5]], [0.25, [0.375, 0.125, 0.125, 0.375]]]) {
    const shots = 4096;
    const bell = bellReplay(7, shots, flipChance);
    assert.equal(bell.hardware, 'untested');
    assert.equal(bell.counts.reduce((a, b) => a + b), shots);
    close(bell.counts.map(n => n / shots), reference, 0.025);
  }
  const fine = rotationReceipt(1, 256, 0.005);
  const coarse = rotationReceipt(1, 8, 0.005);
  close([fine.trace, fine.norm], [1, 1], fine.tolerance);
  assert.equal(fine.pass, true);
  assert.equal(coarse.pass, false);
  assert.ok(coarse.trace - 1 > coarse.tolerance);
  const referenceTrace = [0.15912496719864672, 0.050836885820494948, 0.013764620792652005,
    0.0035167867659843255, 0.00088410282906448145];
  const variational = variationalReplay(7, 4);
  close(variational.trace, referenceTrace);
  assert.notEqual(variationalReplay(8, 4).trace[0], variational.trace[0]);
  assert.equal(variational.simulatedBest, Math.min(...variational.trace));
  assert.equal(fine.hardware, 'untested');
  assert.equal(variational.hardware, 'untested');
});

test('static notebook scan distinguishes permitted presence, absence, and expressions', () => {
  const cells = [{ cell_type: 'markdown', source: 'pd.read_csv("ignored.csv")' },
    { cell_type: 'code', source: ['raise RuntimeError("cannot execute this cell")\n',
      'pd.read_csv("tables/toy.csv")\n', 'pd.read_csv("tables/missing.csv")\n',
      'pd.read_csv(folder + "/toy.csv")\n', 'pd.read_csv("../outside.csv")'] }];
  assert.deepEqual(notebookInputs(cells, ['tables/toy.csv', 'tables/missing.csv', '../outside.csv'], ['tables/toy.csv']), [
    { cell: 2, line: 2, path: 'tables/toy.csv', status: 'available' },
    { cell: 2, line: 3, path: 'tables/missing.csv', status: 'missing' },
    { cell: 2, line: 4, path: null, status: 'unresolved' },
    { cell: 2, line: 5, path: '../outside.csv', status: 'out-of-scope' },
  ]);
});

test('numerical findings separate order, stability, dimension and validation', () => {
  const good = [0.5, 0.25, 0.125].map(h => ({ h, value: 1 + h ** 2 }));
  assert.equal(refinement(good, 1).observedOrder, 2);
  assert.deepEqual(refinement([good[0], good[1], { ...good[2], value: 1.125 }], 1), {
    errors: [0.25, 0.0625, 0.125], observedOrder: null, extrapolatedUncertainty: 'withheld',
  });
  const meshes = [8, 16, 32].map(n => heatMode(n, 1024));
  assert.ok(meshes.every(row => row.completed && row.stable));
  assert.ok(meshes[0].error > meshes[1].error && meshes[1].error > meshes[2].error);
  const unstable = heatMode(32, 16);
  assert.equal(unstable.completed, true);
  assert.equal(unstable.stable, false);
  assert.equal(unstable.ratio, 1);
  const toy = { axis: 'time', expectedAxis: 'length', values: [2, 2, 2], tolerance: 0.001 };
  assert.deepEqual(simulationIntegrity(toy), {
    dimension: 'mismatch', converged: true, referenceStatus: 'missing', validated: false,
  });
  assert.deepEqual(simulationIntegrity({ ...toy, axis: 'length', reference: 1 }), {
    dimension: 'match', converged: true, referenceStatus: 'disagreement', validated: false,
  });
});

test('early stop does not establish optimality or queue stability', () => {
  assert.deepEqual(earlyStop({ loads: [2, 3], capacity: 6, termination: 'time-limit' }, { arrival: 12, service: 10 }), {
    residuals: [-2, -3, -1], feasible: true, termination: 'time-limit', optimality: 'not-established',
    queue: { utilization: 1.2, stable: false },
  });
});

test('consumer stays stale after a successful toy generation', () => {
  const producer = { locator: 'new-summary.json#subtotal', exit: 0, value: 42 };
  const consumer = { locator: 'toy-draft.md:12', value: 39 };
  assert.deepEqual(downstream(producer, consumer, 42), { reportedExit: 0, producer, consumer, goal: 42, status: 'discrepant' });
  assert.equal(downstream(producer, { ...consumer, value: 42 }, 42).status, 'match');
});

test('adapter cancellation preserves both failures and unknown output', () => {
  const attempt = { attemptedWrite: 'scratch-toy#row-1', primaryFailure: 'cancelled', cleanupFailure: 'cleanup refused',
    expectedDigest: 'toy-A' };
  const expected = { attemptedWrite: attempt.attemptedWrite, primaryFailure: 'cancelled', cleanupFailure: 'cleanup refused',
    integrity: 'uninspected', disposition: 'inspection-required', output: 'unknown' };
  assert.deepEqual(adapterReceipt(attempt), expected);
  assert.deepEqual(adapterReceipt({ ...attempt, readbackDigest: 'toy-B' }), { ...expected, integrity: 'mismatch', disposition: 'blocked' });
  assert.deepEqual(adapterReceipt({ ...attempt, readbackDigest: 'toy-A' }), { ...expected, integrity: 'match' });
});

test('manuscript crosswalk preserves search scope and sampling lineage', () => {
  const claims = ['table', 'appendix', 'figure', 'claim'].map((output, i) => ({ id: `c${i}`, manuscript: `toy.md:${i + 1}`, output }));
  const records = [
    { output: 'table', file: 'table.py', line: 11, filter: 'table.py:5', model: 'toy-v1', exact: true },
    { output: 'appendix', file: 'table.py', line: 20, filter: 'table.py:13', model: 'toy-v1', exact: true },
    { output: 'figure', file: 'one.py', line: 5, exact: false },
    { output: 'figure', file: 'two.py', line: 7, exact: false },
    { output: 'claim', file: 'outside.py', line: 9, exact: true },
  ];
  const coverage = ['table.py', 'one.py', 'two.py'];
  const rows = crosswalk(claims, records, coverage);
  assert.deepEqual(rows.map(r => r.status), ['matched', 'matched', 'ambiguous', 'not-found']);
  assert.deepEqual(rows.map(r => r.manuscript), claims.map(r => r.manuscript));
  assert.deepEqual(rows.map(r => r.candidates), [[records[0]], [records[1]], records.slice(2, 4), []]);
  assert.deepEqual(rows.map(r => r.outsideCoverage), [[], [], [], ['outside.py']]);
  rows.forEach(r => assert.deepEqual(r.coverage, coverage));
});
