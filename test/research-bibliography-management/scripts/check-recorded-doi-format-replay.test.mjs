import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { replayRecordedDoi } from '../../../skills/research-bibliography-management/scripts/check-recorded-doi-format-replay.mjs';

const dataset = '10.99999/toy-paper-folding-data';
const paper = '10.99999/toy-paper-folding';
const other = '10.99999/toy-unrelated';
const title = 'Folding paper squares';
const datacite = (returnedDoi = dataset) => ({
  id: 'dataset', requestedDoi: dataset, requestedFormat: 'datacite-json', status: 200,
  contentType: 'application/vnd.api+json', body: Buffer.from(JSON.stringify({ data: {
    id: returnedDoi, type: 'dois', attributes: {
      doi: returnedDoi, titles: [{ title }], types: { resourceTypeGeneral: 'Dataset' }, publisher: 'Toy Archive',
      version: '2.1', publicationYear: 2027,
      relatedIdentifiers: [{ relatedIdentifier: paper, relatedIdentifierType: 'DOI', relationType: 'IsSupplementTo' }],
    },
  } })),
});
const bibtex = () => ({
  id: 'bib', requestedDoi: `https://doi.org/${paper.toUpperCase()}`, requestedFormat: 'bibtex', status: 200,
  contentType: 'Application/X-BibTeX; charset=UTF-8', body: Buffer.from([
    '@article{Folding,', `  doi = {${paper}},`, `  title = {${title}},`,
    '  year = {2026},', '  author = {Fold, Iris and Sheet, Jules},', '}', '',
  ].join('\r\n')),
});
const csl = (returnedDoi = paper) => ({
  id: 'csl', requestedDoi: paper, requestedFormat: 'csl-json', status: 200,
  contentType: 'application/vnd.citationstyles.csl+json', body: Buffer.from(JSON.stringify({
    DOI: returnedDoi, title, issued: { 'date-parts': [[2027, 2]] }, author: [{ family: 'Fold', given: 'Iris' }],
  }, null, 2) + '\n'),
});
const wrongMedia = () => ({ ...csl(), id: 'html', contentType: 'text/html', body: Buffer.from('<p>Not a JSON reply</p>') });
const fallback = () => ({ ...csl(), id: 'fallback', status: 503, contentType: 'text/plain', body: Buffer.from('Synthetic unavailable\r\n') });
const conflictReplay = () => [csl(), bibtex(), fallback()];
const outcomes = ({ responses }) => responses.map(({ id, outcome, reason }) => [id, outcome, reason ?? null]);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const relation = { fromDoi: dataset, type: 'IsSupplementTo', toDoi: paper };
const assertRawEvidence = (report, input) => {
  assert.deepEqual(report.responses.map(({ id, bodySha256 }) => [id, bodySha256]),
    input.map(({ id, body }) => [id, digest(body)]));
};
const assertWithheld = (report, input) => {
  assertRawEvidence(report, input);
  assert.equal(report.identityConfirmed, false);
  assert.deepEqual(outcomes(report), [
    ['csl', 'accepted', null], ['bib', 'accepted', null], ['fallback', 'rejected', 'http-status'],
  ]);
  assert.equal(report.responses[2].status, 503);
};

// Exact criterion digests in packet order; original and consolidated checks are separate.
test('4d8a411e original: normalize DataCite dataset, version and directed paper link; refuse replacement DOI', () => {
  const checked = replayRecordedDoi([datacite()]);
  assert.deepEqual(checked.responses[0].metadata, {
    doi: dataset, title, year: 2027, resourceType: 'Dataset', repository: 'Toy Archive', version: '2.1', relations: [relation],
  });
  assert.deepEqual(outcomes(replayRecordedDoi([datacite(other)])), [['dataset', 'rejected', 'doi-mismatch']]);
});

test('4d8a411e consolidated: accept exact DataCite bytes; distinguish media and DOI failure; retain direction', () => {
  const input = [datacite(), { ...datacite(other), id: 'other' }, { ...datacite(), id: 'media', contentType: 'text/html' }];
  const report = replayRecordedDoi(input);
  assert.deepEqual(outcomes(report), [
    ['dataset', 'accepted', null], ['other', 'rejected', 'doi-mismatch'], ['media', 'rejected', 'media-type'],
  ]);
  assertRawEvidence(report, input);
  assert.deepEqual(report.responses[0].metadata.relations, [relation]);
});

test('5adf0022 original: hold three hashed replies with differing ordered authors and a failure', () => {
  const input = conflictReplay();
  const report = replayRecordedDoi(input);
  assertWithheld(report, input);
  assert.deepEqual(report.responses.slice(0, 2).map(({ metadata }) => metadata.authors), [
    [{ family: 'Fold', given: 'Iris' }], [{ family: 'Fold', given: 'Iris' }, { family: 'Sheet', given: 'Jules' }],
  ]);
  assert.deepEqual(report.conflicts.find(({ field }) => field === 'authors'),
    { doi: paper, field: 'authors', responseIds: ['csl', 'bib'] });
});

test('5adf0022 consolidated: retain raw fallback and author-conflict evidence without identity confirmation', () => {
  const input = conflictReplay();
  const report = replayRecordedDoi(input);
  assertWithheld(report, input);
  assert.ok(report.conflicts.some(({ field }) => field === 'authors'));
});

test('b5ab508b original: of three responses accept only exact BibTeX, reject HTML-for-JSON and wrong DOI', () => {
  const input = [bibtex(), wrongMedia(), csl(other)];
  const report = replayRecordedDoi(input);
  assert.deepEqual(outcomes(report), [
    ['bib', 'accepted', null], ['html', 'rejected', 'media-type'], ['csl', 'rejected', 'doi-mismatch'],
  ]);
  assert.equal(report.responses[0].metadata.doi, paper);
  assertRawEvidence(report, input);
});

test('b5ab508b consolidated: keep exact response hash, typed relation direction and distinct rejection reasons', () => {
  const input = [bibtex(), wrongMedia(), csl(other), datacite()];
  const report = replayRecordedDoi(input);
  assertRawEvidence(report, input);
  assert.deepEqual(outcomes(report), [
    ['bib', 'accepted', null], ['html', 'rejected', 'media-type'], ['csl', 'rejected', 'doi-mismatch'], ['dataset', 'accepted', null],
  ]);
  assert.deepEqual(report.responses[3].metadata.relations, [relation]);
});

test('b634d2cb original: preserve requested formats and detect conflicting issued years alongside failed fallback', () => {
  const report = replayRecordedDoi(conflictReplay());
  assert.deepEqual(report.responses.map(({ requestedFormat, status }) => [requestedFormat, status]),
    [['csl-json', 200], ['bibtex', 200], ['csl-json', 503]]);
  assert.deepEqual(report.responses.slice(0, 2).map(({ metadata }) => metadata.year), [2027, 2026]);
  assert.deepEqual(report.conflicts.find(({ field }) => field === 'year'), { doi: paper, field: 'year', responseIds: ['csl', 'bib'] });
  assert.equal(report.responses[2].reason, 'http-status');
});

test('b634d2cb consolidated: retain raw fallback and year-conflict evidence without identity confirmation', () => {
  const input = conflictReplay();
  const report = replayRecordedDoi(input);
  assertWithheld(report, input);
  assert.ok(report.conflicts.some(({ field }) => field === 'year'));
});

test('malformed bytes are hashed before rejection; oversized bodies are refused', () => {
  const input = [{ ...csl(), body: Buffer.from([0xff]) }];
  const report = replayRecordedDoi(input);
  assertRawEvidence(report, input);
  assert.deepEqual(outcomes(report), [['csl', 'rejected', 'invalid-metadata']]);
  assert.throws(() => replayRecordedDoi([{ ...csl(), body: Buffer.alloc(65537) }]), /Invalid held response envelope/);
});
