import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

const sha256 = text => createHash('sha256').update(text, 'utf8').digest('hex');
const input = '[1,3,5]';
const inputPin = 'cfc87d00440d503b95b27223bdd7c42be2f142aba4da12e534f051c68b843b13';
const originalPin = '41fb772f357bab19b6b4e3b8c4d6057b448372290861616cdc283f2b183f5be5';
const candidatePin = 'd847f2333506d2d5a9020854ae1988e34336c40da217d2ddbccdaff22b425963';
const owner = 'toy study maintainer';
const activeStudy = Object.freeze({ id: 'toy-study', version: 'toy-old-v1', outputSha256: originalPin });
const required = Object.freeze({ measure: 'elapsed-time', unit: 'seconds', inputSha256: inputPin });

// Fixed native replay of two toy revisions, not an adapter or migration runner.
function toyRun(unit) {
  const values = JSON.parse(input);
  return JSON.stringify({
    statistics: { count: values.length, mean: values.reduce((sum, n) => sum + n, 0) / values.length },
    metadata: { measure: 'elapsed-time', unit, inputSha256: sha256(input) },
  });
}

const original = toyRun('seconds');
const candidate = toyRun('minutes');

function assess(originalOutput, candidateOutput) {
  const old = JSON.parse(originalOutput);
  const next = JSON.parse(candidateOutput);
  const statisticsMatch = ['count', 'mean'].every(key =>
    Number.isFinite(old.statistics?.[key]) && old.statistics[key] === next.statistics?.[key]);
  // Both runs must meet the declared contract; equal-but-wrong metadata is not parity.
  const metadataFailures = Object.keys(required).filter(key =>
    old.metadata?.[key] !== required[key] || next.metadata?.[key] !== required[key]);
  const originalIntact = sha256(originalOutput) === activeStudy.outputSha256;
  return {
    statisticsMatch,
    metadataFailures,
    originalIntact,
    decision: statisticsMatch && !metadataFailures.length && originalIntact ? 'review-only' : 'hold',
    cutoverExecuted: false,
    activeStudy,
    rollback: { owner, action: 'Keep the original pin; if a later authorized switch fails, restore that pin and verify its output digest.', target: activeStudy, executed: false },
  };
}

test('pinned runs match exact statistics but a changed required unit holds cutover', () => {
  assert.equal(sha256(input), inputPin);
  assert.equal(sha256(original), originalPin);
  assert.equal(sha256(candidate), candidatePin);
  assert.deepEqual(JSON.parse(original).statistics, { count: 3, mean: 3 });
  assert.deepEqual(JSON.parse(candidate).statistics, { count: 3, mean: 3 });
  const receipt = assess(original, candidate);
  assert.equal(receipt.statisticsMatch, true);
  assert.deepEqual(receipt.metadataFailures, ['unit']);
  assert.equal(receipt.decision, 'hold');
  assert.equal(receipt.cutoverExecuted, false);
  assert.deepEqual(receipt.activeStudy, { id: 'toy-study', version: 'toy-old-v1', outputSha256: originalPin });
  assert.equal(receipt.originalIntact, true);
  assert.equal(sha256(original), originalPin);
  assert.equal(sha256(candidate), candidatePin);
  assert.deepEqual(receipt.rollback, {
    owner: 'toy study maintainer',
    action: 'Keep the original pin; if a later authorized switch fails, restore that pin and verify its output digest.',
    target: activeStudy,
    executed: false,
  });
});

test('missing required metadata also holds cutover when statistics match', () => {
  const incomplete = JSON.parse(original);
  delete incomplete.metadata.unit;
  const receipt = assess(original, JSON.stringify(incomplete));
  assert.equal(receipt.statisticsMatch, true);
  assert.deepEqual(receipt.metadataFailures, ['unit']);
  assert.equal(receipt.decision, 'hold');
});

test('exact parity does not authorize cutover or move the active study', () => {
  const receipt = assess(original, original);
  assert.equal(receipt.statisticsMatch, true);
  assert.deepEqual(receipt.metadataFailures, []);
  assert.equal(receipt.decision, 'review-only');
  assert.equal(receipt.cutoverExecuted, false);
  assert.equal(receipt.rollback.executed, false);
  assert.deepEqual(receipt.activeStudy, activeStudy);
});

test('changed original bytes hold even with equivalent parsed values', () => {
  const receipt = assess(`${original}\n`, original);
  assert.equal(receipt.statisticsMatch, true);
  assert.deepEqual(receipt.metadataFailures, []);
  assert.equal(receipt.originalIntact, false);
  assert.equal(receipt.decision, 'hold');
});
