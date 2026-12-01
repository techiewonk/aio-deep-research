import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-code-testing/scripts/check-owned-test-gate-coverage.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], {
  encoding: 'utf8', timeout: 10000, maxBuffer: 8192, windowsHide: true,
});

function evaluate(seed, plan, exit) {
  const child = run('evaluate', seed, plan);
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  assert.equal(child.stderr, '');
  assert.equal(child.status, exit);
  const report = JSON.parse(child.stdout);
  assert.equal(report.seed, seed);
  assert.equal(report.plan.name, plan);
  assert.equal(report.gate, exit === 0 ? 'passed' : 'failed');
  return report;
}

const check = (report, id) => report.checks.find(item => item.id === id);
const rule = (report, id) => report.rules.find(item => item.id === id);

test('healthy plan passes actual schema and separate-process reproduction of the pinned total', () => {
  const report = evaluate('healthy', 'complete', 0);
  assert.equal(report.seedSha256, '7f062e865b5956b17d4cce5c858e267a4d54c7864508c1bfd150493ae80369a3');
  assert.deepEqual(report.plan, { name: 'complete', accepted: true, missing: [], skipped: [] });
  assert.equal(check(report, 'unit').status, 'passed');
  assert.equal(check(report, 'schema').status, 'passed');
  assert.deepEqual(check(report, 'rerun'), {
    id: 'rerun', status: 'passed', detail: 'Exact total reproduced', reportedTotal: 5, recomputedTotal: 5,
    inputSha256: report.seedSha256,
  });
  assert.equal(check(report, 'portability').status, 'skipped');
});

test('a passed unit check alone or with either required gate omitted cannot qualify the plan', () => {
  for (const [plan, missing] of [
    ['unit-only', ['schema', 'rerun', 'version-alignment', 'split-integrity']],
    ['without-schema', ['schema']], ['without-rerun', ['rerun']],
  ]) {
    const report = evaluate('healthy', plan, 2);
    assert.deepEqual(report.plan, { name: plan, accepted: false, missing, skipped: [] });
    assert.equal(check(report, 'unit').status, 'passed');
    for (const id of missing) assert.equal(check(report, id).status, 'not-configured');
    if (plan === 'without-schema') assert.equal(check(report, 'rerun').status, 'blocked');
    if (plan === 'without-rerun') assert.equal(check(report, 'schema').status, 'passed');
  }
});

test('each configured but skipped gate is separate from missing, blocked, failed, and passed', () => {
  for (const id of ['schema', 'rerun']) {
    const plan = `skip-${id}`;
    const report = evaluate('healthy', plan, 2);
    assert.deepEqual(report.plan, { name: plan, accepted: false, missing: [], skipped: [id] });
    assert.equal(check(report, 'unit').status, 'passed');
    assert.equal(check(report, id).status, 'skipped');
    assert.equal(check(report, 'portability').status, 'skipped');
    if (id === 'schema') assert.equal(check(report, 'rerun').status, 'blocked');
    if (id === 'rerun') assert.equal(check(report, 'schema').status, 'passed');
  }
});

test('seeded string score fails schema even though units pass; the rerun is blocked', () => {
  const report = evaluate('schema-violation', 'complete', 2);
  assert.equal(report.seedSha256, '7706c1883f15ac4626a92ee7445c73cbd6218f0c8c110df69ecb4770afeec850');
  assert.equal(report.plan.accepted, true);
  assert.equal(check(report, 'unit').status, 'passed');
  assert.deepEqual(check(report, 'schema'), {
    id: 'schema', status: 'failed', detail: 'Invalid rows[0].score: expected bounded integer',
  });
  assert.equal(check(report, 'rerun').status, 'blocked');
});

test('a valid seed with changed reported result fails reproduction, not schema or unit', () => {
  const report = evaluate('changed-result', 'complete', 2);
  assert.equal(report.seedSha256, 'e8f305d89a21bd03aed7842e8767fc056cab732fe1085bf844fd4eb66ce5f41d');
  assert.equal(report.plan.accepted, true);
  assert.equal(check(report, 'unit').status, 'passed');
  assert.equal(check(report, 'schema').status, 'passed');
  assert.deepEqual(check(report, 'rerun'), {
    id: 'rerun', status: 'failed', detail: 'Recomputed total differs', reportedTotal: 6, recomputedTotal: 5,
    inputSha256: report.seedSha256,
  });
  assert.equal(check(report, 'portability').status, 'skipped');
});

test('required dependency is unchecked; exact contract version mismatches fail the gate', () => {
  const healthy = evaluate('healthy', 'complete', 0);
  const mismatch = evaluate('version-mismatch', 'complete', 2);
  assert.equal(mismatch.seedSha256, '68d956bbf1428cf06c3cf029bd59fbe2f3ea75777c137b55d48d045f1471785b');
  for (const report of [healthy, mismatch]) {
    assert.deepEqual(rule(report, 'dependency-boundary'), {
      id: 'dependency-boundary', required: true, status: 'unverified', enforcement: 'advisory-only', check: null,
    });
    assert.equal(check(report, 'schema').status, 'passed');
    assert.equal(check(report, 'rerun').status, 'passed');
  }
  assert.equal(check(healthy, 'version-alignment').status, 'passed');
  assert.deepEqual(check(mismatch, 'version-alignment'), {
    id: 'version-alignment', status: 'failed',
    detail: 'Exact equality to the fixture contract version; mismatch blocks the gate', expected: '1.0.0', actual: '1.0.1',
  });
});

test('owned split integrity has passing and overlap regression evidence; deletion remains unowned and unchecked', () => {
  const healthy = evaluate('healthy', 'complete', 0);
  const overlapping = evaluate('split-overlap', 'complete', 2);
  assert.equal(overlapping.seedSha256, 'bb7f5348121842b5c0113ea3ee2ba88674c19d7c5d47a877db4a4dcd70063814');
  for (const report of [healthy, overlapping]) {
    assert.deepEqual(rule(report, 'deletion-policy'), {
      id: 'deletion-policy', required: true, status: 'unverified', owner: null, check: null,
    });
    assert.equal(check(report, 'portability').status, 'skipped');
    assert.equal(check(report, 'schema').status, 'passed');
    assert.equal(check(report, 'rerun').status, 'passed');
    assert.equal(check(report, 'split-integrity').owner, 'dataset-steward');
  }
  assert.equal(check(healthy, 'split-integrity').status, 'passed');
  assert.deepEqual(check(healthy, 'split-integrity').overlap, []);
  assert.equal(check(overlapping, 'split-integrity').status, 'failed');
  assert.deepEqual(check(overlapping, 'split-integrity').overlap, ['p01']);
});

test('input outside the fixed seed and plan lists is a usage error, not failed-gate evidence', () => {
  for (const args of [['evaluate', 'outside'], ['evaluate', 'healthy', 'outside'], ['evaluate', 'healthy', 'complete', 'extra']]) {
    const child = run(...args);
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, /Expected evaluate/);
  }
});
