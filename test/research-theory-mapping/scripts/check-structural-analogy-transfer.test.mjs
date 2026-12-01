import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessTransfer } from '../../../skills/research-theory-mapping/scripts/check-structural-analogy-transfer.mjs';
import * as legacy from '../../../skills/research-theory-mapping/scripts/check-structural-analogy-transfer.mjs';

test('the released import path exposes exactly the canonical transfer function', () => {
  assert.deepEqual({ ...legacy }, { assessTransfer });
});

const edge = (from, to, kind = 'handoff', invariant = 'independent-capacity') => ({ from, to, kind, invariant });
const space = (name, overrides = {}) => ({
  roles: ['queue', 'desk'],
  goals: [`${name}: record a token handoff`],
  constraints: { timing: 'same-round' },
  dynamics: [`${name}: move one labeled token`],
  projectionCandidates: [`${name}: handoff rule`],
  relations: [edge('queue', 'desk')],
  omittedFeatures: ['token color'],
  ...overrides,
});
const toy = (overrides = {}) => ({
  version: 1, regime: 'single round',
  source: space('source'), target: space('target'),
  correspondence: { queue: 'queue', desk: 'desk' },
  ...overrides,
});

function reversedCase(fragment, unit) {
  test(`${fragment} U${unit} consolidated: same role names do not preserve a reversed edge`, () => {
    const reversed = edge('desk', 'queue');
    const report = assessTransfer(toy({ target: space('target', { relations: [reversed] }) }));
    assert.deepEqual(report.source.roles, report.target.roles);
    assert.deepEqual(report.structure.relations, [{
      required: edge('queue', 'desk'), expected: edge('queue', 'desk'),
      targetRelations: [reversed], status: 'direction-invariant-mismatch',
    }]);
    assert.equal(report.functionalTransfer, 'blocked');
  });
}

test('F1 U1 original: a structural match in only one regime bounds a proposed prediction', () => {
  const mechanismLimits = 'Same-round handoff requires the receiving desk to accept tokens before the round closes.';
  const contrast = {
    condition: 'Desk closes before the round ends; keep arrivals fixed', observable: 'Handoff round',
    transferPrediction: 'arrival round', rivalPrediction: 'next round', invalidatingOutcome: 'next round',
  };
  const aligned = assessTransfer(toy({ mechanismLimits, contrast }));
  const delayed = assessTransfer(toy({
    regime: 'desk closes early', mechanismLimits, contrast,
    target: space('target', { constraints: { timing: 'next-round' } }),
  }));
  assert.equal(aligned.structure.relations[0].status, 'preserved');
  assert.equal(aligned.structure.constraints[0].status, 'preserved');
  assert.equal(aligned.functionalTransfer, 'unverified');
  assert.equal(delayed.structure.constraints[0].status, 'mismatch');
  assert.equal(delayed.functionalTransfer, 'blocked');
  for (const report of [aligned, delayed]) {
    assert.equal(report.mechanismLimits, mechanismLimits);
    assert.deepEqual(report.contrast, { ...contrast, status: 'unperformed' });
    assert.equal(report.observationStatus, 'open');
  }
});
reversedCase('F1', 1);

test('F1 U2 original: separate inventories expose a timing incompatibility', () => {
  const source = space('source');
  const target = space('target', { constraints: { timing: 'next-round' } });
  const report = assessTransfer(toy({ source, target }));
  assert.deepEqual(report.source, source);
  assert.deepEqual(report.target, target);
  assert.deepEqual(report.structure.constraints, [{ key: 'timing', expected: 'same-round', actual: 'next-round', status: 'mismatch' }]);
  assert.equal(report.functionalTransfer, 'blocked');
  assert.equal(assessTransfer(toy({ target: space('target', { constraints: {} }) })).functionalTransfer, 'open');
});
reversedCase('F1', 2);

test('F1 U3 original: shared capacity leaves the independent-channel relation unmatched', () => {
  const shared = edge('queue', 'desk', 'handoff', 'shared-capacity');
  const report = assessTransfer(toy({ target: space('target', { relations: [shared] }) }));
  assert.deepEqual(report.structure.relations, [{
    required: edge('queue', 'desk'), expected: edge('queue', 'desk'),
    targetRelations: [shared], status: 'relation-invariant-mismatch',
  }]);
  assert.equal(report.functionalTransfer, 'blocked');
});
reversedCase('F1', 3);

test('F1 U4 original: unavailable calibration data blocks a candidate method without outreach', () => {
  const competingAnalogue = 'Calibration-free rank comparison';
  const nextFitTest = 'Compare rankings against a hand-built synthetic reference table.';
  const proposal = toy({ requirements: ['paired reference records'], competingAnalogue, nextFitTest });
  const report = assessTransfer({ ...proposal, capabilities: { 'paired reference records': false } });
  assert.deepEqual(report.capabilityChecks, [{ key: 'paired reference records', status: 'unavailable' }]);
  assert.equal(report.functionalTransfer, 'blocked');
  assert.equal(report.competingAnalogue, competingAnalogue);
  assert.deepEqual(report.fitTest, { proposal: nextFitTest, status: 'unperformed' });
  assert.equal(report.observationStatus, 'open');
  const unknown = assessTransfer(proposal);
  assert.equal(unknown.capabilityChecks[0].status, 'open');
  assert.equal(unknown.functionalTransfer, 'open');
});
reversedCase('F1', 4);

test('F2 U1 original: shared draw origins reject unadjusted sampling transfer', () => {
  const draws = [
    { id: 'row-1', origin: 'draw-a', value: 2 }, { id: 'row-2', origin: 'draw-a', value: 2 },
    { id: 'row-3', origin: 'draw-b', value: 7 }, { id: 'row-4', origin: 'draw-b', value: 7 },
  ];
  const source = space('source', { constraints: { sampling: 'independent-draws' } });
  const target = space('target', { draws });
  const nextFitTest = 'Evaluate an adjusted design that counts each draw origin once.';
  const report = assessTransfer(toy({ source, target, nextFitTest }));
  assert.deepEqual(report.target.draws, draws);
  assert.deepEqual(report.structure.constraints, [{
    key: 'sampling', expected: 'independent-draws', actual: 'shared-draw-origin', status: 'mismatch',
    reusedOrigins: [{ origin: 'draw-a', ids: ['row-1', 'row-2'] }, { origin: 'draw-b', ids: ['row-3', 'row-4'] }],
  }]);
  assert.equal(report.functionalTransfer, 'blocked');
  assert.deepEqual(report.fitTest, { proposal: nextFitTest, status: 'unperformed' });
  const distinct = draws.map(draw => ({ ...draw, origin: draw.id }));
  const unknown = assessTransfer(toy({ source, target: space('target', { draws: distinct }) }));
  assert.equal(unknown.structure.constraints[0].status, 'open');
  assert.equal(unknown.functionalTransfer, 'open');
});
reversedCase('F2', 1);

test('F2 U2 original: prefer the different-name mapping and retain the failed same-name candidate', () => {
  const renamed = { queue: 'inbox', desk: 'counter' };
  const target = space('target', {
    roles: ['queue', 'desk', 'inbox', 'counter'],
    relations: [edge('desk', 'queue'), edge('inbox', 'counter')],
  });
  const report = assessTransfer(toy({ target, alternatives: [renamed] }));
  assert.equal(report.selection, 'selected');
  assert.deepEqual(report.structure.correspondence, renamed);
  assert.deepEqual(report.candidates.map(candidate => candidate.relations[0].status), ['direction-invariant-mismatch', 'preserved']);
  assert.equal(report.functionalTransfer, 'unverified');
});
reversedCase('F2', 2);

test('F2 U3 original: keep a partial analogy but block a known missing interface', () => {
  const confirmation = edge('desk', 'queue', 'receipt', 'same-token');
  const handoff = edge('queue', 'desk');
  const source = space('source', { relations: [handoff, confirmation] });
  const target = space('target', { relationInventoryComplete: true });
  const report = assessTransfer(toy({ source, target }));
  assert.deepEqual(report.structure.correspondence, { queue: 'queue', desk: 'desk' });
  assert.deepEqual(report.structure.relations, [
    { required: handoff, expected: handoff, targetRelations: [handoff], status: 'preserved' },
    { required: confirmation, expected: confirmation, targetRelations: [], status: 'target-relation-missing' },
  ]);
  assert.equal(report.functionalTransfer, 'blocked');
  const incomplete = assessTransfer(toy({ source, target: space('target') }));
  assert.equal(incomplete.structure.relations[1].status, 'target-relation-not-listed');
  assert.equal(incomplete.functionalTransfer, 'open');
});
reversedCase('F2', 3);

test('F2 U4 original: network abstraction records the orientation invariant and intentional omissions', () => {
  const forward = edge('queue', 'desk', 'handoff', 'one-way');
  const backward = edge('desk', 'queue', 'handoff', 'one-way');
  const source = space('source', { relations: [forward], omittedFeatures: ['node styling'] });
  const target = space('target', { relations: [backward], omittedFeatures: ['edge styling'] });
  const report = assessTransfer(toy({ source, target }));
  assert.deepEqual(report.source.roles, report.target.roles);
  assert.deepEqual(report.source.omittedFeatures, ['node styling']);
  assert.deepEqual(report.target.omittedFeatures, ['edge styling']);
  assert.deepEqual(report.structure.relations, [{
    required: forward, expected: forward, targetRelations: [backward], status: 'direction-invariant-mismatch',
  }]);
  assert.equal(report.functionalTransfer, 'blocked');
});
reversedCase('F2', 4);

test('F2 guard: multiple compatible mappings remain ambiguous', () => {
  const target = space('target', {
    roles: ['queue', 'desk', 'inbox', 'counter'],
    relations: [edge('queue', 'desk'), edge('inbox', 'counter')],
  });
  const report = assessTransfer(toy({ target, alternatives: [{ queue: 'inbox', desk: 'counter' }] }));
  assert.equal(report.selection, 'ambiguous');
  assert.deepEqual(report.candidates.map(candidate => candidate.status), ['compatible', 'compatible']);
  assert.equal(report.functionalTransfer, 'open');
});
