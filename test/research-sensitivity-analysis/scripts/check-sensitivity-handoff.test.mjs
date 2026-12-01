import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const bundle = new URL('../../../skills/research-sensitivity-analysis/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-sensitivity-handoff.mjs', bundle));
const fixture = readFileSync(new URL('assets/synthetic-sensitivity-handoff.json', bundle));
const record = () => JSON.parse(fixture);
const digest = input => createHash('sha256').update(input).digest('hex');
const run = input => {
  const execution = spawnSync(process.execPath, [checker], { input, encoding: 'utf8' });
  assert.ifError(execution.error);
  return execution;
};
function receipt(input, exitCode) {
  const execution = run(input);
  assert.equal(execution.status, exitCode, execution.stderr);
  assert.equal(execution.stderr, '');
  const output = JSON.parse(execution.stdout);
  assert.equal(output.inputSha256, digest(input));
  return output;
}

test('exploratory reversal reopens only the exact linked claim and preserves the primary', () => {
  const item = record();
  const reversed = receipt(fixture, 1);
  const originalPrimary = { ...item.primary, role: 'predeclared-primary' };
  assert.deepEqual(reversed.primary, originalPrimary);
  assert.deepEqual(reversed.exploratory, { ...item.exploratory, role: 'exploratory-alternative' });
  assert.deepEqual(reversed.declaration, item.declaration);
  assert.deepEqual(reversed.linkedClaim, item.claim);
  assert.deepEqual(reversed.directions, { primary: 'positive', exploratory: 'negative' });
  assert.equal(reversed.status, 'direction-changed');
  assert.deepEqual(reversed.reopen, [item.claim.ref]);
  assert.equal(reversed.evidence, 'supplied-records-only');
  assert.equal(reversed.permission, 'not-assessed');

  item.exploratory.ref = { id: 'cart-sorting-event-windows', sha256: '8'.repeat(64) };
  item.exploratory.specification = 'special-event-windows-only';
  item.exploratory.deviation = { assumption: 'Include only special-event windows.', reason: 'Check direction for events.' };
  item.exploratory.estimate = '7';
  const aligned = receipt(JSON.stringify(item), 0);
  assert.deepEqual(aligned.primary, originalPrimary);
  assert.equal(aligned.status, 'direction-unchanged');
  assert.deepEqual(aligned.reopen, []);
  assert.match(aligned.limits, /No permission, specification choice, or claim validity is inferred/);
});

test('incompatible contexts or stale links do not yield a direction or reopen target', () => {
  for (const [modify, issue] of [
    [x => { x.exploratory.context.metricId = 'total-items'; }, 'exploratory-metricId-mismatch'],
    [x => { x.exploratory.context.unit = 'items-per-hour'; }, 'exploratory-unit-mismatch'],
    [x => { x.exploratory.context.metricRevision = 'a'.repeat(64); }, 'exploratory-metricRevision-mismatch'],
    [x => { x.exploratory.context.datasetSha256 = 'a'.repeat(64); }, 'exploratory-datasetSha256-mismatch'],
    [x => { x.primary.context.evaluationSha256 = 'a'.repeat(64); }, 'primary-evaluationSha256-mismatch'],
    [x => { x.exploratory.declaration.sha256 = 'a'.repeat(64); }, 'exploratory-declaration-mismatch'],
    [x => { x.claim.declaration.sha256 = 'a'.repeat(64); }, 'claim-declaration-mismatch'],
    [x => { x.claim.primaryResult.sha256 = 'a'.repeat(64); }, 'claim-primary-result-mismatch'],
    [x => { x.primary.specification = 'a-new-specification'; }, 'primary-specification-mismatch'],
  ]) {
    const item = record();
    modify(item);
    const result = receipt(JSON.stringify(item), 1);
    assert.equal(result.status, 'incomparable', issue);
    assert.deepEqual(result.reasons, [issue]);
    assert.deepEqual(result.reopen, []);
    assert.equal(Object.hasOwn(result, 'directions'), false);
  }
});

test('signed zero is distinct from a positive estimate', () => {
  const item = record();
  item.exploratory.estimate = '-0.00';
  const result = receipt(JSON.stringify(item), 1);
  assert.equal(result.status, 'direction-changed');
  assert.equal(result.directions.exploratory, 'zero');
  assert.deepEqual(result.reopen, [item.claim.ref]);
});

test('rejects nested duplicate member names including escape aliases and malformed inputs', () => {
  const source = fixture.toString('utf8');
  for (const input of [
    source.replace('"estimate": "-3"', '"estimate": "3", "estimate": "-3"'),
    source.replace('"estimate": "-3"', '"est\\u0069mate": "3", "estimate": "-3"'),
  ]) {
    const result = run(input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Duplicate JSON object key/);
  }
  for (const input of [
    Buffer.concat([fixture, Buffer.from([0xff])]),
    `${' '.repeat(64 * 1024)}${source}`,
    source.replace('"estimate": "-3"', '"estimate": -3'),
  ]) {
    const result = run(input);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.notEqual(result.stderr, '');
  }
});
