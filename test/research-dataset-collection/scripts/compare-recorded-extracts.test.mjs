import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/compare-recorded-extracts.mjs', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const seed = () => {
  const left = {
    id: 'toy-register', revision: 'toy-v1', retrievedOn: '2025-03-05',
    coverageStatus: 'coverage-recorded', coverageInputSha256: hash('synthetic coverage input A'),
    observedFrom: '2025-01-01', observedThrough: '2025-01-31', unit: 'event-count', grain: 'toy-district/month',
    field: { id: 'arrivals', kind: 'observed', locator: '/registry/0/arrivals' },
  };
  const right = {
    ...left, id: 'toy-model', revision: 'toy-v2', retrievedOn: '2025-04-09',
    coverageInputSha256: hash('synthetic coverage input B'),
    field: { id: 'arrivals', kind: 'estimated', locator: '/model/0/arrivals', method: 'synthetic-panel-v2' },
  };
  return { kind: 'recorded-extract-summary-pair', schemaVersion: 1, left, right };
};
const run = input => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });

function receipt(input, status, issues) {
  const bytes = typeof input === 'string' ? input : JSON.stringify(input);
  const result = run(bytes);
  assert.ifError(result.error);
  assert.equal(result.stderr, '');
  assert.equal(result.status, status);
  const output = JSON.parse(result.stdout);
  assert.equal(output.inputSha256, hash(bytes));
  assert.equal(output.status, status === 0 ? 'compatible-as-recorded' : 'comparison-withheld');
  assert.deepEqual(output.issues, issues);
  return output;
}

test('matching observed summaries retain their independent retrieval dates and exact input digest', () => {
  const pair = seed();
  pair.right.field = { ...pair.left.field, locator: '/revision/1/arrivals' };
  const input = `\n${JSON.stringify(pair, null, 2).replaceAll('\n', '\r\n')}\n`;
  const output = receipt(input, 0, []);
  assert.deepEqual(output.left, pair.left);
  assert.deepEqual(output.right, pair.right);
  assert.notEqual(output.inputSha256, hash(JSON.stringify(pair)));
});

test('overlapping but unequal windows and a mixed evidence pair stay separate', () => {
  const pair = seed();
  pair.right.observedFrom = '2025-01-02';
  const output = receipt(pair, 1, ['observation-window-mismatch', 'evidence-class-mismatch']);
  assert.deepEqual(output.left, pair.left);
  assert.deepEqual(output.right, pair.right);
});

test('matching windows do not make a source observation and an estimate comparable', () => {
  receipt(seed(), 1, ['evidence-class-mismatch']);
});

test('same-class estimates keep both method labels without establishing method equivalence', () => {
  const pair = seed();
  pair.left.field = { ...pair.left.field, kind: 'estimated', method: 'synthetic-panel-v1' };
  const output = receipt(pair, 0, []);
  assert.deepEqual(output.left.field, pair.left.field);
  assert.deepEqual(output.right.field, pair.right.field);
});

test('field, unit and grain mismatches each block an otherwise matching pair', () => {
  for (const key of ['field', 'unit', 'grain']) {
    const pair = seed();
    pair.right.field = { ...pair.left.field };
    if (key === 'field') pair.right.field.id = 'departures';
    else pair.right[key] = key === 'unit' ? 'batch-count' : 'toy-region/month';
    receipt(pair, 1, [`${key}-mismatch`]);
  }
});

test('noncomplete coverage and unavailable evidence never imply a numeric comparison', () => {
  for (const coverageStatus of ['incomplete', 'partial', 'denied', 'failed', 'skipped']) {
    const pair = seed();
    pair.left.coverageStatus = coverageStatus;
    pair.left.field = { id: 'arrivals', kind: 'unknown', reason: 'no confirmed value' };
    if (coverageStatus === 'skipped') pair.left.retrievedOn = null;
    pair.right.field = { ...pair.left.field };
    const output = receipt(pair, 1, ['left-coverage-not-recorded', 'left-field-unavailable', 'right-field-unavailable']);
    assert.deepEqual(output.left, pair.left);
    assert.deepEqual(output.right, pair.right);
  }
  const pair = seed();
  pair.right.coverageStatus = 'incomplete';
  pair.right.field = { ...pair.left.field };
  receipt(pair, 1, ['right-coverage-not-recorded']);
  pair.right.coverageStatus = 'coverage-recorded';
  pair.right.field = { id: 'arrivals', kind: 'withheld', reason: 'not released' };
  receipt(pair, 1, ['right-field-unavailable', 'evidence-class-mismatch']);
});

test('duplicate JSON decision keys, including escaped aliases, fail without a receipt', () => {
  const input = JSON.stringify(seed());
  const duplicates = [
    input.replace('"schemaVersion":1', '"schemaVersion":0,"schemaVersion":1'),
    input.replace('"coverageStatus":"coverage-recorded"', '"coverageStatus":"denied","coverage\\u0053tatus":"coverage-recorded"'),
    input.replace('"kind":"estimated"', '"kind":"observed","kind":"estimated"'),
  ];
  for (const bytes of duplicates) {
    const result = run(bytes);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Duplicate JSON object key/);
  }
});

test('invalid digest, observation dates, or estimate provenance fail without a receipt', () => {
  for (const invalid of [
    pair => { pair.left.coverageInputSha256 = 'not-a-digest'; },
    pair => { pair.left.observedThrough = '2025-02-30'; },
    pair => { pair.left.retrievedOn = '2025-01-29'; },
    pair => { delete pair.right.field.method; },
  ]) {
    const pair = seed();
    invalid(pair);
    const result = run(JSON.stringify(pair));
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Invalid/);
  }
});
