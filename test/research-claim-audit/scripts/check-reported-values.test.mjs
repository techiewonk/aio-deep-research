import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-claim-audit/scripts/check-reported-values.mjs', import.meta.url));
const metric = { metricId: 'headline', displayValue: '2.00', unit: 'points', denominator: 20 };
const row = (id, location) => ({ ...metric, id, location, locator: `${location} synthetic location` });
const run = observed => {
  const result = spawnSync(process.execPath, [script], { encoding: 'utf8', input: JSON.stringify({ kind: 'reported-values-worklist',
    schemaVersion: 1, manuscriptSha256: 'a'.repeat(64), resultsSha256: 'b'.repeat(64),
    expected: [{ ...metric, requiredIn: ['prose', 'table', 'figure'] }], observed }) });
  if (result.error) throw result.error;
  return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null };
};

test('finds seeded denominator and display mismatches plus missing and undeclared metrics', () => {
  const output = run([{ ...row('p', 'prose'), denominator: 19 }, { ...row('t', 'table'), displayValue: '2.0' },
    { ...row('unknown', 'figure'), metricId: 'other' }]);
  assert.equal(output.status, 1);
  assert.deepEqual(output.report.findings.map(f => f.issues), [['denominator'], ['displayValue'], ['result-not-declared'], ['required-occurrence-not-recorded']]);
  assert.deepEqual(output.report.findings.map(f => f.occurrenceId), ['p', 't', 'unknown', undefined]);
  const fixed = run([row('p', 'prose'), row('t', 'table'), row('f', 'figure')]);
  assert.equal(fixed.status, 0);
  assert.equal(fixed.report.status, 'declared-values-match');
  assert.notEqual(fixed.report.inputSha256, output.report.inputSha256);
});

test('repeated occurrence ID is rejected instead of overwriting an earlier discrepancy', () => {
  const output = run([{ ...row('duplicate', 'prose'), denominator: 19 }, row('duplicate', 'prose')]);
  assert.equal(output.status, 1);
  assert.equal(output.report, null);
});
