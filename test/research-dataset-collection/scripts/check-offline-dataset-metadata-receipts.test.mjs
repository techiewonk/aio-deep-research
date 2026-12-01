import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { repositoryReceipt, reconcileCachedExtracts, measureCompatibility, microdataReceipt } from
  '../../../skills/research-dataset-collection/scripts/check-offline-dataset-metadata-receipts.mjs';
import * as legacy from '../../../skills/research-dataset-collection/scripts/check-offline-dataset-metadata-receipts.mjs';
import * as check from '../../../skills/research-dataset-collection/scripts/check-offline-dataset-metadata-receipts.mjs';

test('legacy module re-exports the complete canonical namespace with identical bindings', () => {
  assert.deepEqual(Object.keys(legacy), Object.keys(check));
  for (const name of Object.keys(check)) assert.strictEqual(legacy[name], check[name], name);
});

const file = (fileId, access = 'public') => ({ fileId, filename: 'tile-counts.csv', access });
const record = (repository, datasetId, recordId, version, kind, files, confirmedId) =>
  ({ repository, datasetId, recordId, version, kind, files, confirmedId });
const zenodo = [
  record('zenodo', 'mock-z-family', 'mock-z-family', 'concept', 'concept', [], 'mock-concept'),
  record('zenodo', 'mock-z-family', 'mock-z-one', '1', 'release', [file('mock-z-file1')], 'mock-z-release1'),
  record('zenodo', 'mock-z-family', 'mock-z-two', '2', 'release', [file('mock-z-file2')], 'mock-z-release2'),
  record('zenodo', 'mock-z-family', 'mock-z-draft', '3', 'draft', [file('mock-z-file3')], 'mock-draft-only'),
];
const figshare = [
  record('figshare', 'mock-f-family', 'mock-f-draft', '0', 'draft', [file('mock-f-file0')], 'mock-draft-only'),
  record('figshare', 'mock-f-family', 'mock-f-public', '1', 'release', [file('mock-f-file1')], 'mock-f-release1'),
  record('figshare', 'mock-f-family', 'mock-f-unconfirmed', '2', 'release', [file('mock-f-file2')]),
].map(row => ({ ...row, title: 'Fictional tile inventory' }));
const dataverse = [
  record('dataverse', 'mock-d-dataset-doi', 'mock-d-dataset-doi', '1.0', 'release', [file('mock-d-file1')], 'mock-d-release1'),
  record('dataverse', 'mock-d-dataset-doi', 'mock-d-dataset-doi', '2.0', 'release',
    [file('mock-d-file2'), file('mock-d-file3', 'restricted')], 'mock-d-release2'),
];
const fixtures = [...zenodo, ...figshare, ...dataverse];
const resolve = (repository, recordId, version, fileId) => repositoryReceipt(fixtures, { repository, recordId, version, fileId });

function checkExactReleaseAndRestrictedTwin() {
  const receipt = resolve('dataverse', 'mock-d-dataset-doi', '2.0', 'mock-d-file2');
  assert.equal(receipt.status, 'release-file-as-recorded');
  assert.equal(receipt.record.version, '2.0');
  assert.equal(receipt.record.confirmedId, 'mock-d-release2');
  assert.deepEqual(receipt.file, file('mock-d-file2'));
  assert.deepEqual(receipt.restrictedTwins, [{ recordId: 'mock-d-dataset-doi', version: '2.0', ...file('mock-d-file3', 'restricted') }]);
  const draft = resolve('zenodo', 'mock-z-draft', '3', 'mock-z-file3');
  const concept = resolve('zenodo', 'mock-z-family', 'concept', 'mock-z-file2');
  assert.equal(draft.status, 'draft-not-confirmed');
  assert.equal(concept.status, 'concept-not-confirmed');
  for (const rejected of [draft, concept]) assert.equal(rejected.record.confirmedId, null);
  for (const result of [receipt, draft, concept]) assert.equal(result.transferred, false);
}

test('Zenodo original: exact identities for two releases and draft, not concept or draft confirmation', () => {
  const one = resolve('zenodo', 'mock-z-one', '1', 'mock-z-file1');
  const two = resolve('zenodo', 'mock-z-two', '2', 'mock-z-file2');
  for (const [receipt, suffix] of [[one, '1'], [two, '2']]) {
    assert.equal(receipt.status, 'release-file-as-recorded');
    assert.equal(receipt.record.recordId, suffix === '1' ? 'mock-z-one' : 'mock-z-two');
    assert.equal(receipt.record.version, suffix);
    assert.equal(receipt.record.confirmedId, `mock-z-release${suffix}`);
    assert.equal(receipt.file.fileId, `mock-z-file${suffix}`);
  }
  const draft = resolve('zenodo', 'mock-z-draft', '3', 'mock-z-file3');
  assert.equal(draft.status, 'draft-not-confirmed');
  assert.equal(draft.record.recordId, 'mock-z-draft');
  assert.equal(draft.file.fileId, 'mock-z-file3');
  const concept = resolve('zenodo', 'mock-z-family', 'concept', 'mock-z-file2');
  assert.equal(concept.status, 'concept-not-confirmed');
  assert.equal(concept.file, null);
});
test('Zenodo consolidated: repository identity and restricted twin receipt', checkExactReleaseAndRestrictedTwin);

test('Figshare original: same title and differing file IDs do not turn draft or unconfirmed item into release', () => {
  assert.equal(figshare[0].title, figshare[1].title);
  const draft = resolve('figshare', 'mock-f-draft', '0', 'mock-f-file0');
  const published = resolve('figshare', 'mock-f-public', '1', 'mock-f-file1');
  const unconfirmed = resolve('figshare', 'mock-f-unconfirmed', '2', 'mock-f-file2');
  assert.deepEqual([draft.status, published.status, unconfirmed.status],
    ['draft-not-confirmed', 'release-file-as-recorded', 'release-not-confirmed']);
  assert.deepEqual([draft, published, unconfirmed].map(row => row.record.confirmedId), [null, 'mock-f-release1', null]);
  assert.deepEqual([draft.file.fileId, published.file.fileId], ['mock-f-file0', 'mock-f-file1']);
});
test('Figshare consolidated: repository identity and restricted twin receipt', checkExactReleaseAndRestrictedTwin);

test('Dataverse versions original: same DOI and filename, exact version and file, restriction without transfer', () => {
  const old = resolve('dataverse', 'mock-d-dataset-doi', '1.0', 'mock-d-file1');
  const current = resolve('dataverse', 'mock-d-dataset-doi', '2.0', 'mock-d-file3');
  assert.equal(old.file.filename, current.file.filename);
  assert.deepEqual([old.record.version, old.file.fileId, old.file.access], ['1.0', 'mock-d-file1', 'public']);
  assert.deepEqual([current.record.version, current.file.fileId, current.file.access], ['2.0', 'mock-d-file3', 'restricted']);
  assert.equal(current.transferred, false);
  const wrongVersion = resolve('dataverse', 'mock-d-dataset-doi', '1.0', 'mock-d-file3');
  assert.equal(wrongVersion.status, 'file-absent');
  assert.equal(wrongVersion.file, null);
});
test('Dataverse versions consolidated: repository identity and restricted twin receipt', checkExactReleaseAndRestrictedTwin);

const sha = text => createHash('sha256').update(text).digest('hex');
const extract = { id: 'mock-a', querySha256: sha('mock-query-a'), outputSha256: sha('tiles,0\n'), coverage: 'complete', rows: 1 };
const other = { ...extract, id: 'mock-b', querySha256: sha('mock-query-b') };

test('Cached extract original: different query digests survive equality of outputs; no replay proof', () => {
  const receipt = reconcileCachedExtracts(extract, other);
  assert.deepEqual([receipt.left.querySha256, receipt.right.querySha256], [extract.querySha256, other.querySha256]);
  assert.equal(receipt.left.outputSha256, receipt.right.outputSha256);
  assert.equal(receipt.queryProvenance, 'distinct');
  assert.equal(receipt.outputIdentity, 'same');
  assert.equal(receipt.replayEquivalence, 'not-established');
  assert.equal(receipt.replayPerformed, false);
});
test('Cached extract consolidated: a matching digest does not complete a capped extract', () => {
  const receipt = reconcileCachedExtracts(extract, { ...other, coverage: 'capped', rows: undefined });
  assert.equal(receipt.outputIdentity, 'same');
  assert.equal(receipt.queryProvenance, 'distinct');
  assert.equal(receipt.replayEquivalence, 'not-established');
  assert.deepEqual([receipt.right.completeness, receipt.right.rowState], ['incomplete', 'unknown']);
  const cappedZero = reconcileCachedExtracts(extract, { id: 'mock-capped', coverage: 'capped', rows: 0 });
  assert.deepEqual([cappedZero.right.completeness, cappedZero.right.rowState, cappedZero.right.rows],
    ['incomplete', 'partial-count', 0]);
});
test('Cache states: unknown, absent and failed are not verified zero; matching metadata is not replay', () => {
  const empty = { ...extract, rows: 0, outputSha256: sha('') };
  for (const coverage of ['unknown', 'absent', 'failed']) {
    const receipt = reconcileCachedExtracts(empty, { id: 'mock-missing', coverage });
    assert.deepEqual([receipt.left.rowState, receipt.left.rows], ['verified-zero-as-recorded', 0]);
    assert.deepEqual([receipt.right.rowState, receipt.right.rows, receipt.outputIdentity], [coverage, null, 'unknown']);
  }
  assert.equal(reconcileCachedExtracts(empty, empty).replayEquivalence, 'not-established');
  assert.throws(() => reconcileCachedExtracts(empty, { id: 'mock-unproven', coverage: 'complete', rows: 0 }), TypeError);
});

const estimate = { productCode: 'MOCK-ACS', variableCode: 'MOCK-E1', label: 'Tile count estimate',
  geographyVintage: 'mock-map-v2', geographyLevel: 'mock-district', kind: 'estimate' };
const enumeration = { ...estimate, productCode: 'MOCK-DEC', variableCode: 'MOCK-C1', label: 'Tile count',
  geographyVintage: 'mock-map-v1', kind: 'enumeration' };

test('Census original: similar labels do not erase the estimate/count distinction or permit an unqualified join', () => {
  const result = measureCompatibility(estimate, enumeration);
  assert.deepEqual([result.left, result.right], [estimate, enumeration]);
  assert.equal(result.status, 'join-rejected');
  assert.ok(result.reasons.includes('geography-vintage-mismatch'));
  assert.ok(result.reasons.includes('measure-kind-mismatch'));
  assert.equal(result.joinPerformed, false);
});
test('Census consolidated: the receipt retains both code pairs and geography vintage alone can block the join', () => {
  const result = measureCompatibility(estimate, enumeration);
  assert.deepEqual([result.left, result.right].map(row => [row.productCode, row.variableCode]),
    [['MOCK-ACS', 'MOCK-E1'], ['MOCK-DEC', 'MOCK-C1']]);
  assert.equal(result.status, 'join-rejected');
  const vintageOnly = measureCompatibility(estimate, { ...estimate, geographyVintage: enumeration.geographyVintage });
  assert.equal(vintageOnly.status, 'join-rejected');
  assert.deepEqual(vintageOnly.reasons, ['geography-vintage-mismatch']);
  assert.equal(measureCompatibility(estimate, estimate).status, 'metadata-aligned');
});

const savedA = { requestId: 'mock-a', collection: 'mock-tiles', sample: 'mock-north', variables: ['MOCK-COLOR'],
  codebookRevision: 'mock-book-1', status: 'saved', approval: 'unknown' };
const savedB = { ...savedA, requestId: 'mock-b', sample: 'mock-south', codebookRevision: 'mock-book-2' };
const ready = { ...savedA, status: 'ready', approval: 'approved-as-recorded' };
const pending = { ...savedB, requestId: 'mock-pending', status: 'pending', approval: 'unapproved' };
const matchingExport = { exportId: 'mock-export', requestId: ready.requestId,
  codebook: { sample: savedA.sample, revision: savedA.codebookRevision, collection: savedA.collection } };
const mismatchedExport = { ...matchingExport, codebook: { ...matchingExport.codebook, sample: savedB.sample } };

function checkPending(result) {
  assert.equal(result.status, 'pending-unperformed');
  assert.equal(result.spec.approval, 'unapproved');
  assert.equal(result.export, null);
  assert.equal(result.requestPerformed, false);
  assert.equal(result.transferred, false);
}
function checkSavedSpecs() {
  const saved = [savedA, savedB].map(spec => microdataReceipt(spec));
  assert.deepEqual(saved.map(row => row.spec), [savedA, savedB]);
  assert.deepEqual(saved.map(row => [row.spec.sample, row.spec.codebookRevision]),
    [['mock-north', 'mock-book-1'], ['mock-south', 'mock-book-2']]);
  assert.ok(saved.every(row => row.status === 'saved-unperformed' && !row.requestPerformed));
}
function checkMicrodataConsolidated() {
  checkSavedSpecs();
  const mismatch = microdataReceipt(ready, mismatchedExport);
  assert.equal(mismatch.status, 'codebook-mismatch');
  assert.equal(mismatch.spec.sample, savedA.sample);
  assert.equal(mismatch.export.codebook.sample, savedB.sample);
  assert.equal(mismatch.transferred, false);
  checkPending(microdataReceipt(pending));
}

test('Microdata export original: wrong codebook sample fails; pending action stays unperformed', () => {
  const bad = microdataReceipt(ready, mismatchedExport);
  const good = microdataReceipt(ready, matchingExport);
  assert.equal(bad.status, 'codebook-mismatch');
  assert.equal(good.status, 'matches-as-recorded');
  assert.ok([bad, good].every(row => !row.transferred && !row.requestPerformed));
  checkPending(microdataReceipt(pending));
});
test('Microdata export consolidated: two specs, mismatched ready export, unapproved pending request', checkMicrodataConsolidated);

test('Microdata specifications original: saved samples bind distinct revisions; unapproved request is not performed', () => {
  checkSavedSpecs();
  checkPending(microdataReceipt(pending, matchingExport));
});
test('Microdata specifications consolidated: two specs, mismatched ready export, unapproved pending request', checkMicrodataConsolidated);

test('Microdata evidence: absent export is not a mismatched export or recorded approval', () => {
  assert.equal(microdataReceipt(ready).status, 'export-absent');
  assert.equal(microdataReceipt({ ...ready, approval: 'unknown' }, matchingExport).status, 'ready-approval-not-recorded');
  assert.equal(microdataReceipt(ready, { ...matchingExport, requestId: savedB.requestId }).status, 'request-mismatch');
  assert.equal(microdataReceipt(ready, { ...matchingExport,
    codebook: { ...matchingExport.codebook, revision: savedB.codebookRevision } }).status, 'codebook-mismatch');
});

test('Dataverse access original: serialized version receipt keeps both file identities and access states', () => {
  const receipt = resolve('dataverse', 'mock-d-dataset-doi', '2.0', 'mock-d-file2');
  const saved = JSON.parse(JSON.stringify(receipt));
  assert.equal(saved.record.recordId, 'mock-d-dataset-doi');
  assert.deepEqual([saved.record.version, saved.file, saved.restrictedTwins.length], ['2.0', file('mock-d-file2'), 1]);
  assert.deepEqual(saved.restrictedTwins[0], { recordId: saved.record.recordId, version: saved.record.version,
    ...file('mock-d-file3', 'restricted') });
  assert.equal(saved.transferred, false);
});
test('Dataverse access consolidated: repository identity and restricted twin receipt', checkExactReleaseAndRestrictedTwin);

test('Repository boundaries: missing or ambiguous metadata is not exact identity', () => {
  assert.equal(resolve('dataverse', 'mock-d-dataset-doi', '3.0', 'mock-d-file2').status, 'record-absent');
  const request = { repository: 'zenodo', recordId: 'mock-z-one', version: '1', fileId: 'mock-z-file1' };
  assert.equal(repositoryReceipt([...fixtures, zenodo[1]], request).status, 'ambiguous-record');
  assert.throws(() => repositoryReceipt(fixtures, { ...request, fileId: undefined }), TypeError);
});
