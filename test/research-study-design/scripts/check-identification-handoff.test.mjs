import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bundle = new URL('../../../skills/research-study-design/', import.meta.url);
const script = fileURLToPath(new URL('scripts/check-identification-handoff.mjs', bundle));
const fixture = readFileSync(new URL('assets/identification-memo.md', bundle));
const memo = fixture.toString('utf8');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const field = key => memo.match(new RegExp(`^${key}: (.+)$`, 'm'))[1];
const change = (key, value) => memo.replace(`${key}: ${field(key)}`, `${key}: ${value}`);

function check(bytes = fixture, expected = sha(bytes)) {
  const { error, status, stdout, stderr } = spawnSync(process.execPath, [script, expected], { input: bytes, encoding: 'utf8' });
  if (error) throw error;
  return { status, receipt: stdout ? JSON.parse(stdout) : null, stderr };
}

function rejects(bytes, message, expected) {
  const result = check(bytes, expected);
  assert.equal(result.status, 1);
  assert.equal(result.receipt, null);
  assert.match(result.stderr, message);
}

const observed = {
  measure: 'mean waiting time (minutes)',
  adopting: { before: '18', after: '12' },
  comparison: { before: '17', after: '16' },
};

test('blocks attribution despite a favorable observed comparison and preserves the reviewed handoff', () => {
  const { status, receipt, stderr } = check();
  assert.equal(status, 0, stderr);
  assert.equal(receipt.causalHandoff, 'blocked');
  assert.equal(receipt.descriptiveHandoff, 'descriptive-only');
  assert.equal(receipt.staffingRival, 'unresolved-at-adopting-desk-in-adoption-week');
  assert.equal(receipt.preChangeEvidence, 'limited');
  assert.deepEqual(receipt.observedComparison, observed);
  assert.equal(receipt.memoSha256, sha(fixture));
  assert.equal(receipt.designRevision, 'desk-schedule-design-r1');
  assert.equal(receipt.design, field('design'));
  assert.equal(receipt.limitationRevision, 'desk-schedule-limitations-r1');
  assert.equal(receipt.limitation, field('limitation'));
  assert.equal(receipt.requiredRevision, field('required-revision'));
  assert.match(receipt.requiredRevision, /separates scheduling from staffing/);
});

test('keeps recorded means while holding descriptive use pending the measurement check', () => {
  const { status, receipt, stderr } = check(change('measurement-comparability', 'unchecked'));
  assert.equal(status, 0, stderr);
  assert.equal(receipt.causalHandoff, 'blocked');
  assert.equal(receipt.descriptiveHandoff, 'pending-measurement-check');
  assert.deepEqual(receipt.observedComparison, observed);
});

test('rejects stale review bytes and does not permit staffing to be relabeled as controlled', () => {
  rejects(change('limitation-revision', 'desk-schedule-limitations-r2'), /digest mismatch/, sha(fixture));
  rejects(change('staffing-rival', 'controlled-scheduling-only'), /staffing .* unresolved rival/);
  rejects(memo.replace(/^staffing-rival: .+\r?\n/m, ''), /Missing .*staffing-rival/);
  rejects(change('adopting-after-minutes', 'NaN'), /Invalid recorded minutes/);
});

test('rejects duplicate decision keys regardless of which value comes last', () => {
  const unresolved = `staffing-rival: ${field('staffing-rival')}`;
  const controlled = 'staffing-rival: controlled-scheduling-only';
  rejects(memo.replace(unresolved, `${controlled}\n${unresolved}`), /Duplicate .*staffing-rival/);
  rejects(memo.replace(unresolved, `${unresolved}\n${controlled}`), /Duplicate .*staffing-rival/);
  rejects(memo.replace(unresolved, `${unresolved}\n${unresolved}`), /Duplicate .*staffing-rival/);
  rejects(`${memo}\n${memo}`, /exactly one identification decision block/);
});

test('rejects oversized input', () => {
  rejects(`${memo}${' '.repeat(16 * 1024)}`, /exceeds 16 KiB/);
});
