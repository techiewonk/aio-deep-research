import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { replayHeldMetadata, verifyNumericProof } from '../../../skills/research-bibliography-management/scripts/check-held-doi-metadata-and-numeric-first-use.mjs';

const paper = '10.99999/fictional-card-index';
const dataset = '10.99999/fictional-card-index-data';
const cslMedia = 'application/vnd.citationstyles.csl+json';
const risMedia = 'application/x-research-info-systems';
const title = 'An index of colored cards';
const author = [{ family: 'Quill', given: 'Ari' }];
const issued = { 'date-parts': [[2024]] };
const held = (id, requestedFormat, contentType, body, attributes = {}) => ({
  id, requestedDoi: paper, requestedFormat, status: 200, contentType, body: Buffer.from(body), ...attributes,
});
const csl = (id, resolvedDoi = paper) => held(id, 'csl-json', cslMedia,
  JSON.stringify({ DOI: resolvedDoi, title, author, issued }));
const ris = (id, resolvedDoi = paper) => held(id, 'ris', risMedia,
  ['TY  - JOUR', `DO  - ${resolvedDoi}`, `TI  - ${title}`, 'PY  - 2024', 'AU  - Quill, Ari', 'ER  - ', ''].join('\r\n'));
const crossref = (id, observedTitle) => held(id, 'crossref-json', 'Application/JSON; charset=utf-8',
  JSON.stringify({ status: 'ok', 'message-type': 'work', message: { DOI: paper, title: [observedTitle], author, issued } }, null, 2) + '\n');
const directedDataset = held('data', 'datacite-json', 'application/vnd.api+json', JSON.stringify({
  data: { type: 'dois', id: dataset, attributes: {
    doi: dataset, titles: [{ title: 'The card index data' }], types: { resourceTypeGeneral: 'Dataset' },
    publisher: 'Fictional Stationery Archive', version: '1', publicationYear: 2024,
    relatedIdentifiers: [{ relatedIdentifier: paper, relatedIdentifierType: 'DOI', relationType: 'IsSupplementTo' }],
  } },
}), { requestedDoi: dataset });
const outcomes = report => report.responses.map(({ outcome, reason }) => [outcome, reason ?? null]);
function checkReceipts(report, input) {
  assert.equal(report.identityConfirmed, false);
  assert.deepEqual(report.responses.map(({ id, requestedDoi, requestedFormat, contentType, status, bodySha256 }) =>
    [id, requestedDoi, requestedFormat, contentType, status, bodySha256]),
  input.map(({ id, requestedDoi, requestedFormat, contentType, status, body }) =>
    [id, requestedDoi, requestedFormat, contentType, status, createHash('sha256').update(body).digest('hex')]));
}

test('numeric first use follows citation order and repeated keys share a number and one reference', () => {
  const proof = {
    style: 'vancouver-first-use@1',
    paragraphs: [
      { id: 'first', citations: [{ key: 'tile', number: 1 }, { key: 'card', number: 2 }] },
      { id: 'second', citations: [{ key: 'tile', number: 1 }] },
    ],
    referenceKeys: ['tile', 'card'],
  };
  assert.deepEqual(verifyNumericProof(proof), { style: proof.style, findings: [] });
  assert.deepEqual(verifyNumericProof({ ...proof, referenceKeys: ['tile', 'card', 'tile'] }).findings,
    [{ code: 'duplicate-reference', key: 'tile' }]);
  assert.deepEqual(verifyNumericProof({ ...proof, paragraphs: [proof.paragraphs[0],
    { id: 'second', citations: [{ key: 'tile', number: 3 }] }] }).findings,
  [{ code: 'stale-first-use-number', paragraphId: 'second', index: 0, key: 'tile', observed: 3, expected: 1 }]);
});

test('Crossref-shaped title conflict and failed fallback both survive as hashed observations', () => {
  const input = [crossref('primary', title), crossref('prior', 'A different card title'),
    held('fallback', 'crossref-json', 'text/plain', 'Service unavailable\r\n', { status: 503 })];
  const report = replayHeldMetadata(input);
  checkReceipts(report, input);
  assert.deepEqual(outcomes(report), [['accepted', null], ['accepted', null], ['rejected', 'http-status']]);
  assert.deepEqual(report.responses[0].metadata, { doi: paper, title, year: 2024, authors: author });
  assert.equal(report.responses[1].metadata.title, 'A different card title');
  assert.deepEqual(report.conflicts, [{ doi: paper, field: 'title', responseIds: ['primary', 'prior'] }]);
});

test('held CSL and RIS preserve representation; unavailable, wrong media and wrong DOI are distinct', () => {
  const input = [csl('csl'), ris('ris'), { ...ris('wrong-media'), contentType: cslMedia },
    ris('wrong-doi', dataset), { ...ris('alternate-unavailable'), status: 406, body: Buffer.from('Not available') },
    directedDataset];
  const report = replayHeldMetadata(input);
  checkReceipts(report, input);
  assert.deepEqual(outcomes(report), [['accepted', null], ['accepted', null], ['rejected', 'media-type'],
    ['rejected', 'doi-mismatch'], ['rejected', 'http-status'], ['accepted', null]]);
  assert.deepEqual(report.responses[0].metadata, report.responses[1].metadata);
  assert.deepEqual(report.conflicts, []);
  assert.deepEqual(report.responses[5].metadata.relations, [{ fromDoi: dataset, type: 'IsSupplementTo', toDoi: paper }]);
});

test('malformed extra formats do not yield metadata and original bytes remain bounded', () => {
  const input = [{ ...ris('malformed-ris'), body: Buffer.from('TY  - JOUR\n') },
    held('malformed-crossref', 'crossref-json', 'application/json', '{invalid')];
  const report = replayHeldMetadata(input);
  checkReceipts(report, input);
  assert.deepEqual(outcomes(report), [['rejected', 'invalid-metadata'], ['rejected', 'invalid-metadata']]);
  assert.ok(report.responses.every(receipt => !Object.hasOwn(receipt, 'metadata')));
  assert.throws(() => replayHeldMetadata([{ ...ris('over-limit'), body: Buffer.alloc(65537) }]), /Invalid held response envelope/);
});
