import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder, isDeepStrictEqual } from 'node:util';
import { checkIndependentWorkOrderGates } from '../../research-task-contracts/scripts/check-independent-work-order-gates.mjs';

// This checkout fixture has no command dispatch, external inputs, or configurable units.
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = data => Buffer.from(`${JSON.stringify(data)}\n`);
const decode = bytes => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
const plan = {
  schemaVersion: 1,
  kind: 'two-unit-paired-fixture',
  runnerSha256: sha(readFileSync(new URL(import.meta.url))),
  gateCheckerSha256: sha(readFileSync(new URL('../../research-task-contracts/scripts/check-independent-work-order-gates.mjs', import.meta.url))),
  pairs: [[4, 6], [5, 3], [7, 7]],
  units: ['paired-differences', 'summarize-differences'],
  gate: 'review-differences',
};
const lockBytes = encode(plan);
const lockSha256 = sha(lockBytes);
const unitTwoRevision = sha(encode({ lockSha256, unit: plan.units[1] }));
const actionSha256 = sha(encode({ action: 'summarize-differences', output: 'unit-two.attempt.json' }));

function workspace(root) {
  // The caller supplies a private directory and serializes all access, including review edits.
  if (!lstatSync(root).isDirectory()) throw new Error('Expected a private fixture directory, not a link.');
  return {
    read(name) {
      const path = join(root, name);
      let stat;
      try { stat = lstatSync(path); } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
      if (!stat.isFile() || stat.size > 8192) throw new Error(`Invalid fixture file: ${name}`);
      return readFileSync(path);
    },
    write(name, bytes) {
      writeFileSync(join(root, name), bytes, { flag: 'wx', flush: true });
    },
  };
}

export function lockFixture(root) {
  const files = workspace(root);
  for (const name of ['unit-one.attempt.json', 'unit-one.receipt.json', 'gate.json', 'unit-two.attempt.json', 'inventory.json']) {
    if (files.read(name)) throw new Error('Start the lock in an unused fixture directory.');
  }
  files.write('lock.json', lockBytes);
  return lockSha256;
}

const attempt = (unit, inputs, output) => encode({ schemaVersion: 1, lockSha256, unit, attempt: 1, status: 'completed', inputs, output });
const receipt = bytes => encode({ schemaVersion: 1, lockSha256, unit: plan.units[0], attemptSha256: sha(bytes), status: 'pass' });
const block = reason => ({ status: 'blocked', reason, authenticatedApproval: false });

function gateStatus(bytes, check) {
  if (!bytes) return 'gate-missing';
  try {
    const { reviewKind, ...decision } = decode(bytes);
    const fields = ['actionSha256', 'checks', 'decisionId', 'orderId', 'orderRevisionSha256', 'outcome', 'workflowSha256'];
    if (reviewKind !== 'independent-fixture-review' || !isDeepStrictEqual(Object.keys(decision).sort(), fields)) {
      return 'gate-mismatched';
    }
    const { workOrders: [order] } = checkIndependentWorkOrderGates({
      schemaVersion: 1,
      workflowSha256: lockSha256,
      checks: [{ ...check, scope: 'work-order' }],
      workOrders: [{ orderId: plan.units[1], revisionSha256: unitTwoRevision, actionSha256, checkIds: [check.checkId] }],
      receipts: [{ ...check, status: 'pass' }],
      releaseDecisions: [decision],
    }, [check.toolId]);
    if (order.decisionState === 'approval-bound') return null;
    return order.decisionState === 'denial-recorded' ? 'gate-denied' : 'gate-mismatched';
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof TypeError)) throw error;
    return 'gate-mismatched';
  }
}

export function advanceFixture(root) {
  const files = workspace(root);
  if (!files.read('lock.json')?.equals(lockBytes)) return block('lock-missing-or-mismatched');
  const first = files.read('unit-one.attempt.json');
  const observedReceipt = files.read('unit-one.receipt.json');
  const gate = files.read('gate.json');
  const second = files.read('unit-two.attempt.json');
  const inventory = files.read('inventory.json');
  if (!first) {
    if (observedReceipt || gate || second || inventory) return block('orphan-record');
    const differences = plan.pairs.map(([baseline, candidate]) => candidate - baseline);
    const bytes = attempt(plan.units[0], {}, { differences });
    files.write('unit-one.attempt.json', bytes);
    files.write('unit-one.receipt.json', receipt(bytes));
    return { status: 'executed', unit: plan.units[0], next: 'review-required', authenticatedApproval: false };
  }
  // Verify against the known fixed fixture output, not by rerunning unit one.
  if (!first.equals(attempt(plan.units[0], {}, { differences: [2, -2, 0] }))) return block('unit-one-attempt-mismatched');
  if (!observedReceipt) return block('receipt-missing');
  if (!observedReceipt.equals(receipt(first))) return block('receipt-mismatched');
  const check = {
    checkId: plan.gate, toolId: 'fixture-receipt-check', revisionSha256: unitTwoRevision,
    evidenceSha256: sha(observedReceipt),
  };
  const blocked = gateStatus(gate, check);
  if (blocked) return block(blocked);

  const inputs = { attemptSha256: sha(first), receiptSha256: sha(observedReceipt), gateSha256: sha(gate) };
  let verifiedSecond = second;
  if (!second) {
    if (inventory) return block('orphan-inventory');
    const { output: { differences } } = decode(first);
    const total = differences.reduce((sum, value) => sum + value, 0);
    verifiedSecond = attempt(plan.units[1], inputs, { count: differences.length, total, mean: total / differences.length });
    files.write('unit-two.attempt.json', verifiedSecond);
  }
  if (!verifiedSecond.equals(attempt(plan.units[1], inputs, { count: 3, total: 0, mean: 0 }))) return block('unit-two-attempt-mismatched');
  const artifact = (name, bytes) => ({ name, sha256: sha(bytes) });
  const report = {
    schemaVersion: 1, lockSha256, authenticatedApproval: false,
    attempts: [artifact('unit-one.attempt.json', first), artifact('unit-two.attempt.json', verifiedSecond)],
    records: [artifact('lock.json', lockBytes), artifact('unit-one.receipt.json', observedReceipt), artifact('gate.json', gate)],
  };
  const reportBytes = encode(report);
  if (inventory && !inventory.equals(reportBytes)) return block('inventory-mismatched');
  if (!inventory) files.write('inventory.json', reportBytes);
  return { status: 'complete', executed: second ? null : plan.units[1], inventorySha256: sha(reportBytes), authenticatedApproval: false };
}
