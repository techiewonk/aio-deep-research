import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL(
  '../../../skills/research-qualitative-analysis/scripts/check-feedback-version-and-remedy.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [checker, ...args], {
  encoding: 'utf8', timeout: 10_000, maxBuffer: 32 * 1024,
});
const result = run();
assert.ifError(result.error);
assert.equal(result.status, 0, result.stderr);
assert.equal(result.stderr, '');
const receipt = JSON.parse(result.stdout);

const downloadV1 = ['v1', 'download-missing', 'buried-control'];
const downloadV2 = ['v2', 'download-missing', 'writer-timeout'];
const blockerV2 = ['v2', 'keyboard-blocker', 'focus-trap'];

test('original: the same symptom has separate version-specific cause hypotheses and recurrence counts', () => {
  const downloads = receipt.issues.filter(({ key }) => key[1] === 'download-missing');
  assert.deepEqual(downloads.map(({ key, causeStatus, supportingReporters, recurring }) =>
    [key, causeStatus, supportingReporters, recurring]), [
    [downloadV1, 'hypothesis', ['u01', 'u02'], true],
    [downloadV2, 'hypothesis', ['u04'], false],
  ]);
  assert.deepEqual(downloads.map(({ evidence }) => evidence.map(({ id, reporter, route }) => [id, reporter, route])), [
    [['r01', 'u01', 'support'], ['r02', 'u01', 'survey'], ['r03', 'u02', 'pilot'],
      ['r04', null, 'support'], ['r05', 'u03', 'pilot']],
    [['r06', 'u04', 'pilot']],
  ]);
  assert.equal(downloads[0].evidence[0].observation, 'Export completed, but I missed the download control.');
  assert.equal(downloads[1].evidence[0].observation, 'The control was visible, but the toy event log shows a write timeout.');
});

test('original: only the recurring version has an owned remedy with a version-specific pending retest', () => {
  assert.deepEqual(receipt.actions.filter(({ key }) => key[1] === 'download-missing'), [{
    key: downloadV1,
    route: 'recurring-remedy',
    owner: 'export-maintenance',
    proposal: 'Move only the v1 download control above the fold.',
    retest: {
      version: 'v1',
      task: 'Find and save a completed export without help',
      numerator: 'attempts missing the download control',
      denominator: 'eligible first attempts after a completed v1 export',
      expected: 'fewer misses per eligible attempt with the moved control than with the original v1 layout',
      observed: null,
    },
    supportingEvidence: ['r01', 'r02', 'r03', 'r04'],
    confirmedSupportingReporters: ['u01', 'u02'],
    contraryEvidence: ['r05'],
    status: 'pending-retest',
    verified: false,
  }]);
});

test('consolidated: reconcile the permitted corpus, preserve conflict, and withhold prevalence', () => {
  assert.equal(receipt.revision, 'synthetic-export-feedback/1');
  assert.equal(receipt.fixtureSha256, 'd285d273a50a76fcde54118f50638ad7dd913c5995c5581639192614ac1fd21c');
  assert.deepEqual(receipt.sample, {
    inputRecords: 8, excludedRecords: 1, records: 7, codedMentions: 8, confirmedDistinctReporters: 5,
    unlinkedRecords: 1, populationDenominator: null, populationPrevalence: null,
  });
  const coded = receipt.issues.flatMap(({ evidence }) => evidence);
  assert.deepEqual(coded.map(({ id }) => id), ['r01', 'r02', 'r03', 'r04', 'r05', 'r03', 'r06', 'r07']);
  assert.equal(new Set(coded.map(({ id }) => id)).size, receipt.sample.records);
  assert.equal(coded.length, receipt.sample.codedMentions);
  assert.equal(new Set(coded.map(({ reporter }) => reporter).filter(Boolean)).size, receipt.sample.confirmedDistinctReporters);
  assert.doesNotMatch(result.stdout, /r08|u06|Denied synthetic marker/);
  assert.deepEqual(receipt.issues.map(({ key, records, mentions, confirmedDistinctReporters, conflictingEvidence }) =>
    [key, records, mentions, confirmedDistinctReporters, conflictingEvidence]), [
    [downloadV1, 5, 5, 3, true],
    [['v1', 'help-label', 'ambiguous-copy'], 1, 1, 1, false],
    [downloadV2, 1, 1, 1, false],
    [blockerV2, 1, 1, 1, false],
  ]);
  const [contradicted] = receipt.issues;
  assert.deepEqual(contradicted.contraryReporters, ['u03']);
  assert.deepEqual(contradicted.evidence.filter(({ stance }) => stance === 'contrary').map(({ id, observation }) =>
    [id, observation]), [['r05', 'I saw the download control immediately and saved the file.']]);
});

test('consolidated: escalate the lone severe accessibility report with an owned check, not a verified fix', () => {
  const severe = receipt.issues.filter(issue => issue.severe);
  assert.deepEqual(severe.map(({ key, recurring, evidence }) => [key, recurring, evidence.map(({ id, severity }) => [id, severity])]),
    [[blockerV2, false, [['r07', 'severe']]]]);
  assert.deepEqual(receipt.actions.map(({ key, status, verified }) => [key, status, verified]), [
    [blockerV2, 'pending-retest', false], [downloadV1, 'pending-retest', false],
  ]);
  assert.deepEqual(receipt.actions[0], {
    key: blockerV2,
    route: 'severity-escalation',
    owner: 'accessibility-review',
    proposal: 'Remove the focus trap in export options.',
    retest: {
      version: 'v2',
      task: 'Exit export options using only the keyboard',
      numerator: 'attempts blocked by focus',
      denominator: 'eligible keyboard-only export options attempts',
      expected: 'no focus blockers in comparable eligible attempts',
      observed: null,
    },
    supportingEvidence: ['r07'],
    confirmedSupportingReporters: ['u05'],
    contraryEvidence: [],
    status: 'pending-retest',
    verified: false,
  });
});

test('fixture boundary: the replay rejects alternate inputs', () => {
  const rejected = run('--stdin');
  assert.ifError(rejected.error);
  assert.equal(rejected.status, 1);
  assert.equal(rejected.stdout, '');
  assert.equal(rejected.stderr.trim(), 'Usage: check-feedback-version-and-remedy.mjs (no arguments)');
});
