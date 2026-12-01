import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  carbonateCheck, entryMap, intakeTarget, workerPreflight, rerunCell,
  replayStudy, compareBuilds, tutorialCheck, observableCheck, replayRotation, trajectoryCheck,
} from '../../../skills/research-result-reproduction/scripts/check-reproduction-entrypoints-and-lineage-replay.mjs';

test('synthetic seawater: condition identity precedes uncertainty comparison', () => {
  const observation = { temperature: 10, pressure: 1 };
  const reference = { temperature: 12, pressure: 5 };
  const fixture = { observation, reference, estimate: 40, sigmas: { estimate: 1, temperature: 1, pressure: 4 },
    reported: { basis: reference } };
  const result = carbonateCheck(fixture);
  assert.equal(result.status, 'comparable');
  assert.equal(result.interval.length, 2);
  [40, 52].forEach((limit, i) => assert.ok(Math.abs(result.interval[i] - limit) <= 1e-9));
  for (const key of ['temperature', 'pressure']) {
    assert.deepEqual(carbonateCheck({ ...fixture, reported: { basis: { ...reference, [key]: observation[key] } } }),
      { status: 'basis-mismatch' });
  }
  assert.throws(() => carbonateCheck({ ...fixture, sigmas: { ...fixture.sigmas, estimate: -1 } }), TypeError);
});

const revision = 'toy-project/r2';
const entries = [
  { role: 'reviewer', revision, locator: 'REVIEW.md#results' },
  { role: 'analyst', revision, locator: 'ANALYZE.md#evaluation' },
  { role: 'analyst', revision: 'toy-project/r1', locator: 'OLD.md#evaluation' },
];

test('entry map pins separate routes and preserves unsupported setup', () => {
  const setup = [
    { step: 'Inspect local manifest', revision, evidenceLocator: 'MANIFEST.md#inputs' },
    { step: 'Restore sample pack', revision, evidenceLocator: null },
    { step: 'Read old manifest', revision: 'toy-project/r1', evidenceLocator: 'OLD.md#inputs' },
  ];
  const result = entryMap({ revision, entries, setup });
  assert.equal(result.revision, revision);
  assert.deepEqual(result.routes, { reviewer: entries[0].locator, analyst: entries[1].locator });
  assert.deepEqual(result.setup, setup.map((step, i) => ({ ...step, status: i === 0 ? 'recorded' : 'unverified' })));
  assert.equal(entryMap({ revision, entries: [...entries, { ...entries[1], locator: 'OTHER.md#eval' }], setup }).routes.analyst, null);
});

test('target intake recommends the smallest documented metric, never equating startup with a rerun', () => {
  const evalRow = { revision, purpose: 'evaluation', metric: 'toy-score', scope: 20, preprocessing: 'plan/r2' };
  const request = { revision, expectedMetric: 'toy-score', expectedPreprocessing: 'plan/r2', candidates: [
    { revision, locator: 'GUIDE.md#smoke', purpose: 'startup', scope: 1 },
    { ...evalRow, locator: 'ANALYZE.md#full', scope: 80 },
    { ...evalRow, locator: 'ANALYZE.md#evaluation' },
    { revision, locator: 'TRAIN.md#script', purpose: 'training', scope: 5 },
    { ...evalRow, revision: 'toy-project/r1', locator: 'OLD.md#eval', scope: 2 },
  ] };
  const result = intakeTarget(request);
  assert.deepEqual(result.inventory.map(row => [row.locator, row.role]), [
    ['GUIDE.md#smoke', 'startup-only'], ['ANALYZE.md#full', 'result-candidate'],
    ['ANALYZE.md#evaluation', 'result-candidate'], ['TRAIN.md#script', 'unresolved'],
  ]);
  assert.ok(result.inventory.every(row => row.revision === revision));
  assert.deepEqual(result.review, { revision, locator: entries[1].locator, metric: 'toy-score', rationale: 'smallest-documented-metric-scope' });
  assert.equal(result.status, 'proposed-for-review');
  const conflict = structuredClone(request);
  Object.assign(conflict.candidates[2], { preprocessing: 'plan/r3', substitution: { claimedApproval: true } });
  assert.equal(intakeTarget(conflict).status, 'open-preprocessing-conflict');
  assert.equal(intakeTarget({ ...request, candidates: request.candidates.slice(0, 1) }).review, null);
});

test('worker preflight blocks missing worker interpreter even when login and worker labels agree', () => {
  const pinnedInterpreter = 'toy-interpreter/r5';
  const login = { context: 'login', environment: 'garden', interpreter: pinnedInterpreter };
  const worker = { context: 'worker', environment: 'garden', interpreter: null };
  const request = { pinnedInterpreter, login, worker };
  assert.deepEqual(workerPreflight(request), { status: 'blocked-worker-interpreter-missing', contexts: { login, worker } });
  assert.equal(workerPreflight({ ...request, worker: { ...worker, interpreter: 'toy-interpreter/r4' } }).status,
    'blocked-worker-interpreter-mismatch');
  assert.equal(workerPreflight({ ...request, worker: { ...worker, interpreter: pinnedInterpreter } }).status,
    'interpreter-record-matches');
});

test('mock cell binds exact locators, absent seed assumption and frozen inputs to a hand-coded rerun', () => {
  const inputs = Object.freeze([12, 9, 4, 8]);
  const paper = { revision: 'mock-note/r3', locator: 'Table 2, row Orchard, col score', reported: 12.125,
    operation: 'indexed-draw', operationLocator: 'Methods §1, sentence 2', seed: null };
  const spec = { paperRevision: paper.revision, locator: paper.locator, operation: paper.operation,
    operationLocator: paper.operationLocator, seed: 3, seedStatus: 'assumption', seedReason: 'omitted in mock note',
    tolerance: 0.125, inputSha256: createHash('sha256').update('[12,9,4,8]').digest('hex') };
  // The first draw is index 0: (5 * 3 + 1) wraps from 16 to 0.
  const request = { inputs, paper, spec };
  assert.deepEqual(rerunCell(request), { status: 'within-tolerance', reproduced: 12, difference: 0.125 });
  assert.equal(rerunCell({ ...request, spec: { ...spec, tolerance: 0.124 } }).status, 'outside-tolerance');
  assert.equal(rerunCell({ ...request, spec: { ...spec, seed: 2 } }).status, 'outside-tolerance');
  assert.equal(rerunCell({ ...request, spec: { ...spec, seedStatus: 'reported' } }).status, 'unresolved-seed');
  assert.equal(rerunCell({ ...request, spec: { ...spec, operationLocator: 'Methods §3' } }).status, 'unbound-parameters');
  assert.equal(rerunCell({ ...request, spec: { ...spec, locator: 'Table 2' } }).status, 'unbound-spec');
  assert.equal(rerunCell({ ...request, inputs: [13, 9, 4, 8] }).status, 'unbound-spec');
});

const inputs = Object.freeze({ raw: Object.freeze({ revision: 'raw/r1', value: 2 }),
  adjustment: Object.freeze({ revision: 'adj/r1', value: 3 }) });
const steps = [
  { id: 'normalize', deps: ['raw'], op: 'double' },
  { id: 'prepare', deps: ['normalize'], op: 'square' },
  { id: 'headline', deps: ['prepare', 'adjustment'], op: 'add' },
  { id: 'appendix', deps: ['prepare'], op: 'add' },
];

test('ordered lineage stales receipts on identity change even with identical output bytes', () => {
  const prior = replayStudy(inputs, steps);
  const snapshot = structuredClone(prior.current);
  assert.deepEqual([...prior.current.values()].map(row => row.bytes), ['2', '3', '4', '16', '19', '16']);
  const next = replayStudy({ ...inputs, raw: { ...inputs.raw, revision: 'raw/r2' } }, steps, prior.current);
  assert.deepEqual(next.rebuilt, ['normalize', 'prepare', 'headline', 'appendix']);
  for (const id of next.rebuilt) {
    assert.notEqual(next.current.get(id).identity, prior.current.get(id).identity);
    assert.equal(next.current.get(id).bytes, prior.current.get(id).bytes);
  }
  assert.deepEqual(prior.current, snapshot);
  assert.throws(() => replayStudy(inputs, [steps[1], steps[0]]), /invalid ordered dependency graph/);
});

test('incremental rebuild changes only one branch and clean replay exposes a stale edge', () => {
  const { current: prior } = replayStudy(inputs, steps);
  const changed = { ...inputs, adjustment: { revision: 'adj/r2', value: 5 } };
  const incremental = replayStudy(changed, steps, prior);
  const clean = replayStudy(changed, steps);
  assert.deepEqual(incremental.rebuilt, ['headline']);
  for (const id of ['normalize', 'prepare', 'appendix']) assert.strictEqual(incremental.current.get(id), prior.get(id));
  assert.equal(incremental.current.get('headline').bytes, '21');
  assert.equal(prior.get('headline').bytes, '19');
  assert.deepEqual(compareBuilds(incremental.current, clean.current), []);
  const missingEdge = steps.map(step => step.id === 'headline' ? { ...step, deps: ['prepare'] } : step);
  assert.deepEqual(compareBuilds(replayStudy(changed, missingEdge, prior).current, clean.current), ['headline']);
  const stale = new Map(incremental.current);
  stale.set('headline', prior.get('headline'));
  assert.deepEqual(compareBuilds(stale, clean.current), ['headline']);
});

test('tutorial flags missing prerequisite and unsupported UI and checks each step output', () => {
  const steps = [
    { number: 1, prerequisite: 'pack installed', checkpoint: 'manifest lists two inputs' },
    { number: 2, ui: 'click the Launch panel', checkpoint: 'report shows toy-score' },
  ];
  const observations = { prerequisites: [], ui: [], outputs: ['manifest lists two inputs', 'report shows toy-score'] };
  assert.deepEqual(tutorialCheck(steps, observations), [
    { number: 1, issues: ['missing-prerequisite'], checkpoint: steps[0].checkpoint },
    { number: 2, issues: ['unsupported-ui'], checkpoint: steps[1].checkpoint },
  ]);
  assert.deepEqual(tutorialCheck(steps, { ...observations, outputs: [steps[0].checkpoint] })[1],
    { number: 2, issues: ['unsupported-ui', 'missing-observable-checkpoint'], checkpoint: null });
});

test('toy two-qubit observable rejects swapped layout despite completion and equal sample totals', () => {
  // H on q0 and X on q1 give only 10 and 11 in q1q0 order, so Z(q1) is -1.
  const reference = { order: 'q1q0', shots: 8, zOnQ1: -1 };
  const record = { status: 'complete', order: 'q1q0', counts: [0, 0, 4, 4] };
  const swapped = { ...record, order: 'q0q1', counts: [0, 4, 0, 4] };
  assert.equal(observableCheck(record, reference), 'matches-observable');
  assert.equal(observableCheck(swapped, reference), 'layout-mismatch');
  assert.equal(observableCheck({ ...swapped, order: reference.order }, reference), 'observable-mismatch');
  assert.equal(observableCheck({ ...record, counts: [0, 0, 4, 3] }, reference), 'incomparable');
});

test('closed two-state toy rotation compares coarse and fine grids and checks intermediate norm', () => {
  const reference = { endpoint: [Math.cos(1), Math.sin(1)], normTolerance: 0.01, endpointTolerance: 0.01 };
  const coarse = replayRotation(4);
  const fine = replayRotation(128);
  const error = ([x, y]) => Math.hypot(x - reference.endpoint[0], y - reference.endpoint[1]);
  assert.ok(error(fine.at(-1)) < error(coarse.at(-1)));
  assert.equal(trajectoryCheck(coarse, reference), 'norm-outside-tolerance');
  assert.equal(trajectoryCheck(fine, reference), 'matches-reference');
  const corrupted = structuredClone(fine);
  corrupted[8] = [1.1, 0];
  assert.equal(trajectoryCheck(corrupted, reference), 'norm-outside-tolerance');
});
