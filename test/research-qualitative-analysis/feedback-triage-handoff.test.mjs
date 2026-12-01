import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-qualitative-analysis/', import.meta.url);
const script = fileURLToPath(new URL('scripts/check-feedback-triage-handoff.mjs', skill));
const worklist = readFileSync(new URL('assets/feedback-triage-worklist.json', skill));
const evidence = readFileSync(new URL('assets/feedback-triage-records.json', skill));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const run = input => spawnSync(process.execPath, [script, ...(input === undefined ? [] : ['--stdin'])],
  { input, encoding: 'utf8', timeout: 10000 });

function readReceipt(input) {
  const result = run(input);
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  return JSON.parse(result.stdout);
}

function expectRejected(input, message) {
  const result = run(input);
  assert.equal(result.status, 1, result.error?.message ?? result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

const unknown = { group: 'remote-pilot', state: 'unknown', observedRecords: 0, confirmedDistinctUnits: 0 };

test('reconciles selected records, overlapping mentions and distinct participant units', () => {
  const receipt = readReceipt();
  assert.equal(receipt.evidenceSha256, sha256(evidence));
  assert.equal(receipt.worklistSha256, sha256(worklist));
  const { sample, items } = receipt;
  assert.equal(sample.records, 10);
  assert.equal(sample.codedMentions, 11);
  assert.equal(sample.confirmedDistinctUnits, 8);
  assert.equal(sample.unlinkedRecords, 1);
  assert.equal(items.reduce((sum, row) => sum + row.frequency.mentions, 0), sample.codedMentions);
  assert.match(sample.samplingLimit, /No sampling frame or eligible-user denominator/);
  assert.deepEqual(sample.groupCoverage.find(row => row.group === 'remote-pilot'), unknown);
  assert.equal(sample.groupCoverage.find(row => row.group === 'returning').state, 'observed-in-sample');

  const exportV1 = items.find(row => row.issue === 'export-label' && row.version === 'v1');
  assert.deepEqual(exportV1.frequency, { records: 5, mentions: 5, confirmedDistinctUnits: 3,
    supportingMentions: 4, confirmedDistinctSupportingUnits: 2, contraryMentions: 1,
    confirmedDistinctContraryUnits: 1, unlinkedMentions: 1 });
  const fixtures = JSON.parse(evidence).records;
  assert.equal(fixtures.filter(row => row.mentions.length > 1).length, 3);
  const locate = locator => fixtures.find(row => row.locator === locator);
  const repeated = locate('toy:survey/01');
  assert.equal(repeated.unit, locate('toy:support/01').unit);
  const supportLocators = exportV1.evidence.filter(row => row.stance === 'support').map(row => row.locator);
  assert.deepEqual(supportLocators, ['toy:support/01', 'toy:survey/01', 'toy:support/02', 'toy:survey/03']);
  const countSupport = locators => new Set(locators.map(locator => locate(locator).unit).filter(Boolean)).size;
  assert.equal(countSupport(supportLocators), 2);
  assert.equal(supportLocators.filter(locator => locate(locator).unit !== null).length, 3);
  assert.equal(countSupport(supportLocators.filter(locator => locator !== repeated.locator)),
    exportV1.frequency.confirmedDistinctSupportingUnits);
  assert.equal(exportV1.conflictingEvidence, true);
  assert.equal(exportV1.evidence.find(row => row.stance === 'contrary').locator, 'toy:survey/02');
  assert.deepEqual(exportV1.groupCoverage.find(row => row.group === 'remote-pilot'), unknown);
  assert.deepEqual(items.find(row => row.issue === 'export-label' && row.version === 'v2')
    .evidence.map(row => row.locator), ['toy:support/03']);
});

test('keeps rare reported severity and proposed action independent of frequency', () => {
  const receipt = readReceipt();
  const [blocker, exportV1] = receipt.items;
  assert.equal(blocker.issue, 'keyboard-blocker');
  assert.equal(blocker.frequency.confirmedDistinctSupportingUnits, 1);
  assert.ok(blocker.frequency.confirmedDistinctSupportingUnits < exportV1.frequency.confirmedDistinctSupportingUnits);
  assert.deepEqual(blocker.evidence, [{ locator: 'toy:pilot/01', group: 'novice', stance: 'support',
    reportedSeverity: 'severe', note: 'Keyboard focus was lost in the dialog; export could not be completed.' }]);
  assert.equal(blocker.ownerRole, 'accessibility-review');
  assert.match(blocker.nextCheck, /over eligible keyboard-only export attempts/);
  assert.match(blocker.nextCheck, /Keep open without comparable follow-up; reopen if the blocker recurs/);
  assert.equal(blocker.rationale, JSON.parse(worklist).decisions[0].rationale);
  assert.match(blocker.rationale, /Review first because .*prevents export, even though only one toy participant/);
  assert.ok(receipt.items.every(row => row.status === 'proposed-unverified'));
  assert.equal(blocker.groupCoverage.find(row => row.group === 'returning').state, 'unknown');

  const revised = JSON.parse(worklist);
  revised.decisions.reverse();
  const bytes = Buffer.from(JSON.stringify(revised));
  const reordered = readReceipt(bytes);
  assert.equal(reordered.worklistSha256, sha256(bytes));
  assert.deepEqual(reordered.items, [...receipt.items].reverse());
});

test('refuses duplicate decisions and duplicate JSON properties rather than silently overwriting', () => {
  const duplicate = JSON.parse(worklist);
  duplicate.decisions.push({ ...duplicate.decisions[0], proposal: 'Another proposal' });
  expectRejected(JSON.stringify(duplicate), /Duplicate issue\/version decision key/);
  expectRejected(String(worklist).replace('"version": "v1"', '"versi\\u006fn": "v2", "version": "v1"'),
    /Duplicate JSON object key/);
});

test('requires exact evidence pin, complete resolved issue keys and bounded worklists', () => {
  const stale = JSON.parse(worklist);
  stale.evidenceSha256 = '0'.repeat(64);
  expectRejected(JSON.stringify(stale), /exact bundled evidence SHA-256/);
  const unresolved = JSON.parse(worklist);
  unresolved.decisions[0].version = 'v999';
  expectRejected(JSON.stringify(unresolved), /does not resolve/);
  const missing = JSON.parse(worklist);
  missing.decisions.pop();
  expectRejected(JSON.stringify(missing), /missing from the decision worklist/);
  const extra = JSON.parse(worklist);
  extra.records = [];
  expectRejected(JSON.stringify(extra), /version 1 decision worklist/);
  expectRejected(' '.repeat(16 * 1024 + 1), /exceeds 16 KiB/);
});
