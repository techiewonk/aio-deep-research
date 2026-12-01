import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkCappedLedger } from '../../../skills/research-experiment-execution/scripts/check-capped-one-factor-result-ledger.mjs';

const asset = new URL('../../../skills/research-experiment-execution/assets/capped-one-factor-result-ledger.md', import.meta.url);
const pins = {
  'capped-plan': '003fd5f273b335c51060f08cfa56c6dd110af9ecc1e95f0d5d787721db356761',
  'capped-baseline': 'e7d87607d5b9555b9a118a86437ef81f7248e6a4d9b5439eacc7ad69326a1aac',
  'capped-attempts': 'd9d430f85fed56dbe17b432896e75cdad6a2587f7e2e9215cd6156b8288ce6bf',
  'capped-receipt': 'bbb11384f7a4ef0ad86010026b0e2045692f28531ac21a613d5410a7f18ba244',
};

function loadFixture() {
  const bytes = readFileSync(asset);
  assert.ok(bytes.length <= 8192, 'Fixture exceeds 8 KiB');
  // Pin each JSON body excluding fence delimiters, normalizing only checkout line endings.
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replaceAll('\r\n', '\n');
  const blocks = [...source.matchAll(/^```json (capped-[a-z]+)\n([\s\S]*?)\n```$/gm)];
  assert.deepEqual(blocks.map(block => block[1]), Object.keys(pins));
  return blocks.map(([, id, body]) => {
    assert.equal(createHash('sha256').update(body).digest('hex'), pins[id], `${id} changed`);
    return JSON.parse(body);
  });
}

const [plan, baseline, captures, receipt] = loadFixture();

test('original acceptance: one-factor rejection and execution error preserve the baseline and stop at two', () => {
  const before = structuredClone(baseline);
  const sealed = Object.freeze({ ...baseline, settings: Object.freeze({ ...baseline.settings }) });
  const result = checkCappedLedger(plan, sealed, captures);
  const changed = Object.keys(sealed.settings).filter(key => sealed.settings[key] !== captures[0].settings[key]);
  assert.deepEqual(changed, [plan.factor]);
  assert.deepEqual(result.decisions.map(row => [row.id, row.execution, row.disposition]), [
    ['trial-a', 'completed', 'rejected'], ['trial-b', 'failed', 'errored'],
  ]);
  assert.deepEqual(sealed, before);
  assert.equal(result.retainedBaselineId, before.id);
  assert.equal(result.attempts, 2);
  assert.equal(result.nextAttempt, 'blocked-at-cap');
  // Extra input is a fabricated record, never a trial execution.
  assert.throws(() => checkCappedLedger(plan, sealed, [...captures, { ...captures[1], id: 'trial-c' }]), /cap exceeded/);
});

test('original acceptance: do not label zero, missing, or additional treatment changes one-factor', () => {
  for (const settings of [baseline.settings, { batchSize: '32', order: 'ascending' },
    { ...captures[0].settings, workload: 'toy-list-v2' }]) {
    assert.throws(() => checkCappedLedger(plan, baseline, [{ ...captures[0], settings }]), /settings|planned factor/);
  }
  assert.throws(() => checkCappedLedger({ ...plan, cap: 3 }, baseline, captures), /two-attempt/);
  assert.throws(() => checkCappedLedger(plan, { ...baseline, id: 'different-baseline' }, captures), /bound to a recorded baseline/);
});

test('consolidated acceptance: evaluator mismatch and execution error both spend the cap without displacing baseline', () => {
  assert.notEqual(captures[0].evaluator, baseline.evaluator);
  assert.equal(captures[1].evaluator, baseline.evaluator);
  const first = checkCappedLedger(plan, baseline, captures.slice(0, 1));
  assert.equal(first.remaining, 1);
  assert.equal(first.nextAttempt, 'not-authorized-by-replay');
  assert.equal(first.decisions[0].reason, 'evaluator-mismatch');
  const result = checkCappedLedger(plan, baseline, captures);
  assert.equal(result.remaining, 0);
  assert.equal(result.status, 'cap-reached');
  assert.deepEqual(result, receipt);
});

test('consolidated acceptance: an evaluator match alone cannot promote a candidate or assess an effect', () => {
  const [a, b] = captures;
  const result = checkCappedLedger(plan, baseline, [{ ...a, evaluator: baseline.evaluator }, b]);
  assert.deepEqual(result.decisions.map(row => [row.disposition, row.outcome]), [
    ['review-required', 'not-assessed'], ['errored', 'not-assessed'],
  ]);
  assert.equal(result.retainedBaselineId, baseline.id);
  assert.equal(result.nextAttempt, 'blocked-at-cap');
  assert.throws(() => checkCappedLedger(plan, baseline, [a, { ...b, error: '' }]), /error record/);
  assert.throws(() => checkCappedLedger(plan, baseline, [a, { ...b, id: a.id }]), /duplicate/);
});
