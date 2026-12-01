import assert from 'node:assert/strict';
import test from 'node:test';
import { checkpointStructure, resumeStructure } from '../../../skills/research-evidence-extraction/scripts/check-held-structure-checkpoints.mjs';
import { compareField, inspectProposal, replayProposals } from '../../../skills/research-evidence-extraction/scripts/check-literal-extraction-proposals.mjs';
import { inspectRegions } from '../../../skills/research-evidence-extraction/scripts/check-declared-image-regions.mjs';
import { mapBioCSpan } from '../../../skills/research-evidence-extraction/scripts/check-bioc-byte-spans.mjs';
import { sha256 } from '../../../skills/research-evidence-extraction/scripts/structured-evidence-primitives.mjs';

const source = { id: 'fixture-sensor', text: '✦ Fictional sensor\nrating: 4 V.\noperating: 2 V at bench idle.' };
const pin = sha256(source.text);
const ratingLocator = { sourceId: source.id, sha256: pin, start: 19, end: 31 };
const operatingLocator = { sourceId: source.id, sha256: pin, start: 32, end: 61 };
const malformed = '{"field":';
const estimate = '{"field":"estimate","value":9,"unit":"V"}';
const rating = JSON.stringify({ field: 'rating', value: 4, unit: 'V', locator: ratingLocator });
const verifiedRating = { state: 'verified-literal', field: 'rating', value: 4, unit: 'V',
  locator: ratingLocator, excerpt: 'rating: 4 V.' };

const sections = [
  { id: 'results', elements: [
    { id: 'T1', kind: 'reference', text: 'See T1.' },
    { id: 'T1', kind: 'caption', text: 'T1 Lamp counts' }
  ] },
  { id: 'appendix', elements: [{ id: 'T1', kind: 'table', text: 'A | 4' }] }
];
const loc = (sourceSha256, section, kind, end) => ({ sourceSha256, section, element: 'T1', kind, start: 0, end });
const persisted = input => JSON.parse(JSON.stringify(checkpointStructure(input, 1)));

function groundedConsolidated() {
  assert.deepEqual(inspectProposal(malformed, source), { state: 'malformed-json' });
  assert.deepEqual(inspectProposal(estimate, source), { state: 'unsupported', field: 'estimate' });
  assert.deepEqual(inspectProposal(rating, source), verifiedRating);
  assert.equal(inspectProposal(JSON.stringify({ ...JSON.parse(rating), value: 5 }), source).state, 'unsupported');
  assert.equal(inspectProposal(rating, { ...source, text: source.text + '\n' }).state, 'unsupported');
}

test('F-265 original d125: schema failure, uncited proposal, and supported field', () => {
  const observations = [malformed, '{"field":"rating","value":"4"}', estimate, rating]
    .map(raw => inspectProposal(raw, source));
  assert.deepEqual(observations, [{ state: 'malformed-json' }, { state: 'invalid-schema' },
    { state: 'unsupported', field: 'estimate' }, verifiedRating]);
});

test('F-265 original fb99: two tries exhausted; neither estimate nor third proposal accepted', () => {
  assert.deepEqual(replayProposals([malformed, estimate, rating], source), {
    state: 'unresolved', exhausted: true, accepted: null,
    attempts: [{ state: 'malformed-json' }, { state: 'unsupported', field: 'estimate' }]
  });
  assert.equal(replayProposals([malformed, rating], source).accepted.excerpt, 'rating: 4 V.');
});

test('F-265 consolidated S-a5f: malformed, unsupported and exact supported locator', groundedConsolidated);

test('F-265 original 285b: resumed reference and later table locators, caption-only unresolved', () => {
  const checkpoint = persisted(sections);
  const [row] = resumeStructure(sections, checkpoint).references;
  assert.deepEqual(row.reference, loc(checkpoint.sourceSha256, 'results', 'reference', 7));
  assert.deepEqual(row.table, loc(checkpoint.sourceSha256, 'appendix', 'table', 5));
  const partial = [sections[0], { id: 'appendix', elements: [] }];
  const partialCheckpoint = persisted(partial);
  assert.deepEqual(resumeStructure(partial, partialCheckpoint).references, [{ id: 'T1',
    reference: loc(partialCheckpoint.sourceSha256, 'results', 'reference', 7),
    caption: loc(partialCheckpoint.sourceSha256, 'results', 'caption', 14), table: null,
    state: 'unresolved', reason: 'caption-only' }]);
});

test('F-265 original e09f: chapter split retains table/caption link; changed revision cannot resume', () => {
  const checkpoint = persisted(sections);
  const replay = resumeStructure(sections, checkpoint);
  assert.equal(replay.split, 1);
  const [row] = replay.references;
  assert.deepEqual([row.id, row.caption, row.table, row.state], ['T1',
    loc(checkpoint.sourceSha256, 'results', 'caption', 14), loc(checkpoint.sourceSha256, 'appendix', 'table', 5), 'located']);
  const changed = [sections[0], { id: 'appendix', elements: [{ id: 'T1', kind: 'table', text: 'A | 7' }] }];
  assert.throws(() => resumeStructure(changed, checkpoint), /stale source digest/);
});

test('F-265 consolidated S-a878: linked split, stale pin, caption-only state', () => {
  const checkpoint = persisted(sections);
  const [row] = resumeStructure(sections, checkpoint).references;
  assert.deepEqual([row.caption.section, row.table.section, row.state], ['results', 'appendix', 'located']);
  assert.throws(() => resumeStructure(sections, { ...checkpoint, sourceSha256: '0'.repeat(64) }), /stale source digest/);
  const partial = [sections[0], { id: 'appendix', elements: [] }];
  const [captionOnly] = resumeStructure(partial, persisted(partial)).references;
  assert.deepEqual([captionOnly.state, captionOnly.reason, captionOnly.caption.section, captionOnly.table],
    ['unresolved', 'caption-only', 'results', null]);
  assert.throws(() => resumeStructure(sections, { ...checkpoint, before: [] }), /checkpoint locator mismatch/);
});

const image = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="100">' +
  '<defs><filter id="b"><feGaussianBlur stdDeviation="3"/></filter></defs>' +
  '<text x="8" y="25">−4 V₂</text><text x="68" y="25" filter="url(#b)">idle</text>' +
  '<text x="8" y="75">Lamp count 6</text></svg>');
const regionManifest = { imageSha256: sha256(image), regions: [
  { id: 'upper', box: [0, 0, 240, 45], reference: '−4 V₂ idle', transcription: '4 V ?', blurred: true },
  { id: 'lower', box: [0, 50, 240, 45], reference: 'Lamp count 6', transcription: 'Lamp count 6', blurred: false }
] };

test('F-b76 original 644d: synthetic image pin, blurred word and unaffected region', () => {
  const [upper, lower] = inspectRegions(image, regionManifest);
  assert.deepEqual(upper.locator, { imageSha256: regionManifest.imageSha256, region: 'upper', box: [0, 0, 240, 45] });
  assert.deepEqual([upper.transcription, upper.uncertainty, upper.state], ['4 V ?', 'blurred-word', 'pending-visual-review']);
  assert.deepEqual(lower, { locator: { imageSha256: regionManifest.imageSha256, region: 'lower', box: [0, 50, 240, 45] },
    transcription: 'Lamp count 6', discrepancies: [], state: 'unchanged', uncertainty: null });
  assert.throws(() => inspectRegions(Buffer.concat([image, Buffer.from('\n')]), regionManifest), /image digest mismatch/);
});

test('F-b76 consolidated S-a320: both dropped symbols flagged, clear region retained, blur pending', () => {
  const [upper, lower] = inspectRegions(image, regionManifest);
  assert.deepEqual(upper.discrepancies, ['dropped-minus-sign', 'dropped-subscript']);
  assert.deepEqual([upper.transcription, upper.state, lower.transcription, lower.state],
    ['4 V ?', 'pending-visual-review', 'Lamp count 6', 'unchanged']);
});

const bioc = { id: 'fictional-pmid-1', passages: [
  { infons: { section_type: 'INTRO' }, offset: 0, text: 'Fixture notes' },
  { infons: { section_type: 'RESULTS' }, offset: 100, text: 'A🟡 café' }
] };
const span = { pmid: 'fictional-pmid-1', section: 'RESULTS', startByte: 101, endByte: 111 };

test('F-b76 original 5392: reject mismatched PMID; pin mapped Unicode span and leave missing section unresolved', () => {
  assert.throws(() => mapBioCSpan(bioc, { ...span, pmid: 'fictional-pmid-2' }), /record ID mismatch/);
  assert.deepEqual(mapBioCSpan(bioc, span), { state: 'located', excerpt: '🟡 café', locator: {
    sourceId: bioc.id, sourceSha256: sha256(JSON.stringify(bioc)), section: 'RESULTS', startByte: 101,
    endByte: 111, start: 1, end: 7, offsetUnit: 'section-relative Unicode code points' } });
  assert.deepEqual(mapBioCSpan(bioc, { ...span, section: 'DISCUSSION' }),
    { state: 'unresolved', reason: 'missing-section-mapping', locator: null });
});

test('F-b76 consolidated S-a581: local ID gate, exact Unicode boundaries, unresolved missing mapping', () => {
  assert.throws(() => mapBioCSpan({ ...bioc, id: 'fictional-pmid-3' }, span), /record ID mismatch/);
  const result = mapBioCSpan(bioc, { ...span, startByte: 106 });
  assert.deepEqual([result.excerpt, result.locator.start, result.locator.end], ['café', 3, 7]);
  assert.deepEqual(mapBioCSpan(bioc, { ...span, startByte: 102 }),
    { state: 'unresolved', reason: 'invalid-offset-mapping', locator: null });
  assert.deepEqual(mapBioCSpan(bioc, { ...span, section: 'METHODS' }),
    { state: 'unresolved', reason: 'missing-section-mapping', locator: null });
});

test('F-b76 original 60a4: rating, conditional operating value, missing unit and ungrounded field', () => {
  assert.deepEqual(inspectProposal(rating, source), verifiedRating);
  const operating = { field: 'operating', value: 2, unit: 'V', condition: 'bench idle', locator: operatingLocator };
  assert.deepEqual(inspectProposal(JSON.stringify(operating), source),
    { state: 'verified-literal', ...operating, excerpt: 'operating: 2 V at bench idle.' });
  assert.deepEqual(inspectProposal(JSON.stringify({ ...operating, unit: undefined }), source),
    { state: 'missing-unit', field: 'operating' });
  assert.deepEqual(inspectProposal(JSON.stringify({ ...operating, condition: 'bench active' }), source),
    { state: 'unsupported', field: 'operating' });
  assert.deepEqual(inspectProposal(estimate, source), { state: 'unsupported', field: 'estimate' });
});

test('F-b76 original 8128: three documents retain per-cell provenance and blanks', () => {
  const ambiguous = { id: 'fixture-ambiguous', text: 'rating: 7 V.\nrating: 8 V.' };
  const locator = (start, end) => ({ sourceId: ambiguous.id, sha256: sha256(ambiguous.text), start, end });
  const candidates = [locator(0, 12), locator(13, 25)];
  const proposals = candidates.map((locator, i) => JSON.stringify({ field: 'rating', unit: 'V', value: 7 + i, locator }));
  assert.deepEqual(compareField('rating', [{ source, proposals: [rating] }, { source: ambiguous, proposals },
    { source: { id: 'fixture-absent', text: 'No rating field in this fixture.' }, proposals: [] }]), [
    { sourceId: source.id, field: 'rating', value: 4, locator: ratingLocator,
      reviewerState: 'source-matched', candidates: [ratingLocator] },
    { sourceId: ambiguous.id, field: 'rating', value: null, locator: null, reviewerState: 'needs-review', candidates },
    { sourceId: 'fixture-absent', field: 'rating', value: null, locator: null, reviewerState: 'not-found', candidates: [] }
  ]);
});

test('F-b76 consolidated S-a5f: malformed, unsupported and exact supported locator', groundedConsolidated);
