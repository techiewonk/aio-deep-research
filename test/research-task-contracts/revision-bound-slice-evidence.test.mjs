import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  parsePinnedRecord, reconcileSliceEvidence, staleReferences, unitReadiness, reviewUnits, reviewAggregation,
} from '../../skills/research-task-contracts/scripts/check-revision-bound-slice-evidence.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(JSON.stringify(value));
const plan = {
  schemaVersion: 1,
  requirements: [{ id: 'r-import', slice: 'import' }, { id: 'r-validate', slice: 'validate' }, { id: 'r-export', slice: null }],
  slices: [
    { id: 'import', owner: 'mia', revision: 'import-v2', subjectSha256: '7b90b6c82d45cab1f3b5f170e4b90c5545cd08cf90f6e6c28877b72e54da852b', check: 'check-import' },
    { id: 'validate', owner: 'ren', revision: 'validate-v2', subjectSha256: 'ec75f1bc739bcd3152b74a55c792294f2e67f2aa385db15aca121a73c740fa35', check: 'check-validation' },
  ],
};
const planPin = 'f39864317fb969638826ff1ef9a41f3f57a279d01ab54df1ec5f304b3f8f8887';
const receiptPin = '7228b6d460958726b19de5b8c8f31335aeaf719c89e601edadff80d0a3aba67d';

const importRows = input => {
  assert.match(input, /^(?:[1-9][0-9]?\n){1,4}$/);
  return input.trimEnd().split('\n').map(Number);
};
const mean = rows => rows.reduce((sum, value) => sum + value, 0) / rows.length;
const currentInput = '2\n4\n';
const previousInput = '2\n';
function smokeSpine(input) {
  const rows = importRows(input);
  const normalized = rows.map(seconds => ({ seconds }));
  return { rows: normalized.length, meanSeconds: mean(normalized.map(row => row.seconds)) };
}
function passingReceipts() {
  const imported = importRows(currentInput);
  assert.deepEqual(imported, [2, 4]);
  assert.deepEqual(smokeSpine(currentInput), { rows: 2, meanSeconds: 3 });
  assert.deepEqual(smokeSpine(previousInput), { rows: 1, meanSeconds: 2 });
  const validated = imported.join(',');
  assert.equal(validated, '2,4');
  assert.ok(validated.split(',').map(Number).every(Number.isSafeInteger));
  const pass = (id, slice, revision, subject, check) => ({ id, slice, revision, subjectSha256: sha(subject), check, outcome: 'pass' });
  return [pass('import-now', 'import', 'import-v2', currentInput, 'check-import'),
    pass('validate-now', 'validate', 'validate-v2', validated, 'check-validation'),
    pass('import-old', 'import', 'import-v1', previousInput, 'check-import')];
}
const reconcile = (receipts = passingReceipts(), pin = receiptPin) =>
  reconcileSliceEvidence(encode(plan), planPin, encode({ schemaVersion: 1, receipts }), pin);
const expectedCoverage = [
  { requirement: 'r-import', slice: 'import', owner: 'mia', state: 'covered', receipt: 'import-now' },
  { requirement: 'r-validate', slice: 'validate', owner: 'ren', state: 'covered', receipt: 'validate-now' },
  { requirement: 'r-export', slice: null, owner: null, state: 'unowned', receipt: null },
];
function assertSharedClosure() {
  assert.deepEqual(reconcile(), { currentPassingSliceIds: ['import', 'validate'], staleReceiptIds: ['import-old'],
    mismatchedReceiptIds: [], coverage: expectedCoverage });
}

// Every original fixture independently asserts the shared consolidated outcome.
test('static README command points to the retired export entry, not the current one', () => {
  const { modules, documents } = parsePinnedRecord(encode({ modules: ['import', 'validate', 'export'], documents: [
    { file: 'README.md', text: '# Synthetic guide\ncommand: export-v1 --local\ncommand: export-v2 --local\n' },
  ] }), '102fc8dedca9daae832e81f34188ce5d512095d2bf113759568e9b8e37e012fd');
  const passing = new Set(reconcile().currentPassingSliceIds);
  assert.deepEqual(modules.map(module => [module, passing.has(module)]), [['import', true], ['validate', true], ['export', false]]);
  assert.deepEqual(staleReferences({ retired: 'export-v1 --local', current: 'export-v2 --local', kind: 'command', slice: 'export' }, documents),
    { locations: ['README.md:2'], upstreamReviewProposal: null });
  assertSharedClosure();
});

test('changed interface finds both stale references and proposes upstream review without approval', () => {
  const docs = parsePinnedRecord(encode([{ file: 'notebook.txt', text: 'Cell 1\nendpoint: read_v1\n' },
    { file: 'runbook.md', text: '# Workflow\nExample\nendpoint: read_v1\nendpoint: read_v2\n' }]),
  'b71befa16fd491102aa194080772de2ef5777c796cdd48f9c87fe59066a18ea0');
  const change = parsePinnedRecord(encode({ retired: 'read_v1', current: 'read_v2', kind: 'endpoint', slice: 'import' }),
    'b4afce2f607f5d5d8824803b277c7cfe9c728a550d9b6ff16b704acb1d5d48c6');
  assert.deepEqual(staleReferences(change, docs), {
    locations: ['notebook.txt:2', 'runbook.md:3'], upstreamReviewProposal: { slice: 'import', approved: false },
  });
  assertSharedClosure();
});

const loadUnitRows = () => parsePinnedRecord(encode({ rows: [2, 4] }),
  '34ee6ccdeadef3612a814d1f57f95849c4c29a80da1346754587824feae59c05').rows;
const measurement = (slice, file, value, unit) => ({ slice, file, text: `Synthetic result\nmean: ${value}${unit ? ` ${unit}` : ''}\n` });
const normalize = rows => rows.map(seconds => seconds * 1000);

test('unresolved units hold normalization; final review detects downstream stale adoption', () => {
  const expected = { id: 'normalize-units', slice: 'normalize', revision: 'normalize-v2', value: 'ms' };
  const decision = { id: 'normalize-units', slice: 'normalize', revision: 'normalize-v2', value: 'ms' };
  const rows = loadUnitRows();
  const normalizeAfterDecision = record => unitReadiness(expected, record) === 'decision-current' ? normalize(rows) : null;
  assert.equal(normalizeAfterDecision(null), null);
  assert.equal(normalizeAfterDecision({ ...decision, value: 's' }), null);
  assert.equal(normalizeAfterDecision({ ...decision, slice: 'summarize' }), null);
  const normalized = normalizeAfterDecision(decision);
  assert.deepEqual(normalized, [2000, 4000]);
  const first = measurement('normalize', 'normalized.txt', mean(normalized), 'ms');
  const stale = measurement('summarize', 'summary.txt', mean(rows), 's');
  assert.deepEqual(reviewUnits(expected, decision, [first, stale]), { status: 'blocked', findings: [
    { slice: 'summarize', location: 'summary.txt:2', unit: 's', code: 'stale-unit' },
  ] });
  assert.deepEqual(reviewUnits(expected, decision, [first, measurement('summarize', 'summary.txt', mean(normalized), 'ms')]),
    { status: 'checks-match', findings: [] });
  assertSharedClosure();
});

test('joins graph declarations to exact current receipt coverage, including named owners and an unowned requirement', () => {
  const pinned = parsePinnedRecord(encode(plan), planPin);
  const graph = { schemaVersion: 1, requirements: pinned.requirements.map(({ id }) => ({ id, mandatory: true })),
    tasks: pinned.slices.map(({ id }) => ({ id, prerequisites: [], acceptance: pinned.requirements.filter(req => req.slice === id)
      .map(req => ({ requirementId: req.id, observation: 'Pinned synthetic rows', expected: 'Two rows' })) })) };
  const script = fileURLToPath(new URL('../../skills/research-task-contracts/scripts/check-delivery-graph.mjs', import.meta.url));
  const input = encode(graph);
  const checked = spawnSync(process.execPath, [script], { input, encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 });
  assert.ifError(checked.error);
  assert.equal(checked.stderr, '');
  assert.equal(checked.status, 1, checked.stdout);
  const declared = JSON.parse(checked.stdout);
  assert.equal(declared.inputSha256, sha(input));
  assert.deepEqual(declared.missingCoverage, ['r-export']);
  assert.deepEqual(declared.coverage.map(({ requirementId, taskIds }) => [requirementId, taskIds]),
    expectedCoverage.map(({ requirement, slice }) => [requirement, slice === null ? [] : [slice]]));
  assertSharedClosure();
  const [current, validation, stale] = passingReceipts();
  const staleOnly = reconcile([validation, stale], 'd47f0f7ce985374d896a95b76922dc40d30f985c5f6dee7a9033b0e0ce7db4af');
  const wrongSubject = reconcile([{ ...current, subjectSha256: stale.subjectSha256 }, validation, stale],
    '0397df34d781d42fc32338b34af7ebdd5e8ab452ac163dd2c454224a3d7a369a');
  for (const view of [staleOnly, wrongSubject]) {
    assert.deepEqual(view.currentPassingSliceIds, ['validate']);
    assert.deepEqual(view.staleReceiptIds, ['import-old']);
    assert.deepEqual(view.coverage, [{ ...expectedCoverage[0], state: 'unverified', receipt: null }, ...expectedCoverage.slice(1)]);
  }
  assert.deepEqual(wrongSubject.mismatchedReceiptIds, ['import-now']);
});

test('an undeclared aggregation blocks sign-off until the first summary slice has its exact decision and negative check', () => {
  const subject = encode({ groups: [[2], [4, 6, 8]] });
  const subjectSha256 = 'a731028e770e08334988998afde371a3b4decc5fc0aea5de23ea08f18c1f4182';
  const { groups } = parsePinnedRecord(subject, subjectSha256);
  const expected = { id: 'choose-aggregation', slice: 'first-summary', revision: 'summary-v2', value: 'pooled',
    subjectSha256, observed: 5, alternative: 4 };
  const decision = { id: 'choose-aggregation', slice: 'first-summary', revision: 'summary-v2', value: 'pooled' };
  const negative = { decisionId: decision.id, slice: decision.slice, revision: decision.revision, subjectSha256: sha(subject),
    observed: mean(groups.flat()), alternative: mean(groups.map(mean)) };
  assert.deepEqual(reviewAggregation(expected, null, null), { status: 'blocked', findings: [
    'missing-scoped-aggregation-decision', 'missing-linked-aggregation-counterexample',
  ] });
  for (const candidate of [null, { ...decision, slice: 'later-summary' }, { ...decision, revision: 'summary-v1' }]) {
    assert.deepEqual(reviewAggregation(expected, candidate, negative), { status: 'blocked', findings: ['missing-scoped-aggregation-decision'] });
  }
  for (const candidate of [null, { ...negative, slice: 'later-summary' }, { ...negative, decisionId: 'different-choice' },
    { ...negative, revision: 'summary-v1' }, { ...negative, observed: negative.alternative }]) {
    assert.deepEqual(reviewAggregation(expected, decision, candidate), { status: 'blocked', findings: ['missing-linked-aggregation-counterexample'] });
  }
  assert.deepEqual(reviewAggregation(expected, decision, negative), { status: 'checks-match', findings: [] });
  assertSharedClosure();
});

test('runs a two-row spine before elaboration and finds an omitted label in actual final renderer output', () => {
  const expected = { id: 'renderer-units', slice: 'renderer', revision: 'renderer-v2', value: 'ms' };
  const decision = { id: 'renderer-units', slice: 'renderer', revision: 'renderer-v2', value: 'ms' };
  // Provisional seconds in the spine are not a decision about the final output.
  assert.equal(sha(currentInput), parsePinnedRecord(encode(plan), planPin).slices[0].subjectSha256);
  const provisional = smokeSpine(currentInput);
  assert.deepEqual(provisional, { rows: 2, meanSeconds: 3 });
  let renderCount = 0;
  function render(record, label) {
    if (unitReadiness(expected, record) !== 'decision-current') return null;
    renderCount++;
    return measurement('renderer', 'report.txt', provisional.meanSeconds * 1000, label);
  }
  assert.equal(render(null, null), null);
  assert.equal(render({ ...decision, revision: 'renderer-v1' }, null), null);
  assert.equal(renderCount, 0);
  const omission = render(decision, null);
  assert.equal(renderCount, 1);
  assert.deepEqual(reviewUnits(expected, decision, [omission]), { status: 'blocked', findings: [
    { slice: 'renderer', location: 'report.txt:2', unit: null, code: 'missing-unit' },
  ] });
  assert.deepEqual(reviewUnits(expected, decision, [render(decision, 'ms')]), { status: 'checks-match', findings: [] });
  assertSharedClosure();
});

test('rejects overlong, tampered, and ambiguously serialized evidence instead of emitting closure', () => {
  assert.throws(() => parsePinnedRecord(encode(plan), receiptPin), /pin mismatch/);
  for (const bytes of [Buffer.from('{"x":1,"\\u0078":2}'), Buffer.from('{"x":1,"x":2}'), Buffer.from([255]), Buffer.from('{')]) {
    assert.throws(() => parsePinnedRecord(bytes, sha(bytes)), /UTF-8 JSON without duplicate keys/);
  }
  const overlong = Buffer.alloc(16 * 1024 + 1);
  assert.throws(() => parsePinnedRecord(overlong, sha(overlong)), /at most 16 KiB/);
  const [first, second] = passingReceipts();
  const invalid = encode({ schemaVersion: 1, receipts: [first, second, { ...first, id: 'duplicate-pass' }] });
  assert.throws(() => reconcileSliceEvidence(encode(plan), planPin, invalid, sha(invalid)), /Multiple matching current receipts/);
});
