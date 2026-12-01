import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadFixture, replay } from '../../../skills/research-experiment-execution/scripts/check-guardrail-restoration-evidence.mjs';

const bundle = new URL('../../../skills/research-experiment-execution/', import.meta.url);
const asset = new URL('assets/guardrail-restoration-evidence.md', bundle);
const script = fileURLToPath(new URL('scripts/check-guardrail-restoration-evidence.mjs', bundle));
const { plan, record } = loadFixture();

function assertOpen(receipt, restoration) {
  assert.equal(receipt.restoration, restoration);
  assert.equal(receipt.caseStatus, 'open');
  assert.equal(receipt.rollbackExecuted, false);
}

test('original acceptance: bind the actual change, observation and breach to the pinned protocol', () => {
  const receipt = replay(plan, record);
  assert.deepEqual(receipt.interventionWindow, [20, 40]);
  assert.deepEqual(receipt.observationWindow, [25, 35]);
  assert.deepEqual(receipt.restorationWindow, [40, 55]);
  assert.deepEqual(receipt.effectiveChange, { at: 20, from: { workers: 2, retryLimit: 1 }, to: { workers: 4, retryLimit: 1 } });
  assert.deepEqual(receipt.guardrail, { metric: 'overdue-jobs', operator: '>=', threshold: 5 });
  assert.deepEqual(receipt.stop, { decision: 'stop', at: 30, value: 6 });
  assertOpen(replay(plan, { ...record, readback: null, check: null }), 'pending');
  assertOpen(replay(plan, { ...record, check: null }), 'pending');
  assertOpen(receipt, 'evidence-ready-for-review');

  assert.equal(replay(plan, { ...record, observation: { ...record.observation, at: 25, value: 5 } }).stop?.value, 5);
  for (const override of [
    { planId: 'stale-plan' },
    { intervention: { ...record.intervention, effectiveAt: 19 } },
    { intervention: { ...record.intervention, effectiveAt: 40 } },
    { intervention: { ...record.intervention, effectiveAt: 31 } },
    { intervention: { ...record.intervention, settings: plan.baseline } },
    { observation: { ...record.observation, at: 24 } },
    { observation: { ...record.observation, at: 35 } },
    { observation: { ...record.observation, metric: 'wrong-metric' } },
    { observation: { ...record.observation, value: 4 } },
  ]) {
    const invalid = replay(plan, { ...record, ...override });
    assert.equal(invalid.stop, null, JSON.stringify(override));
    assertOpen(invalid, 'not-triggered');
  }
});

test('consolidated acceptance: breach requires both baseline settings and a fresh matching check', () => {
  const { readback, check } = record;
  for (const override of [
    { readback: null, check: null },
    { readback: null },
    { readback: { ...readback, settings: { workers: 2, retryLimit: 2 } } },
    { readback: { ...readback, at: 39 } },
    { check: null },
    { check: { ...check, at: 44 } },
    { check: { ...check, at: 45 } },
    { check: { ...check, at: 55 } },
    { check: { ...check, snapshotId: 'settings-r2' } },
    { check: { ...check, probe: 'other-probe' } },
    { check: { ...check, metric: 'wrong-metric' } },
    { check: { ...check, value: 5 } },
  ]) {
    const receipt = replay(plan, { ...record, ...override });
    assert.equal(receipt.stop?.decision, 'stop', JSON.stringify(override));
    assertOpen(receipt, 'pending');
  }
  assertOpen(replay(plan, record), 'evidence-ready-for-review');
});

test('fixture byte pins reject changed payloads, including semantically identical JSON', () => {
  const original = readFileSync(asset, 'utf8');
  assert.deepEqual(loadFixture(Buffer.from(original.replace(/\r?\n/g, '\r\n'))), { plan, record });
  assert.throws(() => loadFixture(Buffer.from(original.replace('{"id":', '{ "id":'))), /plan digest mismatch/);
  assert.throws(() => loadFixture(Buffer.from(original.replace('"value":6', '"value":5'))), /record digest mismatch/);
  assert.throws(() => loadFixture(Buffer.from(original + '\n```guardrail-record\n{}\n```\n')), /Invalid record block/);
  assert.throws(() => loadFixture(Buffer.from(original.replace('```guardrail-record', '```other-record'))), /Invalid record block/);
  assert.throws(() => loadFixture(Buffer.alloc(16_385)), /bounded fixture/);
});

test('local CLI outputs the three checkpoints without closing the case or executing rollback', () => {
  const receipts = JSON.parse(execFileSync(process.execPath, [script], { encoding: 'utf8' }));
  assert.deepEqual(receipts.map(row => row.checkpoint), ['stop', 'readback', 'fresh-check']);
  assertOpen(receipts[0], 'pending');
  assertOpen(receipts[1], 'pending');
  assertOpen(receipts[2], 'evidence-ready-for-review');
});
