import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { challenges, checkAdversarialReview } from '../../../skills/research-adversarial-review/scripts/check-adversarial-review.mjs';

const script = fileURLToPath(new URL('../../../skills/research-adversarial-review/scripts/check-adversarial-review.mjs', import.meta.url));
const fixtureText = readFileSync(new URL('../../../skills/research-adversarial-review/assets/synthetic-review.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(fixtureText);
const checks = record => checkAdversarialReview(record).map(item => item.check);
const run = input => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });

test('the synthetic review is complete', () => {
  assert.deepEqual(checkAdversarialReview(fixture()), []);
  assert.equal(challenges.length, 8);
});

test('a pre-commitment written after the findings or for another revision fails', () => {
  const late = fixture();
  late.preCommitment.writtenAt = '2026-11-02T16:00Z';
  assert.deepEqual(checks(late), ['pre-commitment-first']);
  const other = fixture();
  other.preCommitment.artifactRevision = 'r2';
  assert.deepEqual(checks(other), ['same-revision']);
});

test('every challenge needs an outcome, and silent outcomes need a note', () => {
  const record = fixture();
  record.challenges['blind-spots'] = { outcome: '', findingIds: [], note: '' };
  record.challenges['so-what'].note = ' ';
  assert.deepEqual(checks(record), ['challenge-outcome', 'challenge-note']);
});

test('findings need severity, locator, and resolution, and must be listed under their challenge', () => {
  const record = fixture();
  record.findings[0].severity = 'severe';
  record.findings[1].locator = '';
  record.findings[2].resolution = '';
  record.challenges['overgeneralization'] = { outcome: 'none', findingIds: [], note: 'Run.' };
  assert.deepEqual(checks(record), ['severity', 'locator', 'resolution', 'finding-listed']);
});

test('a challenge cannot cite a finding from another challenge or an unknown one', () => {
  const record = fixture();
  record.challenges['confirmation-bias'] = { outcome: 'finding', findingIds: ['A1', 'A9'], note: '' };
  assert.deepEqual(checks(record), ['finding-challenge', 'finding-exists']);
});

test('the counter-argument and every fatal condition are required', () => {
  const record = fixture();
  record.counterArgument = '';
  record.fatalConditionsTested.pop();
  assert.deepEqual(checks(record), ['counter-argument', 'fatal-condition']);
});

test('malformed records are rejected', () => {
  const extra = fixture();
  extra.score = 7;
  assert.throws(() => checkAdversarialReview(extra), /unexpected fields/);
  const missing = fixture();
  delete missing.challenges['so-what'];
  assert.throws(() => checkAdversarialReview(missing), /Challenges has missing/);
  const time = fixture();
  time.findingsWrittenAt = 'yesterday';
  assert.throws(() => checkAdversarialReview(time), /UTC ISO 8601/);
});

test('the command line reports pass, failure, and malformed input with distinct exit codes', () => {
  const pass = run(fixtureText);
  assert.equal(pass.status, 0, pass.stderr);
  const receipt = JSON.parse(pass.stdout);
  assert.equal(receipt.status, 'pass');
  assert.deepEqual(receipt.findings, { critical: 1, major: 2, minor: 1 });
  const record = fixture();
  record.counterArgument = '';
  const failed = run(JSON.stringify(record));
  assert.equal(failed.status, 2);
  assert.equal(JSON.parse(failed.stdout).failures[0].check, 'counter-argument');
  assert.equal(run('{').status, 1);
});
