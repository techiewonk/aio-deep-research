import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-instrument-design/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-measurement.mjs', skill));
const fixture = readFileSync(new URL('fixtures/synthetic-two-path.json', skill));
const fresh = () => JSON.parse(fixture);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function run(input = fixture) {
  const result = spawnSync(process.execPath, [checker], { input, encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
}

function assertInvalid(input, message) {
  const result = run(input);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

test('a skipped item counted in the base denominator blocks the R21 handoff; the corrected fixture binds the plan', () => {
  const wrong = fresh();
  wrong.cases[0].recordedScore.denominator = 3;
  const wrongBytes = JSON.stringify(wrong);
  const failed = run(wrongBytes);
  assert.equal(failed.status, 1, failed.stderr);
  const blocked = JSON.parse(failed.stdout);
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.handoff, null);
  assert.equal(blocked.fixtureSha256, sha(wrongBytes));
  assert.deepEqual(blocked.blockers, [{ path: 'base', field: 'denominator', recorded: 3, computed: 2 }]);

  const corrected = run();
  assert.equal(corrected.status, 0, corrected.stderr);
  const receipt = JSON.parse(corrected.stdout);
  assert.equal(receipt.status, 'measurement-check-passed');
  assert.deepEqual(receipt.blockers, []);
  assert.deepEqual(receipt.checks.map(({ path, applicableItemIds, computedScore }) => [path, applicableItemIds, computedScore]), [
    ['base', ['shape', 'count'], { numerator: 1, denominator: 2 }],
    ['extended', ['shape', 'count', 'match'], { numerator: 2, denominator: 3 }],
  ]);
  assert.equal(receipt.fixtureSha256, sha(fixture));
  assert.deepEqual(receipt.handoff, {
    reviewPhase: 'R21', instrumentId: 'shape-card-check', instrumentRevision: '1.0.0',
    plannedScore: { id: 'shape-card-proportion-correct', rule: 'correct-over-applicable' },
  });
  assert.match(receipt.limits, /No psychometric validity, pilot readiness, or approval/);
});

test('recomputes the numerator independently of the denominator and reports revised handoff identifiers', () => {
  const changed = fresh();
  changed.instrument.revision = '1.1.0';
  changed.plannedScore.id = 'revised-proportion';
  changed.cases[0].answers.count = false;
  const stale = run(JSON.stringify(changed));
  assert.equal(stale.status, 1, stale.stderr);
  assert.deepEqual(JSON.parse(stale.stdout).blockers, [{ path: 'base', field: 'numerator', recorded: 1, computed: 2 }]);
  changed.cases[0].recordedScore.numerator = 2;
  const result = run(JSON.stringify(changed));
  assert.equal(result.status, 0, result.stderr);
  const { handoff } = JSON.parse(result.stdout);
  assert.equal(handoff.instrumentRevision, '1.1.0');
  assert.equal(handoff.plannedScore.id, 'revised-proportion');
});

test('rejects missing applicable and present skipped answers, and duplicate item or path decisions', () => {
  const missing = fresh();
  delete missing.cases[0].answers.count;
  assertInvalid(JSON.stringify(missing), /exactly one Boolean for each applicable item/);
  const extra = fresh();
  extra.cases[0].answers.match = false;
  assertInvalid(JSON.stringify(extra), /none for skipped items/);
  const duplicateItem = fresh();
  duplicateItem.instrument.items.push(duplicateItem.instrument.items[0]);
  assertInvalid(JSON.stringify(duplicateItem), /Duplicate item ID/);
  const duplicatePath = fresh();
  duplicatePath.cases[1] = duplicatePath.cases[0];
  assertInvalid(JSON.stringify(duplicatePath), /Duplicate path case/);
});

test('rejects ordinary and escaped duplicate JSON decision keys before producing a receipt', () => {
  const text = fixture.toString('utf8');
  assertInvalid(text.replace('"denominator": 2', '"denominator": 3, "denominator": 2'), /Duplicate JSON decision key/);
  assertInvalid(text.replace('"shape": true', '"sh\\u0061pe": false, "shape": true'), /Duplicate JSON decision key/);
});

test('rejects oversized fixtures and invalid UTF-8', () => {
  assertInvalid(Buffer.alloc(64 * 1024 + 1, 32), /exceeds 64 KiB/);
  assertInvalid(Buffer.from([0xff]), /valid UTF-8 JSON/);
});
