import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = new URL('../../../skills/research-post-publication-monitoring/', import.meta.url);
const fixture = readFileSync(new URL('assets/synthetic-monitoring-ledger.json', root), 'utf8');
const ledger = () => JSON.parse(fixture);
const script = fileURLToPath(new URL('scripts/check-correction-handoff.mjs', root));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function run(input = fixture) {
  const result = spawnSync(process.execPath, [script], {
    encoding: 'utf8', input: typeof input === 'string' ? input : JSON.stringify(input), timeout: 10000,
  });
  if (result.error) throw result.error;
  return result;
}

function handoff(input) {
  const result = run(input);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function reject(input, pattern) {
  const result = run(input);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, pattern);
}

function revise(input, change, { reconfirm = true } = {}) {
  const record = JSON.parse(input.currentEvidence);
  change(record);
  input.currentEvidence = JSON.stringify(record);
  if (reconfirm) input.reports[0].confirmation.sourceSha256 = sha(input.currentEvidence);
  return input;
}

test('hands off only the confirmed numeric discrepancy and links both revisions to the exact claim', () => {
  const input = ledger();
  const result = handoff();
  const prior = { sourceId: 'mock-inventory', revision: 'r1', sha256: sha(input.priorEvidence) };
  const current = { sourceId: 'mock-inventory', revision: 'r2', sha256: sha(input.currentEvidence) };
  assert.equal(result.kind, 'synthetic-correction-handoff');
  assert.equal(result.inputSha256, sha(fixture));
  assert.deepEqual(result.revisions, { prior, current });
  assert.match(result.reportedValuesWorklistSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(result.corrections, [{
    status: 'proposed-only', reportId: 'fixture-report-1', metricId: 'approved', unit: 'items',
    claim: { publicationId: 'mock-inventory-report', publicationRevision: 'published-r1', claimId: 'C1',
      locator: '/claims/approved', priorEvidenceSha256: prior.sha256 },
    prior: { ...prior, locator: '/claims/approved', value: '40' },
    current: { ...current, locator: '/totals/approved', value: '38' },
  }]);
  assert.deepEqual(result.triage[0].claim, result.corrections[0].claim);
  assert.equal(result.triage[0].status, 'proposed-correction');
  assert.equal(result.triage[1].reportId, 'fixture-report-2');
  assert.equal(result.triage[1].status, 'open');
  assert.equal(result.triage[1].reason, 'unconfirmed');
  assert.match(result.limits, /No independent source authentication.*live monitoring, authorization, or notice posting/);
});

test('keeps stale confirmation, crossed locators and out-of-window reports open', () => {
  const cases = [
    [revise(ledger(), record => { record.counts[0].value = '36'; }, { reconfirm: false }), 'current-evidence-mismatch'],
    [ledger(), 'claim-link-mismatch', row => { row.claimLocator = '/claims/pending'; }],
    [ledger(), 'current-evidence-mismatch', row => { row.confirmation.sourceLocator = '/totals/pending'; }],
    [ledger(), 'outside-review-window', row => { row.checkedOn = '2025-02-11'; }],
  ];
  for (const [input, reason, mutate] of cases) {
    mutate?.(input.reports[0]);
    const result = handoff(input);
    assert.deepEqual(result.corrections, [], reason);
    assert.equal(result.reportedValuesWorklistSha256, null);
    assert.equal(result.triage[0].reason, reason);
    assert.ok(result.triage.every(row => row.status === 'open'));
  }
});

test('requires unequal counts for the same metric and unit, even with a current confirmation', () => {
  for (const [key, replacement, reason] of [
    ['value', '40', 'no-numeric-discrepancy'],
    ['metricId', 'received', 'non-comparable-counts'],
    ['unit', 'boxes', 'non-comparable-counts'],
  ]) {
    const result = handoff(revise(ledger(), record => { record.counts[0][key] = replacement; }));
    assert.deepEqual(result.corrections, []);
    assert.equal(result.triage[0].reason, reason);
    assert.equal(result.triage[0].status, 'open');
    assert.equal(Boolean(result.reportedValuesWorklistSha256), key === 'value');
  }
});

test('rejects changed prior bytes, broken lineage and non-canonical counts', () => {
  const drift = ledger();
  drift.priorEvidence += '\n';
  reject(drift, /pinned prior-to-current chain/);
  reject(revise(ledger(), record => { record.replacesSha256 = null; }), /pinned prior-to-current chain/);
  reject(revise(ledger(), record => { record.sourceId = 'other-source'; }), /pinned prior-to-current chain/);
  for (const value of ['038', '38\n', '38.0', '1e2', 38]) {
    reject(revise(ledger(), record => { record.counts[0].value = value; }), /Invalid or duplicate evidence count/);
  }
});

test('rejects ambiguous decision and evidence records and bounds the input', () => {
  reject(fixture.replace('"sourceLocator":', '"sourceLocator":"/totals/pending","sourceLocat\\u006fr":'), /Duplicate JSON key/);
  const input = ledger();
  input.currentEvidence = input.currentEvidence.replace('"value":"38"', '"value":"40","\\u0076alue":"38"');
  input.reports[0].confirmation.sourceSha256 = sha(input.currentEvidence);
  reject(input, /Duplicate JSON key/);
  const duplicate = ledger();
  duplicate.reports.push({ ...duplicate.reports[0], id: 'second-report-on-C1' });
  reject(duplicate, /one report per claim/);
  reject(' '.repeat(128 * 1024) + fixture, /exceeds 128 KiB/);
});
