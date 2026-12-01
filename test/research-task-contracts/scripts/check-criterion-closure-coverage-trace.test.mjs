import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { traceCriterionCoverage } from '../../../skills/research-task-contracts/scripts/check-criterion-closure-coverage-trace.mjs';

const jsonBytes = value => Buffer.from(JSON.stringify(value), 'utf8');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

const zeroV1 = '4102effb3bf338d074ddd276acbc46ee7392b06b34043a07c46cbf14552c46b3';
const zeroV2 = '52964c47ca722f34f328656a3b38ab61543285b27e38e15a6e13563f65905e42';
const candidateSha256 = 'd9c2a886c1dd0289570f733e56734a73a25cca064ab31f42ffa099faf845c680';
const plan = {
  schemaVersion: 1,
  criteria: [
    { id: 'zero', definition: 'Numeric zero must be retained with absolute tolerance 0.10.' },
    { id: 'missing', definition: 'Missing values must remain null.' },
    { id: 'labels', definition: 'Output must include a units label.' },
  ],
  cases: [
    { id: 'case-zero', criterionId: 'zero' },
    { id: 'case-missing', criterionId: 'missing' },
    { id: 'case-preview', criterionId: null },
  ],
};
const pass = { caseId: 'case-zero', criterionId: 'zero', criterionSha256: zeroV1, candidateSha256, outcome: 'pass' };
const fixture = {
  planBytes: jsonBytes(plan),
  planSha256: '85ce6d002e562cdaf3a1ce1f2ecdbff5289a7af604f1f2021ea9df6a4ed60b4b',
  candidateBytes: Buffer.from('{"zero":0,"missing":null}\n'),
  candidateSha256,
  receiptBytes: jsonBytes({ schemaVersion: 1, receipts: [pass] }),
  receiptSha256: '803ef60056d12f86ca45609cdf6fba325b3b4482415dc32772b089eba42ad4d8',
};

const statuses = rows => rows.map(({ id, status }) => [id, status]);

function withReceipts(...receipts) {
  const receiptBytes = jsonBytes({ schemaVersion: 1, receipts });
  return { ...fixture, receiptBytes, receiptSha256: digest(receiptBytes) };
}

test('original acceptance: three declared criteria distinguish uncovered, unrun linked, and orphan', () => {
  const trace = traceCriterionCoverage(fixture);
  assert.deepEqual(statuses(trace.criteria), [['zero', 'evidenced'], ['missing', 'open'], ['labels', 'uncovered']]);
  assert.deepEqual(trace.criteria.map(row => row.caseIds), [['case-zero'], ['case-missing'], []]);
  assert.deepEqual(statuses(trace.cases), [['case-zero', 'evidenced'], ['case-missing', 'unrun'], ['case-preview', 'orphan']]);
  assert.deepEqual(trace.openCriterionIds, ['missing', 'labels']);
  assert.deepEqual(trace.refreshCaseIds, []);
});

test('consolidated acceptance: a tolerance change stales the old result while the missing-value case stays unrun', () => {
  const original = traceCriterionCoverage(fixture);
  const revised = traceCriterionCoverage({
    ...fixture,
    planBytes: Buffer.from(fixture.planBytes.toString('utf8').replace('0.10', '0.05')),
    planSha256: '0e675f02f3016c9f37c07b1483ee2a4f66558709dfc7e0660727e2bcd818ba74',
  });
  assert.equal(revised.candidateSha256, original.candidateSha256);
  assert.equal(revised.receiptSha256, original.receiptSha256);
  assert.equal(revised.criteria[0].id, original.criteria[0].id);
  assert.equal(original.criteria[0].criterionSha256, zeroV1);
  assert.equal(revised.criteria[0].criterionSha256, zeroV2);
  assert.deepEqual(revised.cases.map(({ id, status, mismatches }) => [id, status, mismatches]), [
    ['case-zero', 'stale', ['criterion-definition']], ['case-missing', 'unrun', []], ['case-preview', 'orphan', []],
  ]);
  assert.deepEqual(revised.openCriterionIds, ['zero', 'missing', 'labels']);
  assert.deepEqual(revised.refreshCaseIds, ['case-zero']);
});

test('exact-byte pins reject altered plans, receipts and candidates under their original pins', () => {
  for (const [field, label] of [['planBytes', 'plan'], ['receiptBytes', 'receipts'], ['candidateBytes', 'candidate']]) {
    const tampered = Buffer.concat([fixture[field], Buffer.from(' ')]);
    assert.throws(() => traceCriterionCoverage({ ...fixture, [field]: tampered }),
      { message: `${label}: expected bounded bytes matching their SHA-256 pin` });
  }
  const candidateBytes = Buffer.alloc(16 * 1024 + 1, 32);
  assert.throws(() => traceCriterionCoverage({ ...fixture, candidateBytes, candidateSha256: digest(candidateBytes) }),
    /candidate: expected bounded bytes/u);
});

test('a changed candidate, a failed receipt, or an orphan receipt cannot supply passing coverage', () => {
  const candidateBytes = Buffer.from('{"zero":0,"missing":null}'); // Only the newline changed.
  const changed = traceCriterionCoverage({ ...fixture, candidateBytes, candidateSha256: digest(candidateBytes) });
  assert.deepEqual(changed.cases[0].mismatches, ['candidate-bytes']);
  assert.equal(changed.cases[0].status, 'stale');
  const trace = traceCriterionCoverage(withReceipts({ ...pass, outcome: 'fail' }, { ...pass, caseId: 'case-preview' }));
  assert.deepEqual(statuses(trace.cases), [['case-zero', 'failed'], ['case-missing', 'unrun'], ['case-preview', 'orphan']]);
  assert.equal(trace.cases[2].receiptPresent, true);
  assert.deepEqual(trace.openCriterionIds, ['zero', 'missing', 'labels']);
});

test('duplicate receipts and dangling criterion links are rejected, not silently reclassified', () => {
  assert.throws(() => traceCriterionCoverage(withReceipts(pass, pass)), /receipts: invalid or duplicate row/u);
  const planBytes = jsonBytes({ ...plan, cases: [{ id: 'case-zero', criterionId: 'unknown' }] });
  assert.throws(() => traceCriterionCoverage({ ...fixture, planBytes, planSha256: digest(planBytes) }),
    /cases: invalid or duplicate row/u);
});
