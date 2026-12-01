import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkExperimentInterfacePlan } from '../../skills/research-task-contracts/scripts/check-experiment-interface-plan.mjs';
import { reconcileSliceEvidence } from '../../skills/research-task-contracts/scripts/check-revision-bound-slice-evidence.mjs';

const encode = record => Buffer.from(JSON.stringify(record));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const mod = (file, name, slice, parameter, inputShape, returnShape) => ({ file, name, slice, parameter, inputShape, returnShape });
const slice = (slice, ...blockers) => ({ slice, state: blockers.length ? 'blocked' : 'clear-by-declaration', blockers });
const check = (plan, pin) => checkExperimentInterfacePlan(encode(plan), pin);
const variant = plan => check(plan, sha(encode(plan)));

const adaptationPlan = {
  schemaVersion: 1,
  slices: ['adapt', 'score'],
  modules: [mod('loader.mjs', 'load', 'adapt', 'rows', [2, 3], [2, 3]),
    mod('scorer.mjs', 'score', 'score', 'matrix', [2, 4], [2])],
  experiments: [{ id: 'e-adapt', kind: 'adaptation', slice: 'adapt', modules: ['loader.mjs#load'] },
    { id: 'e-new', kind: 'new-code', slice: 'score', modules: ['scorer.mjs#score'] }],
  edges: [{ from: 'loader.mjs#load', to: 'scorer.mjs#score' }],
  environment: [{ id: 'runtime-pin', slice: 'adapt', status: 'approved' },
    { id: 'data-access', slice: 'score', status: 'pending' }],
};
const interfacePlan = {
  schemaVersion: 1,
  slices: ['report', 'docs'],
  modules: [mod('score.mjs', 'score', 'report', 'rows', ['n', 1], ['n', 2]),
    mod('report.mjs', 'consume', 'report', 'scores', ['n', 3], ['n'])],
  experiments: [{ id: 'e-score', kind: 'new-code', slice: 'report', modules: ['score.mjs#score', 'report.mjs#consume'] },
    { id: 'e-control', kind: 'new-code', slice: 'report', modules: [] }],
  edges: [{ from: 'score.mjs#score', to: 'report.mjs#consume' }],
  environment: [],
};

// Pins are for these first-party fixture bytes, not proof of approval or execution.
const adaptationPin = 'bfd9fa8b5832af7c9f830168f9e288c5607182d3e63ae671cdb2f1f0b8e5f551';
const interfacePin = '2ba859a2bc1de9663874112cb4931575e1ff8ffa429524901976ab33d2497525';
const dimensionConflict = { code: 'shape-mismatch', from: 'loader.mjs#load', to: 'scorer.mjs#score',
  parameter: 'matrix', actual: [2, 3], expected: [2, 4] };
const dataPending = { code: 'unapproved-environment', check: 'data-access' };
const returnConflict = { code: 'shape-mismatch', from: 'score.mjs#score', to: 'report.mjs#consume',
  parameter: 'scores', actual: ['n', 2], expected: ['n', 3] };
const unmapped = { code: 'unmapped-experiment', experiment: 'e-control' };

test('adaptation original: both mappings, exact dimension conflict and pending check', () => {
  assert.equal(sha(encode(adaptationPlan)), adaptationPin);
  assert.deepEqual(check(adaptationPlan, adaptationPin), {
    mappings: [
      { experiment: 'e-adapt', kind: 'adaptation', slice: 'adapt', modules: [mod('loader.mjs', 'load', 'adapt', 'rows', [2, 3], [2, 3])] },
      { experiment: 'e-new', kind: 'new-code', slice: 'score', modules: [mod('scorer.mjs', 'score', 'score', 'matrix', [2, 4], [2])] },
    ],
    slices: [slice('adapt'), slice('score', dimensionConflict, dataPending)],
  });
  const changed = structuredClone(adaptationPlan);
  changed.modules[1].inputShape = [2, 3];
  assert.throws(() => check(changed, adaptationPin), /Record pin mismatch/);
  assert.deepEqual(variant(changed).slices, [slice('adapt'), slice('score', dataPending)]);
});

const loadSubject = 'a'.repeat(64);
const scoreSubject = 'b'.repeat(64);
const coveragePlan = { schemaVersion: 1,
  requirements: [{ id: 'r-load', slice: 'loader-fixture' }, { id: 'r-score', slice: 'scorer-fixture' }, { id: 'r-control', slice: null }],
  slices: [{ id: 'loader-fixture', owner: 'loader-owner', revision: 'rev-two', subjectSha256: loadSubject, check: 'load-shape' },
    { id: 'scorer-fixture', owner: 'scorer-owner', revision: 'rev-two', subjectSha256: scoreSubject, check: 'score-shape' }],
};
const receipt = (id, slice, revision, subjectSha256, check) => ({ id, slice, revision, subjectSha256, check, outcome: 'pass' });
const coverageReceipts = { schemaVersion: 1, receipts: [
  receipt('load-current', 'loader-fixture', 'rev-two', loadSubject, 'load-shape'),
  receipt('score-current', 'scorer-fixture', 'rev-two', scoreSubject, 'score-shape'),
  receipt('score-superseded', 'scorer-fixture', 'rev-one', scoreSubject, 'score-shape'),
] };
const coveragePin = 'f6be6ad1111b3e859d9966498f62b1dc39f51fdfb75811ae6a785bf1dc765f58';
const receiptsPin = 'ff6fb6bcf83df22c8ce1d491369044ef216626a2a579752ef8f48906c6833c6e';

test('adaptation consolidated: two current passes, one unowned requirement and one superseded receipt', () => {
  const planBytes = encode(coveragePlan);
  const receiptBytes = encode(coverageReceipts);
  assert.deepEqual([sha(planBytes), sha(receiptBytes)], [coveragePin, receiptsPin]);
  assert.deepEqual(reconcileSliceEvidence(planBytes, coveragePin, receiptBytes, receiptsPin), {
    currentPassingSliceIds: ['loader-fixture', 'scorer-fixture'], staleReceiptIds: ['score-superseded'], mismatchedReceiptIds: [],
    coverage: [
      { requirement: 'r-load', slice: 'loader-fixture', owner: 'loader-owner', state: 'covered', receipt: 'load-current' },
      { requirement: 'r-score', slice: 'scorer-fixture', owner: 'scorer-owner', state: 'covered', receipt: 'score-current' },
      { requirement: 'r-control', slice: null, owner: null, state: 'unowned', receipt: null },
    ],
  });
  const withoutCurrent = encode({ schemaVersion: 1, receipts: coverageReceipts.receipts.filter(row => row.id !== 'score-current') });
  const replay = reconcileSliceEvidence(planBytes, coveragePin, withoutCurrent, sha(withoutCurrent));
  assert.deepEqual(replay.currentPassingSliceIds, ['loader-fixture']);
  assert.deepEqual(replay.staleReceiptIds, ['score-superseded']);
  assert.deepEqual(replay.coverage[1], { requirement: 'r-score', slice: 'scorer-fixture', owner: 'scorer-owner', state: 'unverified', receipt: null });
});

test('shared interface original: proposed file signatures, unmapped experiment, exact return conflict', () => {
  assert.equal(sha(encode(interfacePlan)), interfacePin);
  assert.deepEqual(check(interfacePlan, interfacePin), {
    mappings: [{ experiment: 'e-score', kind: 'new-code', slice: 'report', modules: [
      mod('score.mjs', 'score', 'report', 'rows', ['n', 1], ['n', 2]),
      mod('report.mjs', 'consume', 'report', 'scores', ['n', 3], ['n']),
    ] }, { experiment: 'e-control', kind: 'new-code', slice: 'report', modules: [] }],
    slices: [slice('report', unmapped, returnConflict), slice('docs')],
  });
});

test('shared interface consolidated: each defect independently blocks report but not docs', () => {
  assert.deepEqual(check(interfacePlan, interfacePin).slices, [slice('report', unmapped, returnConflict), slice('docs')]);
  const shapeFixed = structuredClone(interfacePlan);
  shapeFixed.modules[1].inputShape = ['n', 2];
  assert.deepEqual(variant(shapeFixed).slices, [slice('report', unmapped), slice('docs')]);
  const mapped = structuredClone(interfacePlan);
  mapped.experiments[1].modules = ['score.mjs#score'];
  assert.deepEqual(variant(mapped).slices, [slice('report', returnConflict), slice('docs')]);
  mapped.modules[1].inputShape = ['n', 2];
  assert.deepEqual(variant(mapped).slices, [slice('report'), slice('docs')]);
});

test('reject invalid references, traversal, duplicate keys and oversized records without loading modules', () => {
  const plan = structuredClone(interfacePlan);
  plan.experiments[1].modules = ['missing.mjs#run'];
  assert.throws(() => variant(plan), /experiment module/);
  plan.modules[0].file = '../score.mjs';
  assert.throws(() => variant(plan), /module signature/);
  const duplicate = Buffer.from('{"schemaVersion":1,"schemaVersion":1}');
  assert.throws(() => checkExperimentInterfacePlan(duplicate, sha(duplicate)), /without duplicate keys/);
  const oversized = Buffer.alloc(16 * 1024 + 1, 32);
  assert.throws(() => checkExperimentInterfacePlan(oversized, sha(oversized)), /16 KiB/);
});
