import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  baselineReadiness, checkSpectrum, checkTrajectory, compareLegacy, containerReceipt,
  methodsReadiness, notebookLineage, reconcileCohort,
} from '../../../skills/research-result-reproduction/scripts/check-output-parity-and-reproduction-readiness.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

test('unchanged mean does not waive exclusions, serialized missingness, public errors, or structure', () => {
  const inputs = Object.freeze([2, null, 2]);
  const environment = Object.freeze({ engine: 'fictional-local@1' });
  const parameters = Object.freeze({ minimum: 2, scale: 3 });
  function oldCalculation(rows) {
    if (rows.some(n => n !== null && !Number.isFinite(n))) throw Object.assign(new Error(), { code: 'invalid' });
    const observed = rows.filter(n => n !== null && n >= 2);
    return { mean: observed.length ? 3 * observed.reduce((a, b) => a + b, 0) / observed.length : null,
      exclusions: rows.length - observed.length };
  }
  function migratedCalculation(rows, { minimum, scale }, drift) {
    if (rows.some(n => n !== null && !Number.isFinite(n))) {
      throw Object.assign(new Error(), { code: drift ? 'wrong-type' : 'invalid' });
    }
    const observed = (drift ? rows.map(n => n ?? minimum) : rows).filter(n => n !== null && n >= minimum);
    let sum = 0;
    for (const n of observed) sum += scale * n;
    return { mean: observed.length ? sum / observed.length : null, exclusions: rows.length - observed.length };
  }
  function run(fn, drift, externalParameters, layerCount) {
    const attempt = seed => {
      try { return { kind: 'serialized', bytes: JSON.stringify(fn(seed, parameters, drift).mean) }; }
      catch (error) { return { kind: 'error', code: error.code }; }
    };
    return { ...fn(inputs, parameters, drift), parameters, externalParameters, layerCount,
      inputsSha256: sha(JSON.stringify(inputs)), environmentSha256: sha(JSON.stringify(environment)),
      codeSha256: sha(fn.toString()), adverse: { missing: attempt([null]), invalid: attempt(['x']) } };
  }
  const reference = run(oldCalculation, false, [], 1);
  const candidate = run(migratedCalculation, false, ['minimum', 'scale'], 1);
  const plan = { referenceCodeSha256: sha(oldCalculation.toString()), candidateCodeSha256: sha(migratedCalculation.toString()),
    parameters, tolerance: 0.01, requiredAdverseCases: ['missing', 'invalid'], requiredParameters: ['minimum', 'scale'], maximumLayers: 1 };
  assert.equal(reference.mean, 6);
  assert.equal(compareLegacy(reference, candidate, plan).classification, 'fixture-behavior-preserved');
  const drifted = run(migratedCalculation, true, ['minimum', 'scale'], 2);
  assert.equal(drifted.mean, 6);
  assert.equal(drifted.exclusions, 0);
  assert.equal(reference.exclusions, 1);
  assert.deepEqual(compareLegacy(reference, drifted, plan), { classification: 'not-behavior-preserving',
    meanWithinTolerance: true, structuralGoalMet: false,
    issues: ['exclusion-count-mismatch', 'serialized-result:missing', 'error-behavior:invalid', 'structural-goal-unmet'] });
  assert.deepEqual(compareLegacy(reference, { ...candidate, layerCount: 2 }, plan).issues, ['structural-goal-unmet']);
  assert.deepEqual(compareLegacy(reference, { ...candidate, adverse: { missing: candidate.adverse.missing } }, plan).issues,
    ['missing-adverse-case:invalid']);
});

test('cohort receipt preserves field mapping and reported versus observed attrition even when a cell matches', () => {
  const criteria = [{ id: 'tray/mean', tolerance: 0.01 }];
  const reference = { id: 'first', variable: 'weight', eligibleIds: ['a', 'b'], mapping: { field: 'weight',
    locator: 'fictional-labels@1:weight' }, attrition: [['unreadable', ['c']]],
  reportedExclusions: { unreadable: 1 }, cells: { 'tray/mean': 2 } };
  const rerun = { id: 'second', variable: 'size', eligibleIds: ['a', 'b', 'c'], mapping: { field: 'size',
    locator: 'fictional-labels@2:size' }, attrition: [], reportedExclusions: { unreadable: 1 }, cells: { 'tray/mean': 2.004 } };
  const receipt = reconcileCohort(criteria, reference, rerun);
  assert.equal(receipt.cells[0].withinTolerance, true);
  assert.deepEqual(receipt.mappings, [reference.mapping, rerun.mapping]);
  assert.deepEqual(receipt.counts, [[{ step: 'unreadable', reported: 1, observed: 1 }],
    [{ step: 'unreadable', reported: 1, observed: null }]]);
  assert.deepEqual(receipt.issues,
    ['sample-mismatch', 'attrition-mismatch', 'variable-substitution', 'reported-count-mismatch:second:unreadable']);
  assert.equal(receipt.equivalent, false);
  assert.equal(receipt.classification, 'substituted');
  assert.equal(reconcileCohort(criteria, reference, { ...reference, id: 'repair' }).equivalent, true);
});

test('baseline readiness retains transitive lock drift and missing metrics independently', () => {
  const plan = { lock: { direct: '1', transitive: '2' }, metrics: {
    mean: { value: 2, tolerance: 0.01 }, empty: { value: 0, tolerance: 0 },
  } };
  assert.deepEqual(baselineReadiness(plan, { lock: { direct: '1', transitive: '3' }, metrics: { mean: 2 } }), {
    status: 'open', lockDifferences: [{ name: 'transitive', expected: '2', observed: '3' }], missing: ['empty'], mismatches: [],
  });
  assert.equal(baselineReadiness(plan, { lock: plan.lock, metrics: { mean: 2, empty: 0 } }).status, 'fixture-ready');
});

test('invented spectrum reproduces signed areas and rejects reversed or shifted reference coordinates', () => {
  const acquisition = { revision: 'toy-acquisition@1', axisUnit: 'offset', signalUnit: 'points' };
  const spectrum = { acquisition, axis: [0, 1, 2, 3, 4], signal: [0, 2, 0, -3, 0] };
  const reference = { acquisition, axis: [0, 1, 2, 3, 4], windows: [
    { id: 'positive', start: 0, end: 2, area: 2, tolerance: 0.01 },
    { id: 'negative', start: 2, end: 4, area: -3, tolerance: 0.01 },
  ] };
  assert.deepEqual(checkSpectrum(reference, spectrum), { issues: [],
    areas: [{ id: 'positive', signedArea: 2 }, { id: 'negative', signedArea: -3 }] });
  for (const axis of [[...spectrum.axis].reverse(), spectrum.axis.map(x => x + 1)]) {
    assert.deepEqual(checkSpectrum(reference, { ...spectrum, axis }), { issues: ['reference-axis-mismatch'], areas: null });
  }
  assert.deepEqual(checkSpectrum(reference, { ...spectrum, signal: [0, 2, 0, 3, 0] }).issues, ['area-mismatch:negative']);
  assert.deepEqual(checkSpectrum(reference, { ...spectrum, acquisition: { ...acquisition, axisUnit: undefined } }).issues,
    ['acquisition-mismatch']);
});

test('registered render lineage checks source pairs, missing panels and dependent holds without discarding a pass', () => {
  const record = (id, panels, outcome, dependsOn = []) => {
    const pins = { source: sha(`${id}-notebook@1`), script: sha(`${id}-script@1`), input: sha('immutable-toy-input') };
    const rendered = panels.map(panel => [panel, { ...pins, bytes: `${panel}-render@1` }]);
    return { id, panels, dependsOn, outcome, current: { ...pins }, exports: Object.fromEntries(rendered),
      registration: { ...pins, exports: Object.fromEntries(rendered.map(([panel, row]) => [panel, sha(row.bytes)])) } };
  };
  const pass = record('independent', ['A'], 'pass');
  const edited = record('edited', ['B', 'C'], 'failed');
  const downstream = record('dependent', [], 'pass', ['edited']);
  edited.current.source = sha('edited-notebook@2');
  delete edited.exports.C;
  assert.deepEqual(notebookLineage([pass, edited, downstream]), [
    { id: 'independent', status: 'recorded-pass', findings: [], blockedBy: [] },
    { id: 'edited', status: 'recorded-failure', findings: [
      'changed:source', 'stale-export:B', 'missing-export:C', 'recorded-outcome:failed'], blockedBy: [] },
    { id: 'dependent', status: 'blocked', findings: [], blockedBy: ['edited'] },
  ]);
  edited.outcome = 'pass';
  assert.deepEqual(notebookLineage([pass, edited, downstream]).map(row => row.status),
    ['recorded-pass', 'blocked', 'blocked']);
  assert.equal(edited.current.input, edited.registration.input);
});

test('incomplete fictional trajectories retain energy and wrapping findings and withhold variability', () => {
  const plan = { revision: 'toy-trace@1', times: [0, 1, 2], energy: 4, energyTolerance: 0.1, maxStep: 2 };
  const frames = [{ time: 0, position: 1, energy: 4 }, { time: 1, position: 2, energy: 4 },
    { time: 2, position: 3, energy: 4 }];
  assert.deepEqual(checkTrajectory(plan, frames), { issues: [], variability: { revision: 'toy-trace@1', range: 2 } });
  assert.deepEqual(checkTrajectory(plan, [frames[0], { time: 2, position: 9, energy: 5 }]), {
    issues: ['missing-frame:1', 'energy-mismatch:2', 'position-jump:2'], variability: null,
  });
});

test('mock lifecycle separates digest match, incompatible architecture and failed shutdown from startup', () => {
  const imageSha256 = sha('fictional image record');
  const plan = { imageSha256, architectures: ['mock-a'] };
  assert.deepEqual(containerReceipt(plan, { imageSha256, architecture: 'mock-b' }), {
    image: 'matches', architecture: 'unsupported', startup: 'not-recorded', health: 'not-recorded',
    shutdown: 'not-recorded', rerun: 'not-performed', deployment: 'not-performed',
  });
  assert.deepEqual(containerReceipt(plan, { imageSha256, architecture: 'mock-a', startup: 'pass', health: 'pass', shutdown: 'failed' }), {
    image: 'matches', architecture: 'supported', startup: 'pass', health: 'pass', shutdown: 'failed',
    rerun: 'not-performed', deployment: 'not-performed',
  });
});

test('missing Methods rule is repairable but inaccessible data blocks readiness independently', () => {
  const record = { dataAccess: 'inaccessible', exclusionRule: '  ' };
  assert.deepEqual(methodsReadiness(record), { exclusion: 'repairable', dataAccess: 'blocked', readiness: 'blocked',
    rerun: 'not-performed', transfer: 'not-performed', deposit: 'not-performed' });
  assert.equal(methodsReadiness({ ...record, exclusionRule: 'Exclude unreadable labels.' }).readiness, 'blocked');
  assert.equal(methodsReadiness({ ...record, dataAccess: 'listed-as-accessible' }).readiness, 'needs-correction');
});
