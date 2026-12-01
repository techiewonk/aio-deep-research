import assert from 'node:assert/strict';
import test from 'node:test';
import {
  identifierCrosswalk, annotationReceipt, strictFiscalReceipt, stagedInventoryReceipt, referenceConditionReceipt,
  intakeReceipt, recordedExtractReceipt, linkedMediaReceipt,
} from '../../skills/research-dataset-collection/scripts/check-held-dataset-intake-and-provenance-receipts.mjs';
import { teachingCrosswalkReceipt } from '../../skills/research-dataset-collection/scripts/check-saved-catalog-subset-and-identifiers.mjs';

const scope = 'fictional-human-reference';
const hit = (recordId, alias, extra = {}) => ({ recordId, alias, scope, status: 'active', ...extra });
const attempt = (provider, release, hits, status = 'returned') => ({ provider, release, hits, status });
const lookup = (id, ...attempts) => ({ id, scope, attempts });

test('held identifier attempts preserve disagreement, unavailable coverage and independent results', () => {
  const results = identifierCrosswalk([
    lookup('ref-A', attempt('catalog-A', 'r2', [hit('ref-A', 'alias-one')]),
      attempt('catalog-B', 'r7', [hit('ref-A', 'alias-two')]), attempt('catalog-C', 'r1', [], 'unavailable')),
    lookup('ref-B', attempt('catalog-A', 'r2', [hit('ref-B', 'alias-three')]),
      attempt('catalog-B', 'r7', [hit('ref-B', 'alias-three')])),
    lookup('ref-C', attempt('catalog-A', 'r2', [hit('ref-C', 'alias-four', { status: 'retired', replacementId: 'ref-D' })])),
    lookup('shared-name', attempt('catalog-A', 'r2', [hit('ref-E', 'shared-name'), hit('ref-F', 'shared-name'),
      hit('ref-Z', 'shared-name', { scope: 'fictional-other-species' })])),
    lookup('foreign-name', attempt('catalog-A', 'r2', [hit('ref-Z', 'foreign-name', { scope: 'fictional-other-species' })])),
    lookup('unknown-name', attempt('catalog-A', 'r2', [])),
    lookup('unavailable-name', attempt('catalog-C', 'r1', [], 'unavailable')),
    lookup('partial-name', attempt('catalog-A', 'r2', [hit('ref-G', 'partial-name')]),
      attempt('catalog-C', 'r1', [], 'unavailable')),
  ]);
  const [ambiguous, matched, retired, shared, outside, missing, unavailable, partial] = results;
  assert.deepEqual(results.map(row => row.status), [
    'ambiguous', 'matched', 'retired-with-replacement', 'ambiguous', 'out-of-scope', 'no-match', 'unavailable', 'unavailable',
  ]);
  assert.deepEqual(results.map(row => row.id), ['ref-A', 'ref-B', 'ref-C', 'shared-name', 'foreign-name',
    'unknown-name', 'unavailable-name', 'partial-name']);
  assert.equal(ambiguous.needsAdjudication, true);
  assert.equal(ambiguous.resolvedAlias, null);
  assert.deepEqual(ambiguous.candidates.map(row => [row.alias, row.provenance]), [
    ['alias-one', { provider: 'catalog-A', release: 'r2', recordId: 'ref-A', field: 'alias' }],
    ['alias-two', { provider: 'catalog-B', release: 'r7', recordId: 'ref-A', field: 'alias' }],
  ]);
  assert.deepEqual(ambiguous.coverage[2], { provider: 'catalog-C', release: 'r1', status: 'unavailable' });
  assert.equal(matched.resolvedAlias, 'alias-three');
  assert.equal(retired.resolvedAlias, null);
  assert.equal(retired.candidates[0].replacementId, 'ref-D');
  assert.deepEqual(shared.candidates.map(row => [row.recordId, row.provenance.release]), [['ref-E', 'r2'], ['ref-F', 'r2']]);
  assert.equal(shared.resolvedAlias, null);
  for (const result of [outside, missing, unavailable]) assert.deepEqual(result.candidates, []);
  assert.equal(partial.candidates.length, 1);
  assert.equal(partial.resolvedAlias, null);
});

test('the existing teaching crosswalk keeps same-alias hits separate at the requested release', () => {
  const seed = { release: 'r3', alias: 'alias-Q' };
  const rows = [
    { ...seed, id: 'ref-Q1', review: 'reviewed', reference: { id: 'xref-Q1', revision: 'index-r1' } },
    { ...seed, id: 'ref-Q2', review: 'unreviewed', reference: null },
    { ...seed, release: 'r2', id: 'ref-Q1', review: 'reviewed', reference: { id: 'xref-old', revision: 'index-r2' } },
  ];
  assert.deepEqual(teachingCrosswalkReceipt('r3', 'index-r2', rows.filter(row => row.alias === 'alias-Q')), [
    { id: 'ref-Q1', review: 'reviewed', release: 'r3', targetRevision: 'index-r2',
      referenceId: 'xref-Q1', referenceRevision: 'index-r1', status: 'stale' },
    { id: 'ref-Q2', review: 'unreviewed', release: 'r3', targetRevision: 'index-r2',
      referenceId: null, referenceRevision: null, status: 'missing' },
  ]);
});

test('a fictional reference position requires explicit build selection', () => {
  const annotations = [{ release: 'r1', build: 'toy-A', position: 2 }, { release: 'r2', build: 'toy-B', position: 9 }];
  const rows = annotations.map(row => ({ ...row, accession: 'mock-ref-1' }));
  assert.deepEqual(annotationReceipt(rows, 'mock-ref-1'), { accession: 'mock-ref-1', build: null, annotations,
    status: 'build-required', selected: null });
  assert.deepEqual(annotationReceipt(rows, 'mock-ref-1', 'toy-B').selected, annotations[1]);
  assert.equal(annotationReceipt(rows, 'mock-ref-1', 'toy-C').status, 'no-match');
  assert.equal(annotationReceipt([...rows, { ...rows[1], release: 'r3' }], 'mock-ref-1', 'toy-B').status, 'ambiguous-build');
});

test('fiscal receipt retains fiscal definition and units, rejects duplicates and requires a terminal page', () => {
  const meta = { fiscalYear: 'oct-through-sep', amountUnit: 'credits' };
  const first = { ...meta, number: 1, terminal: false, rows: [{ period: '2030-10', amount: 0 }] };
  const second = { ...meta, number: 2, terminal: true, rows: [{ period: '2030-11', amount: 7 }] };
  assert.deepEqual(strictFiscalReceipt([first, second]), { status: 'complete', ...meta, rows: [...first.rows, ...second.rows] });
  for (const [amount, reason] of [[0, 'duplicate-period'], [4, 'conflicting-period']]) {
    const result = strictFiscalReceipt([first, { ...second, rows: [{ period: '2030-10', amount }] }]);
    assert.deepEqual([result.status, result.reason, result.rows, result.fiscalYear, result.amountUnit],
      ['failed', reason, null, meta.fiscalYear, meta.amountUnit]);
  }
  const { terminal, ...noTerminal } = second;
  for (const pages of [[first], [first, noTerminal]]) {
    assert.deepEqual(strictFiscalReceipt(pages), { status: 'incomplete', reason: 'terminal-evidence-absent', rows: null, ...meta });
  }
});

test('held inventory separates placeholders, missing paths and unexpected members without unpacking', () => {
  const available = path => ({ path, state: 'available' });
  const paths = ['files/a.txt', 'files/b.txt', 'files/c.txt', 'manifest.txt'];
  const complete = paths.map(available);
  const placeholder = { path: paths[1], state: 'placeholder' };
  assert.deepEqual(stagedInventoryReceipt(paths, [complete[0], placeholder, complete[3], available('files/extra.txt')]), {
    status: 'incomplete', replayPerformed: false,
    members: paths.map((path, index) => ({ path, status: ['available-as-recorded', 'placeholder-unavailable', 'missing',
      'available-as-recorded'][index] })), unexpected: [available('files/extra.txt')],
  });
  assert.equal(stagedInventoryReceipt(paths.slice(0, 2), [complete[0], placeholder]).status, 'incomplete');
  assert.equal(stagedInventoryReceipt(paths, complete).status, 'complete-as-recorded');
  assert.throws(() => stagedInventoryReceipt(['../extra.txt'], []), /invalid fixture entry/i);
});

test('inert reference rows convert only documented units and keep both provenance records', () => {
  const first = { id: 'toy-1', citation: 'note-A', condition: 'baseline-A', calculationRevision: 'r1', value: 9000, unit: 'mJ' };
  const second = { id: 'toy-2', citation: 'note-B', condition: 'baseline-B', value: 2, unit: 'J' };
  const result = referenceConditionReceipt([first, second]);
  assert.deepEqual(result, { records: [{ ...first, joules: 9 }, { ...second, calculationRevision: null, joules: 2 }],
    reasons: ['reference-condition-mismatch', 'calculation-revision-missing'], status: 'ranking-withheld' });
  assert.deepEqual(referenceConditionReceipt([first, { ...second, calculationRevision: 'r2' }]).reasons,
    ['reference-condition-mismatch']);
  assert.deepEqual(referenceConditionReceipt([first, { ...second, condition: first.condition }]).reasons,
    ['calculation-revision-missing']);
  assert.equal(referenceConditionReceipt([first, { ...second, unit: 'unknown' }]).records[1].joules, null);
});

test('declared CSV produces counts, not row values, independently of the filename', () => {
  const fixture = { format: 'csv', content: 'item,unit\nprivate-looking-fiction,m\nmock-2,\nmock-3,unexpected-unit\n',
    checks: [{ column: 'unit', unit: 'm', required: true }] };
  const expected = { status: 'profiled', shape: { rows: 3, columns: 2 },
    checks: [{ column: 'unit', expectedUnit: 'm', missing: 1, unitMismatch: 1 }] };
  assert.deepEqual(intakeReceipt({ ...fixture, filename: 'held.csv' }), expected);
  assert.deepEqual(intakeReceipt({ ...fixture, filename: 'held.txt' }), expected);
  assert.deepEqual(intakeReceipt({ format: 'binary', content: new Uint8Array([0, 255]) }), { status: 'unsupported' });
  assert.deepEqual(intakeReceipt({ ...fixture, content: 'item,unit\n"mock,1",m' }), { status: 'unsupported' });
});

test('cached evidence reconciles query, schema, snapshot, coverage, grain and disclosure independently', () => {
  const left = { id: 'cached-A', schemaRevision: 'schema-1', snapshotId: 'snapshot-A', querySha256: 'a'.repeat(64),
    outputSha256: 'c'.repeat(64), rows: 2, coverage: 'complete' };
  const right = { ...left, id: 'cached-B' };
  const grain = [{ personId: 'fictional-1', month: '2030-10', subgroup: 'public' },
    { personId: 'fictional-2', month: '2030-10', subgroup: 'public' }];
  const run = (changes, qa = grain) => recordedExtractReceipt(left, { ...right, ...changes }, 'schema-1', qa);
  const capped = run({ schemaRevision: 'schema-2', querySha256: 'b'.repeat(64), coverage: 'capped' });
  assert.equal(capped.status, 'failed');
  assert.equal(capped.right.completeness, 'incomplete');
  assert.equal(capped.right.rowState, 'partial-count');
  assert.deepEqual(capped.reasons, ['schema-revision-mismatch', 'query-provenance-not-matched', 'incomplete-coverage']);
  assert.equal(capped.outputIdentity, 'same');
  assert.equal(capped.replayEquivalence, 'not-established');
  const changed = run({ snapshotId: 'snapshot-B' });
  assert.deepEqual(changed.snapshotIds, ['snapshot-A', 'snapshot-B']);
  assert.deepEqual(changed.reasons, ['different-snapshots-require-explanation']);
  assert.equal(changed.queryProvenance, 'same');
  assert.equal(changed.replayEquivalence, 'not-established');
  const blocked = run({}, [grain[0], { ...grain[0], subgroup: 'suppressed' }]);
  assert.deepEqual(blocked.reasons, ['duplicate-person-month', 'suppressed-subgroup']);
  assert.equal(blocked.status, 'release-blocked');
  assert.equal(run({}, grain.slice(0, 1)).status, 'release-blocked');
  const clean = run({});
  assert.equal(clean.status, 'local-structural-pass');
  assert.equal(clean.releaseAuthorization, 'not-established');
  assert.equal(clean.replayPerformed, false);
});

test('linked media receipt attributes each distinct recorded state without opening media', () => {
  const rows = [
    { sourceRecordId: 'mock-A', mediaId: 'media-A', kind: 'image', state: 'available' },
    { sourceRecordId: 'mock-B', mediaId: 'media-B', kind: 'attachment', state: 'denied' },
    { sourceRecordId: 'mock-C', mediaId: 'media-C', kind: 'video', state: 'truncated' },
  ];
  assert.deepEqual(linkedMediaReceipt(rows), rows.map(({ state, ...rest }) => ({ ...rest, status: state })));
});
