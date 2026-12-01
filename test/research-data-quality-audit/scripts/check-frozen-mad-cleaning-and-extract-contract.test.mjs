import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkToyContract, cleaningRule, datasetContract, replayToyCleaning } from '../../../skills/research-data-quality-audit/scripts/check-frozen-mad-cleaning-and-extract-contract.mjs';

const toyRows = () => Object.freeze([10, 11, 9, 10, 11, 9, 80, 180, null, 0].map((value, index) =>
  Object.freeze({ id: `toy-${index + 1}`, applicable: index !== 9, value }),
));
const digest = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex');
const request = (n, action, value) => ({ rowId: `toy-${n}`, action, ...(value === undefined ? {} : { value }) });
const review = (raw, change, rationale = 'Toy comparison was reviewed.') => ({
  ...change, id: `${change.rowId}-review`, inputSha256: digest(raw), ruleId: cleaningRule.id, state: 'accepted', rationale,
});
const apply = (raw, ...requests) => replayToyCleaning(raw, { requests, reviews: requests.map(change => review(raw, change)) });
const count = (ruleId, n = 1) => ({ ruleId, count: n });
const tile = fields => ({ observedAt: '2040-04-10T12:00:00.000Z', quantity: 0, kind: 'tile', ...fields });
const stale = '2040-04-09T11:59:59.999Z';
const future = '2040-04-10T12:00:00.001Z';
const correctTypo = request(8, 'correct', 12);

function assertWranglingConsolidated(raw, corrected, projectedIds = raw.map(row => row.id)) {
  const opts = { requests: [corrected], reviews: [review(raw, corrected)] };
  const good = replayToyCleaning(raw, { ...opts, projectedIds });
  assert.equal(good.exportAllowed, true);
  assert.deepEqual(good.output, raw.map(row => row.id === corrected.rowId ? { ...row, value: corrected.value } : row));
  assert.deepEqual(good.findings.filter(finding => ['blank', 'structural-zero'].includes(finding.reason)), [
    { rowId: 'toy-9', ruleId: 'TOY-MAD-v1', reason: 'blank' },
    { rowId: 'toy-10', ruleId: 'TOY-MAD-v1', reason: 'structural-zero' },
  ]);
  for (const [ids, issue] of [[projectedIds.slice(1), 'unapproved-deletion'], [[...projectedIds, projectedIds[0]], 'reshape-fan-out']]) {
    const bad = replayToyCleaning(raw, { ...opts, projectedIds: ids });
    assert.deepEqual([bad.state, bad.exportAllowed, bad.issues, bad.output, bad.report], ['failed', false, [issue], null, null]);
  }
  return good;
}

// First frozen fragment, in packet order.
test('F1 d6f50e original: row 7 stays unchanged pending disposition; counts link to reviewed copy', () => {
  const raw = toyRows();
  const before = replayToyCleaning(raw);
  assert.deepEqual(before.findings.find(row => row.rowId === 'toy-7'), { rowId: 'toy-7', ruleId: 'TOY-MAD-v1', reason: 'rare-valid' });
  assert.deepEqual(before.output, raw);
  assert.notStrictEqual(before.output[6], raw[6]);
  assert.deepEqual(before.report.decisions, []);
  const keep = request(7, 'keep');
  const pending = replayToyCleaning(raw, { requests: [keep] });
  assert.deepEqual([pending.issues, pending.output], [['unreviewed-change'], null]);
  const done = apply(raw, keep);
  assert.equal(done.output[6].value, 80);
  assert.equal(done.report.decisions[0].reviewId, 'toy-7-review');
  assert.deepEqual([done.report.before.rows, done.report.after.rows, done.report.delta.rows], [10, 10, 0]);
  assert.deepEqual([done.report.inputSha256, done.report.outputSha256], [digest(raw), digest(done.output)]);
});

test('F1 d6f50e consolidated: retain rare valid 80; correct impossible 180 only with exact review', () => {
  const raw = toyRows();
  const keep = request(7, 'keep');
  const mismatch = replayToyCleaning(raw, { requests: [keep, correctTypo], reviews: [review(raw, keep), review(raw, request(8, 'correct', 13))] });
  assert.deepEqual([mismatch.issues, mismatch.output], [['unreviewed-change'], null]);
  const done = apply(raw, keep, correctTypo);
  assert.deepEqual(done.report.decisions.map(({ reason, action }) => [reason, action]), [['rare-valid', 'keep'], ['impossible', 'correct']]);
  assert.deepEqual(done.output.map(row => row.value), [10, 11, 9, 10, 11, 9, 80, 12, null, 0]);
  assert.equal(raw[7].value, 180);
  assert.deepEqual(done.report.delta, { rows: 0, applicable: 0, denominator: 0, blanks: 0, structuralZeros: 0 });
});

test('F1 ea95fc original: available-case and reviewed zero-fill denominators differ; rationale mandatory', () => {
  const raw = toyRows();
  const fill = request(9, 'correct', 0);
  assert.deepEqual(replayToyCleaning(raw, { requests: [fill], reviews: [review(raw, fill, ' ')] }).issues, ['unreviewed-change']);
  const done = apply(raw, fill);
  assert.deepEqual([done.report.before.denominator, done.report.after.denominator, done.report.delta.denominator], [8, 9, 1]);
  assert.deepEqual([done.report.before.blanks, done.report.after.blanks, done.report.after.structuralZeros], [1, 0, 1]);
  assert.equal(done.report.decisions[0].rationale, 'Toy comparison was reviewed.');
  assert.deepEqual([raw[8].value, done.output[8].value, done.output[9].applicable, done.output[9].value], [null, 0, false, 0]);
});

test('F1 ea95fc consolidated: preserve blank and structural zero, and block lost or duplicated IDs', () => {
  assertWranglingConsolidated(toyRows(), correctTypo);
});

test('F1 1fed1f original: fixed time catches both sides of the freshness interval', () => {
  const result = checkToyContract([tile({ observedAt: stale }), tile({ observedAt: future }), tile({ observedAt: '2040-04-09T12:00:00.000Z' }), tile()]);
  assert.equal(result.evaluatedAt, '2040-04-10T12:00:00.000Z');
  assert.equal(datasetContract.maxAgeMs, 86_400_000);
  assert.deepEqual(result.findings, [count('FRESHNESS_FUTURE'), count('FRESHNESS_STALE')]);
});

test('F1 1fed1f consolidated: freshness and schema rule IDs block inference in an aggregate-only result', () => {
  const result = checkToyContract([tile({ observedAt: stale, quantity: '4', kind: 'fictional-invalid' }), tile({ observedAt: future, quantity: null })]);
  assert.deepEqual(result, {
    contractId: 'TOY-EXTRACT-v1', evaluatedAt: '2040-04-10T12:00:00.000Z', state: 'failed', inferenceAllowed: false,
    evaluatedRows: 2, violationCount: 5, findings: ['CATEGORY_KIND', 'FRESHNESS_FUTURE', 'FRESHNESS_STALE', 'REQUIRED_QUANTITY', 'TYPE_QUANTITY'].map(id => count(id)),
  });
});

test('F1 49780e original: seeded dtype, allowed-value, and required-field faults have exact IDs and no row dump', () => {
  const result = checkToyContract([tile({ quantity: '4' }), tile({ kind: 'fictional-invalid' }), { observedAt: datasetContract.evaluatedAt, quantity: 3 }]);
  assert.deepEqual(result, {
    contractId: 'TOY-EXTRACT-v1', evaluatedAt: '2040-04-10T12:00:00.000Z', state: 'failed', inferenceAllowed: false,
    evaluatedRows: 3, violationCount: 3, findings: ['CATEGORY_KIND', 'REQUIRED_KIND', 'TYPE_QUANTITY'].map(id => count(id)),
  });
});

test('F1 49780e consolidated: independent rows aggregate required, type, category, and both freshness faults', () => {
  const result = checkToyContract([tile({ observedAt: stale }), tile({ observedAt: future }), tile({ observedAt: '' }),
    tile({ quantity: 1.5 }), tile({ kind: 'fictional-invalid' }), tile({ kind: 'fictional-invalid' })]);
  assert.deepEqual(result, {
    contractId: 'TOY-EXTRACT-v1', evaluatedAt: '2040-04-10T12:00:00.000Z', state: 'failed', inferenceAllowed: false,
    evaluatedRows: 6, violationCount: 6,
    findings: [count('CATEGORY_KIND', 2), count('FRESHNESS_FUTURE'), count('FRESHNESS_STALE'), count('REQUIRED_OBSERVEDAT'), count('TYPE_QUANTITY')],
  });
});

test('F1 contract does not equate unknown or absent input with verified zero violations', () => {
  const unknown = checkToyContract();
  const absent = checkToyContract([]);
  const clean = checkToyContract([tile()]);
  assert.deepEqual([unknown.state, unknown.inferenceAllowed, unknown.findings, unknown.violationCount], ['unknown', false, null, undefined]);
  assert.deepEqual([absent.state, absent.inferenceAllowed, absent.findings, absent.violationCount], ['absent', false, null, undefined]);
  assert.deepEqual([clean.state, clean.inferenceAllowed, clean.findings, clean.violationCount], ['verified', true, [], 0]);
});

// Second frozen fragment reuses the same rule and toy table.
test('F2 35fd2c original: frozen MAD retains extreme and links raw versus corrected estimates', () => {
  const raw = toyRows();
  const originalHash = digest(raw);
  assert.deepEqual(cleaningRule, { id: 'TOY-MAD-v1', reference: [9, 9, 10, 10, 11, 11], center: 10, mad: 1, multiplier: 5 });
  assert.ok(Object.isFrozen(cleaningRule) && Object.isFrozen(cleaningRule.reference));
  const done = apply(raw, request(7, 'keep'), correctTypo);
  assert.equal(done.output[6].value, 80);
  assert.equal(done.output[7].value, 12);
  assert.deepEqual([done.report.before.mean, done.report.after.mean], [40, 19]);
  assert.equal(done.report.inputSha256, originalHash);
  assert.equal(digest(raw), originalHash);
  assert.notEqual(done.report.outputSha256, originalHash);
});

test('F2 35fd2c consolidated: separate dispositions and copy count reconciliation reject a stale digest', () => {
  const raw = toyRows();
  const keep = request(7, 'keep');
  const quarantine = request(8, 'quarantine');
  const changed = [...raw.slice(1), raw[0]];
  const stale = replayToyCleaning(changed, { requests: [quarantine], reviews: [review(raw, quarantine)] });
  assert.deepEqual([stale.issues, stale.output, stale.report], [['unreviewed-change'], null, null]);
  const done = apply(raw, keep, quarantine);
  assert.deepEqual(done.report.decisions.map(({ reason, action, reviewId }) => [reason, action, reviewId]), [
    ['rare-valid', 'keep', 'toy-7-review'], ['impossible', 'quarantine', 'toy-8-review'],
  ]);
  assert.deepEqual(done.output, raw.filter(row => row.id !== 'toy-8'));
  assert.deepEqual(done.report.delta, { rows: -1, applicable: -1, denominator: -1, blanks: 0, structuralZeros: 0 });
});

test('F2 44c018 original: only the reviewed row changes; the blank and inapplicable zero stay explicit', () => {
  const raw = toyRows();
  const done = apply(raw, correctTypo);
  assert.deepEqual(done.output.slice(7), [
    { id: 'toy-8', applicable: true, value: 12 },
    { id: 'toy-9', applicable: true, value: null },
    { id: 'toy-10', applicable: false, value: 0 },
  ]);
  assert.equal(raw[7].value, 180);
  assert.notStrictEqual(done.output[7], raw[7]);
  assert.deepEqual(done.report.decisions.map(decision => decision.rowId), ['toy-8']);
});

test('F2 44c018 consolidated: deletion and fan-out cannot export a copy even with a reviewed fix', () => {
  const raw = toyRows();
  assertWranglingConsolidated(raw, request(8, 'correct', 14));
});

test('F2 4c6b8a original: reviewed quarantine versus a no-cleaning comparison', () => {
  const raw = toyRows();
  const quarantine = request(8, 'quarantine');
  const untreated = replayToyCleaning(raw);
  assert.deepEqual(untreated.output, raw);
  assert.equal(replayToyCleaning(raw, { requests: [quarantine] }).exportAllowed, false);
  const done = apply(raw, request(7, 'keep'), quarantine);
  assert.deepEqual(done.report.quarantined, ['toy-8']);
  assert.equal(done.output.find(row => row.id === 'toy-7').value, 80);
  assert.equal(done.output.some(row => row.id === 'toy-8'), false);
  assert.deepEqual(done.report.before, untreated.report.after);
  assert.deepEqual([done.report.before.denominator, done.report.before.mean, done.report.after.denominator, done.report.after.mean], [8, 40, 7, 20]);
  assert.equal(raw[7].value, 180);
});

test('F2 4c6b8a consolidated: separately replay correction with explicit missingness and a blocked projection', () => {
  const result = assertWranglingConsolidated(toyRows(), request(8, 'correct', 11));
  assert.deepEqual(result.report.quarantined, []);
});

const withTypeConflict = () => Object.freeze([...toyRows(), Object.freeze({ id: 'toy-11', applicable: true, value: '12' })]);

test('F2 673226 original: propose inferred-type correction, block unapproved deletion, bind authorized report', () => {
  const raw = withTypeConflict();
  const recode = request(11, 'correct', 12);
  const remove = request(7, 'delete');
  const denied = replayToyCleaning(raw, { requests: [recode, remove], reviews: [review(raw, recode)] });
  assert.deepEqual(denied.proposals, [
    { rowId: 'toy-11', action: 'correct', reason: 'inferred-type-conflict', value: 12 },
    { rowId: 'toy-7', action: 'delete', reason: 'rare-valid' },
  ]);
  assert.deepEqual([denied.issues, denied.output, denied.report], [['unapproved-deletion'], null, null]);
  const authorized = apply(raw, recode);
  assert.equal(raw[10].value, '12');
  assert.equal(authorized.output[10].value, 12);
  assert.equal(authorized.report.decisions[0].reviewId, 'toy-11-review');
  assert.equal(authorized.report.outputSha256, digest(authorized.output));
  assert.deepEqual([authorized.report.before.denominator, authorized.report.after.denominator], [8, 9]);
});

test('F2 673226 consolidated: authorized typed result preserves zero and blank; deletion or duplication blocks export', () => {
  assertWranglingConsolidated(withTypeConflict(), request(11, 'correct', 12));
});
