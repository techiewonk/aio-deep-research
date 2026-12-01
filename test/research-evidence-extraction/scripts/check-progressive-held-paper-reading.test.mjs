import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readHeldPaper } from '../../../skills/research-evidence-extraction/scripts/check-progressive-held-paper-reading.mjs';

const paperId = 'synthetic-tile-count';
const title = 'Synthetic Tile Count';
const paper = {
  paperId, version: 'v2',
  metadataSha256: 'de82fb62d8d70411d12d36497a4a3996e0ff743122d148e742460f248b0361aa',
  headingsSha256: '6c5bc881f77130d30a21ef62f899a3a924adb85a5f6fb78f711ec2dab6f807b3',
};
const earlier = {
  paperId, version: 'v1',
  metadataSha256: '8813981dc3d30b5e8bb7750e05882ff4fb0d2b916ddf4dfcd4e4ea6bac0d56b5',
  headingsSha256: 'e8114df8e961b88c513ebb2e4d3d853b50d8837943b4575221e05d4c7fdfcfc9',
};
const passageSha256 = '22760addd6e2999ebb66b22ace7d2fb37d222ce8e8db083c94f87dffa9017ddf';
const earlierPassageSha256 = 'dd2c7b841dad1abdd8f9d6e969c6960ce3e9add6a38edeccc5b494d4242512ff';
const identity = { id: 'q1', query: 'What is the title of this held version?', kind: 'identity' };
const evidence = { id: 'q2', query: 'What did Methods report and what can we verify about Limitations?',
  kind: 'passages', sectionIds: ['methods', 'limitations'] };
const key = (level, sectionId, version = 'v2') => ({ paperId, version, level, ...(sectionId ? { sectionId } : {}) });
const traceRow = (level, sha256, sectionId, status = 'verified') => ({ ...key(level, sectionId), sha256, status });
const metadataRow = traceRow('metadata', paper.metadataSha256);
const indexRow = traceRow('heading-index', paper.headingsSha256);
const locator = { heading: '2. Methods', page: 3, paragraph: 2 };

function fixture() {
  const metadata = version => JSON.stringify({ schemaVersion: 1, paperId, version, title });
  const index = (version, sections) => JSON.stringify({ schemaVersion: 1, paperId, version, sections });
  const records = new Map([
    [key('metadata'), metadata('v2')],
    [key('heading-index'), index('v2', [{ sectionId: 'methods', ...locator, passageSha256 }])],
    [key('exact-passage', 'methods'), 'We counted 12 blue tiles on the second pass.\n'],
    [key('metadata', null, 'v1'), metadata('v1')],
    [key('heading-index', null, 'v1'), index('v1', [{ sectionId: 'limitations', heading: '3. Limitations',
      page: 4, paragraph: 1, passageSha256: earlierPassageSha256 }])],
    [key('exact-passage', 'limitations', 'v1'), 'Only the west tray was checked.\n'],
  ].map(([route, contents]) => [JSON.stringify(route), Buffer.from(contents, 'utf8')]));
  const calls = [];
  function read(route) {
    calls.push(route);
    return records.get(JSON.stringify(route)) ?? null;
  }
  return { calls, read, records };
}

const base = question => ({ schemaVersion: 1, paperId, version: 'v2', question, metadata: { title } });
const methods = { sectionId: 'methods', locator, passageSha256, excerpt: 'We counted 12 blue tiles on the second pass.\n',
  status: 'located', support: 'not-reviewed' };
const limitations = { sectionId: 'limitations', status: 'unknown', reason: 'section-not-in-held-index' };

test('on one held version, identity reads only metadata; evidence escalates via heading to exact passage without a version swap', () => {
  const { calls, read } = fixture();
  assert.deepEqual(readHeldPaper({ paper, question: identity, read }), {
    ...base(identity), trace: [metadataRow], stopReason: 'identity-confirmed', sections: [],
  });
  assert.deepEqual(calls, [key('metadata')]);

  const { sectionIds, ...question } = evidence;
  assert.deepEqual(readHeldPaper({ paper, question: evidence, read }), {
    ...base(question), trace: [metadataRow, indexRow, traceRow('exact-passage', passageSha256, 'methods')],
    stopReason: 'requested-evidence-unresolved', sections: [methods, limitations],
  });
  assert.deepEqual(calls, [key('metadata'), key('metadata'), key('heading-index'), key('exact-passage', 'methods')]);

  // The decoy revision really can answer the missing section, but only with its own explicit pin.
  const olderReceipt = readHeldPaper({ paper: earlier, question: { ...evidence, sectionIds: ['limitations'] }, read });
  assert.equal(olderReceipt.version, 'v1');
  assert.deepEqual(olderReceipt.sections, [{ sectionId: 'limitations', locator: { heading: '3. Limitations', page: 4, paragraph: 1 },
    passageSha256: earlierPassageSha256, excerpt: 'Only the west tray was checked.\n', status: 'located', support: 'not-reviewed' }]);
  assert.equal(olderReceipt.stopReason, 'passages-located');
});

test('distinguishes an unavailable heading index from a missing section and does not look elsewhere', () => {
  const { calls, read, records } = fixture();
  records.delete(JSON.stringify(key('heading-index')));
  const receipt = readHeldPaper({ paper, question: evidence, read });
  assert.equal(receipt.stopReason, 'requested-evidence-unresolved');
  assert.deepEqual(receipt.trace, [metadataRow, traceRow('heading-index', paper.headingsSha256, null, 'unavailable')]);
  assert.deepEqual(receipt.sections, ['methods', 'limitations'].map(sectionId => ({ sectionId,
    status: 'unknown', reason: 'heading-index-unavailable' })));
  assert.deepEqual(calls, [key('metadata'), key('heading-index')]);
});

test('keeps the verified heading locator when the exact passage is unavailable', () => {
  const { calls, read, records } = fixture();
  records.delete(JSON.stringify(key('exact-passage', 'methods')));
  const receipt = readHeldPaper({ paper, question: evidence, read });
  assert.equal(receipt.stopReason, 'requested-evidence-unresolved');
  assert.deepEqual(receipt.trace, [metadataRow, indexRow, traceRow('exact-passage', passageSha256, 'methods', 'unavailable')]);
  assert.deepEqual(receipt.sections, [{ sectionId: 'methods', locator, status: 'unknown', reason: 'held-passage-unavailable' }, limitations]);
  assert.deepEqual(calls, [key('metadata'), key('heading-index'), key('exact-passage', 'methods')]);
});

test('rejects an index from another version even if its digest matches the supplied pin', () => {
  const { calls, read, records } = fixture();
  records.set(JSON.stringify(key('heading-index')), records.get(JSON.stringify(key('heading-index', null, 'v1'))));
  assert.throws(() => readHeldPaper({ paper: { ...paper, headingsSha256: earlier.headingsSha256 }, question: evidence, read }),
    { message: 'heading-index record does not identify the pinned paper version.' });
  assert.deepEqual(calls, [key('metadata'), key('heading-index')]);
});

test('rejects modified passage bytes rather than returning the changed excerpt', () => {
  const { calls, read, records } = fixture();
  records.set(JSON.stringify(key('exact-passage', 'methods')), Buffer.from('We counted 12 blue tiles on the second pass.'));
  assert.throws(() => readHeldPaper({ paper, question: evidence, read }),
    { message: 'exact-passage record does not match the pinned digest.' });
  assert.deepEqual(calls, [key('metadata'), key('heading-index'), key('exact-passage', 'methods')]);
});
