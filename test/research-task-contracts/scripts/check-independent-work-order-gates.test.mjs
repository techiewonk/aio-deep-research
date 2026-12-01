import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { checkIndependentWorkOrderGates } from '../../../skills/research-task-contracts/scripts/check-independent-work-order-gates.mjs';

const selected = Object.freeze(['node-crypto']);
const digest = text => createHash('sha256').update(text, 'utf8').digest('hex');
function fixture() {
  const workflowSha256 = '774d094ecd868c240f2a79479029454457cce6603ce9a5b912a69779284e887b';
  const inventory = {
    checkId: 'inventory', toolId: 'node-crypto',
    revisionSha256: 'c583933477c4308478abf5ec5d68c08714eda0c90865b297947150a0520777ba',
    evidenceSha256: 'bc3075bb873864ef9c80de6b2659832a42d8303df899b414e0fc2fbdfb7e0bee',
  };
  const manifest = {
    checkId: 'manifest', toolId: 'node-crypto',
    revisionSha256: 'd390311521ceaf43d1262297a865a6caf843ca912c528d5654abf92d3cb1d9ee',
    evidenceSha256: 'f016b9f6effe8804eee603ef14165780f45e228ec2db090d7d35651603463deb',
  };
  const labels = {
    checkId: 'labels', toolId: 'node-crypto',
    revisionSha256: '7eabb3ed7948b77895d04f7833da5c320c5937a1dffc489e851dfaa5fba02a94',
    evidenceSha256: 'aad58352268ae5b0766dec1cbcf3b58eed9aa3ad97f2dcf7266af5acd60c3b99',
  };
  const orderA = {
    orderId: 'order-a', checkIds: ['inventory'],
    revisionSha256: '3890ebd6a94f368c8c73125737dff39387f02be41e90c1458a34bd9db0180dd9',
    actionSha256: '7fbdf038b2d426a6569cdcdbd4fec802a1a3d1aed52dcca59baca698f23ee07c',
  };
  const orderB = {
    orderId: 'order-b', checkIds: ['manifest'],
    revisionSha256: '4281a6b17d269aaa2d8841bc3ec7e0167ea3947d6bc337fc95dd67bb14eceea4',
    actionSha256: '3c502a812956a260f9bb6b705ec89cdce09c57ea59c8018721eaee6278ada118',
  };
  function observe(pin, bytes) {
    const evidenceSha256 = digest(bytes);
    return { ...pin, evidenceSha256, status: evidenceSha256 === pin.evidenceSha256 ? 'pass' : 'fail' };
  }
  return {
    schemaVersion: 1, workflowSha256, workOrders: [orderA, orderB],
    checks: [{ ...inventory, scope: 'work-order' }, { ...manifest, scope: 'work-order' },
      { ...labels, scope: 'independent' }],
    receipts: [observe(inventory, 'toy inventory: 2'), observe(manifest, 'toy manifest: 3')],
    releaseDecisions: [{ decisionId: 'decision-one', orderId: orderA.orderId, outcome: 'approved',
      workflowSha256, orderRevisionSha256: orderA.revisionSha256, actionSha256: orderA.actionSha256,
      checks: [{ ...inventory }] }],
  };
}
const evaluate = plan => checkIndependentWorkOrderGates(plan, selected);

function assertUnaffected(report) {
  assert.deepEqual(report.workOrders[1], {
    orderId: 'order-b', decisionState: 'awaiting-decision', boundDecisionId: null,
    checkStates: [{ checkId: 'manifest', status: 'pass' }],
  });
  assert.deepEqual(report.independentChecks, [{ checkId: 'labels', toolId: 'node-crypto', state: 'eligible' }]);
}

test('binds one declared approval without clearing the second order or blocking an independent check', () => {
  const plan = fixture();
  const before = structuredClone(plan);
  const report = evaluate(plan);
  assert.deepEqual(report.workOrders[0], {
    orderId: 'order-a', decisionState: 'approval-bound', boundDecisionId: 'decision-one',
    checkStates: [{ checkId: 'inventory', status: 'pass' }],
  });
  assertUnaffected(report);
  assert.deepEqual(plan, before);
});

for (const [name, drift] of [
  ['workflow revision', p => { p.workflowSha256 = digest('toy-workflow-v2'); }],
  ['work order revision', p => { p.workOrders[0].revisionSha256 = digest('order-a-v2'); }],
  ['release action scope', p => { p.workOrders[0].actionSha256 = digest('different-action'); }],
  ['check revision', p => { p.checks[0].revisionSha256 = digest('check-a-v2'); }],
  ['check evidence pin', p => { p.checks[0].evidenceSha256 = digest('other evidence'); }],
  ['substituted check', p => { p.releaseDecisions[0].checks = [p.checks[1]]; }],
  ['extra check', p => { p.releaseDecisions[0].checks.push(p.checks[2]); }],
]) {
  test(`does not reuse approval after ${name} drift`, () => {
    const plan = fixture();
    drift(plan);
    const report = evaluate(plan);
    assert.equal(report.workOrders[0].decisionState, 'stale-decision');
    assert.equal(report.workOrders[0].boundDecisionId, null);
    assertUnaffected(report);
  });
}

for (const status of ['missing', 'fail', 'stale']) {
  test(`an exact declaration does not satisfy a ${status} check receipt`, () => {
    const plan = fixture();
    if (status === 'missing') plan.receipts.shift();
    if (status === 'fail') plan.receipts[0].status = 'fail';
    if (status === 'stale') plan.receipts[0].evidenceSha256 = digest('other receipt');
    const report = evaluate(plan);
    assert.equal(report.workOrders[0].decisionState, 'checks-not-satisfied');
    assert.deepEqual(report.workOrders[0].checkStates, [{ checkId: 'inventory', status }]);
    assertUnaffected(report);
  });
}

test('a recorded denial is distinct from missing approval', () => {
  const plan = fixture();
  plan.releaseDecisions[0].outcome = 'denied';
  const report = evaluate(plan);
  assert.equal(report.workOrders[0].decisionState, 'denial-recorded');
  assertUnaffected(report);
});

test('rejects attempts to assign an independent check to a work order', () => {
  const plan = fixture();
  plan.workOrders[1].checkIds.push('labels');
  assert.throws(() => evaluate(plan), /Invalid or duplicate work order/);
});

test('rejects a check tool that was not separately selected', () => {
  const plan = fixture();
  plan.checks[2].toolId = 'unselected-tool';
  assert.throws(() => evaluate(plan), /Invalid or duplicate check/);
});

test('binds a complete set of checks in any order but rejects a partial set', () => {
  const plan = fixture();
  const additional = { ...plan.checks[0], checkId: 'inventory-count' };
  plan.checks.push(additional);
  plan.workOrders[0].checkIds.push(additional.checkId);
  plan.receipts.push({ ...plan.receipts[0], checkId: additional.checkId });
  assert.equal(evaluate(plan).workOrders[0].decisionState, 'stale-decision');
  plan.releaseDecisions[0].checks.unshift(additional);
  const report = evaluate(plan);
  assert.equal(report.workOrders[0].decisionState, 'approval-bound');
  assert.deepEqual(report.workOrders[0].checkStates, [
    { checkId: 'inventory', status: 'pass' }, { checkId: 'inventory-count', status: 'pass' },
  ]);
  assertUnaffected(report);
});

test('rejects duplicate decision-check pins even when all hashes match', () => {
  const plan = fixture();
  const pins = plan.releaseDecisions[0].checks;
  pins.push({ ...pins[0] });
  assert.throws(() => evaluate(plan), /Invalid or duplicate decision check pin/);
});
