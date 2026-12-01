import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = new URL('../../../skills/research-code-testing/scripts/check-test-boundary-substitution-coverage.mjs', import.meta.url);
const hashFile = url => createHash('sha256').update(readFileSync(url)).digest('hex');
const scriptSha = hashFile(script);
const run = (...args) => spawnSync(process.execPath, [fileURLToPath(script), ...args], {
  encoding: 'utf8', timeout: 20_000, maxBuffer: 8192, windowsHide: true,
});

function evaluate(name, pin) {
  const child = run('evaluate', name);
  assert.ifError(child.error);
  assert.equal(child.signal, null);
  assert.equal(child.stderr, '');
  assert.equal(child.status, 0);
  const report = JSON.parse(child.stdout);
  assert.equal(report.case, name);
  assert.equal(report.inputSha256, pin);
  assert.equal(report.checkerSha256, scriptSha);
  return report.result;
}

const coverage = checks => checks.map(({ criterion, level, status }) => [criterion, level, status]);

test('permitted export bytes pass without verifying withheld-data exclusion', () => {
  const checks = evaluate('exclusion', '802159f6a56f1b1e0fa673e26e4e7b24018a0af3e4691b31fd6d9c7628513e70');
  assert.deepEqual(coverage(checks), [['export-bytes', 'unit', 'observed'], ['data-exclusion', 'negative-fixture', 'unverified']]);
  assert.equal(checks[0].detail.actual, 'value\n2\n4\n');
  assert.match(checks[1].detail.risk, /Permitted-only input/);
  assert.match(checks[1].detail.requiredBeforeRelease, /mixed permitted and withheld rows.*permitted rows are present.*withheld row is absent/);
});

test('positional merge passes cardinality, fails seeded identity, and does not exercise production', () => {
  const checks = evaluate('merge-identity', '0b235443926a49853c490748d438bccc860f7906c6a084b791329b3a48b1895e');
  assert.deepEqual(coverage(checks), [
    ['merge-row-count', 'unit', 'passed'], ['seeded-group-identity', 'diagnostic', 'failed'],
    ['production-group-identity', 'integration', 'unverified'],
  ]);
  assert.deepEqual(checks[0].detail, { actual: 2, expected: 2, gate: 'merge cardinality' });
  assert.deepEqual(checks[1].detail, { mismatches: ['a', 'b'], gate: 'merge membership' });
  assert.match(checks[2].detail.reason, /per-key group membership/);
});

test('seeded risk checks detect leakage, missingness, and duplicates; high-risk join blocks', () => {
  const checks = evaluate('risk-map', '755ba8ad0ded73ab88a758765bd261300b9cb02d05c65130ce815fddf6e396bf');
  assert.deepEqual(coverage(checks), [
    ['split-leakage', 'unit', 'observed'], ['missing-measurement', 'unit', 'observed'],
    ['duplicate-identity', 'unit', 'observed'], ['join-integrity', 'integration', 'unverified'],
  ]);
  assert.deepEqual(checks.slice(0, 3).map(check => check.detail.actual), [['b'], [1], ['a']]);
  assert.equal(checks[3].detail.severity, 'high');
  assert.deepEqual(checks[3].detail.pendingKeys, ['missing']);
  assert.equal(checks[3].detail.disposition, 'block pending verification');
  assert.match(checks[3].detail.reason, /No join executed/);
  assert.match(checks[3].detail.required, /cardinality.*unmatched keys/);
});

test('local export unit and blocked native file dialog are separate criteria', () => {
  const checks = evaluate('dialog-tier', '5352f2ebc5ccbc12fbcafacdcf45eac1a1203d2bf0df1c611f53b4866e7b0a86');
  assert.deepEqual(coverage(checks), [['export-bytes', 'unit', 'observed'], ['native-file-dialog', 'host', 'blocked']]);
  assert.equal(checks[0].detail.actual, 'value\n-2\n5\n');
  assert.match(checks[1].detail.reason, /No supported GUI host run/);
});

test('direct helper with in-memory writer leaves both CLI entry and filesystem output uncovered', () => {
  const checks = evaluate('cli-substitution', '8759dfa8458714769d8740af0e8272fb0945ce2fd50a95cc0acdb637baa60a0b');
  assert.deepEqual(coverage(checks), [['helper-export-bytes', 'unit', 'observed'], ['cli-file-export', 'integration', 'unverified']]);
  assert.deepEqual(checks[0].detail, { actual: ['value\n2\n3\n'], entry: 'direct helper', output: 'in-memory callback' });
  assert.match(checks[1].detail.reason, /Production CLI and file output both bypassed/);
});

test('observed leakage pass does not verify a planned unit check or replace retired evidence', () => {
  const checks = evaluate('planned-check', '0b55ec972ba504b3c9c7f544c2326775556f188d1532c9a3fd35f92a017bad6a');
  assert.deepEqual(coverage(checks), [
    ['split-leakage', 'fixture', 'passed'], ['missing-value-policy', 'unit', 'unverified'], ['fixture-retirement', 'evidence-gate', 'open'],
  ]);
  assert.deepEqual(checks[0].detail, {
    overlap: [], seedSha256: '7f062e865b5956b17d4cce5c858e267a4d54c7864508c1bfd150493ae80369a3',
    checkerSha256: hashFile(new URL('check-owned-test-gate-coverage.mjs', script)),
  });
  assert.match(checks[1].detail.reason, /planned, not run/);
  assert.deepEqual(checks[2].detail, { retired: 'overlap-v0', replacement: null, reason: 'Retired fixture has no replacement' });
});

test('calculation gets credit but the stores and delivery callbacks are only substitutions', () => {
  const checks = evaluate('storage-delivery', '10c86728f97339c70af63f1a6c811fa13f333082a8df95e4f5b22cddd8c6a65d');
  assert.deepEqual(coverage(checks), [
    ['calculation', 'unit', 'observed'], ['persistence', 'integration', 'unverified'], ['delivery', 'integration', 'unverified'],
  ]);
  assert.deepEqual(checks[0].detail, { actual: 5, substitutedCalls: [['store-stub', 5], ['deliver-stub', 'stub-receipt']] });
  assert.match(checks[1].detail.reason, /Storage substituted/);
  assert.match(checks[2].detail.reason, /Delivery substituted/);
});

test('fixture-backed export passes while the missing-runtime criterion stays blocked', () => {
  const checks = evaluate('missing-runtime', '201d34f8757537b1e44f365d0757e0d1f1b145d2cdbcbcaee402e0e1cdccb852');
  assert.deepEqual(coverage(checks), [['export-bytes', 'unit', 'observed'], ['target-runtime-export', 'environment', 'blocked']]);
  assert.equal(checks[0].detail.actual, 'value\n6\n1\n');
  assert.match(checks[1].detail.reason, /Target runtime unavailable; no environment run/);
});

test('shared gate keeps missing replacement and setup failure independently open', () => {
  const { gate, checks, blockers } = evaluate('shared-gate', '5d61a0e2578e2f9c93ea6cc44e63d4aae7c1de33a8a1c8b991c42cad14555778');
  assert.equal(gate, 'open');
  assert.deepEqual(blockers, ['fixture-retirement', 'scanner']);
  assert.deepEqual(coverage(checks), [['fixture-retirement', 'evidence-gate', 'open'], ['scanner', 'evidence-gate', 'open']]);
  assert.deepEqual(checks[0].detail, { retired: 'scanner-fixture-v1', replacement: null, reason: 'Retired fixture has no replacement' });
  assert.deepEqual(checks[1].detail, {
    execution: 'setup-failed', findings: null, assertionsRun: false, reason: 'synthetic setup failure',
  });
});

test('checker rejects non-fixture requests before reporting evidence', () => {
  for (const args of [['evaluate', '../random.json'], ['evaluate', 'constructor'], ['evaluate', 'exclusion', 'extra']]) {
    const child = run(...args);
    assert.ifError(child.error);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, /Expected evaluate <known synthetic case>/);
  }
});
