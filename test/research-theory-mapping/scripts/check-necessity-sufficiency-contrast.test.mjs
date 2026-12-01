import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { assessContrast } from '../../../skills/research-theory-mapping/scripts/check-necessity-sufficiency-contrast.mjs';

const checker = fileURLToPath(new URL(
  '../../../skills/research-theory-mapping/scripts/check-necessity-sufficiency-contrast.mjs', import.meta.url,
));
const report = JSON.parse(execFileSync(process.execPath, [checker], { encoding: 'utf8' }));

test('original acceptance: removal and isolated addition answer different questions', () => {
  assert.deepEqual(report.removal, {
    kind: 'removal', from: '110', to: '010', changed: ['A'], heldFixed: ['B', 'C'],
    before: true, after: false, judgment: 'yes', reason: 'controlled-contrast',
  });
  assert.deepEqual(report.isolatedAddition, {
    kind: 'isolated-addition', from: '000', to: '100', changed: ['A'], heldFixed: ['B', 'C'],
    before: false, after: false, judgment: 'no', reason: 'controlled-contrast',
  });
});

test('original acceptance: changing the override invalidates the selected contrast', () => {
  assert.deepEqual(report.confoundedRemoval, {
    kind: 'removal', from: '110', to: '011', changed: ['A', 'C'], heldFixed: ['B'],
    before: true, after: true, judgment: 'unknown', reason: 'non-focal-factor-changed',
  });
  assert.deepEqual(report.confoundedAddition, {
    kind: 'isolated-addition', from: '000', to: '101', changed: ['A', 'C'], heldFixed: ['B'],
    before: false, after: true, judgment: 'unknown', reason: 'non-focal-factor-changed',
  });
  assert.deepEqual(report.flip.minimalFlip, ['A', 'B']);
});

test('consolidated acceptance: separate records preserve uncertainty and exhaust lower orders', () => {
  assert.ok(Object.hasOwn(report, 'removal'));
  assert.ok(Object.hasOwn(report, 'isolatedAddition'));
  assert.equal(report.confoundedRemoval.judgment, 'unknown');
  assert.equal(report.confoundedAddition.judgment, 'unknown');
  assert.deepEqual(report.flip, {
    baseline: '000', heldFixed: { C: '0' },
    cases: [
      { toggled: [], state: '000', outcome: false },
      { toggled: ['A'], state: '100', outcome: false },
      { toggled: ['B'], state: '010', outcome: false },
      { toggled: ['A', 'B'], state: '110', outcome: true },
    ],
    minimalFlip: ['A', 'B'],
  });
});

test('contrast guard: any non-focal change, wrong direction, or wrong baseline is unknown', () => {
  const fixtures = [
    ['isolated-addition', '000', '110', 'non-focal-factor-changed'],
    ['isolated-addition', '010', '110', 'not-a-valid-baseline-or-intervention'],
    ['isolated-addition', '001', '101', 'not-a-valid-baseline-or-intervention'],
    ['removal', '100', '000', 'not-a-valid-baseline-or-intervention'],
    ['removal', '010', '110', 'not-a-valid-baseline-or-intervention'],
  ];
  for (const [kind, from, to, reason] of fixtures) {
    const result = assessContrast({ kind, from, to });
    assert.equal(result.judgment, 'unknown', `${kind} ${from} -> ${to}`);
    assert.equal(result.reason, reason);
  }
  assert.equal(assessContrast({ kind: 'removal', from: '111', to: '011' }).judgment, 'no');
  assert.throws(() => assessContrast({ kind: 'removal', from: '110\n', to: '010' }), TypeError);
});
