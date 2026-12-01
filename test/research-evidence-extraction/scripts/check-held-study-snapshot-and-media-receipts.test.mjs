import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { compareImaging, compareOpenings, extractStudy, snapshotReceipt, verifyBrightPixel }
  from '../../../skills/research-evidence-extraction/scripts/check-held-study-snapshot-and-media-receipts.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
function artifact(source) {
  const bytes = Buffer.from(JSON.stringify(source));
  return { bytes, sha256: sha(bytes) };
}
const changed = (held, from, to) => ({ ...held, bytes: Buffer.from(held.bytes.toString().replace(from, to)) });

// A synthetic paper on sorting wooden shapes, with repeated outcome names across two experiments.
const paper = artifact({ id: 'shape-paper', revision: 'r3', table: { id: 'T2', page: 6, label: 'A-5', rows: [
  { row: 2, experiment: 'circle-sort', outcomes: { rejects: { status: 'reported', value: 0 },
    variance: { status: 'unreported' }, calibration: { status: 'unavailable' } } },
  { row: 3, experiment: 'triangle-sort', outcomes: { rejects: { status: 'reported', value: 3 },
    variance: { status: 'not-applicable' } } },
] } });
const studyLocator = row => ({ sourceId: 'shape-paper', revision: 'r3', sha256: paper.sha256, page: 6, label: 'A-5', table: 'T2', row });
const crossLink = { experiment: 'circle-sort', row: 3, outcome: 'rejects' };

test('study original: shared table retains the two row links and rejects a wrong experiment', () => {
  const requests = [{ experiment: 'circle-sort', row: 2, outcome: 'rejects' },
    { experiment: 'triangle-sort', row: 3, outcome: 'rejects' }];
  assert.deepEqual(extractStudy(paper, requests), [
    { experiment: 'circle-sort', outcome: 'rejects', status: 'reported', value: 0, locator: studyLocator(2) },
    { experiment: 'triangle-sort', outcome: 'rejects', status: 'reported', value: 3, locator: studyLocator(3) },
  ]);
  assert.throws(() => extractStudy(paper, [requests[0], crossLink]), /belongs to another experiment/);
  assert.throws(() => extractStudy(changed(paper, 'A-5', 'A-6'), requests), /digest mismatch/);
});

test('study and imaging consolidated: reject the cross-link and retain three different missing states', () => {
  assert.throws(() => extractStudy(paper, [crossLink]), /belongs to another experiment/);
  assert.deepEqual(extractStudy(paper, [
    { experiment: 'circle-sort', row: 2, outcome: 'variance' },
    { experiment: 'circle-sort', row: 2, outcome: 'calibration' },
    { experiment: 'triangle-sort', row: 3, outcome: 'variance' },
  ]), [
    { experiment: 'circle-sort', outcome: 'variance', status: 'unreported', locator: studyLocator(2) },
    { experiment: 'circle-sort', outcome: 'calibration', status: 'unavailable', locator: studyLocator(2) },
    { experiment: 'triangle-sort', outcome: 'variance', status: 'not-applicable', locator: studyLocator(3) },
  ]);
  assert.throws(() => extractStudy(paper, [{ experiment: 'triangle-sort', row: 3, outcome: 'calibration' }]), /no recorded state/);
});

test('imaging original: same-name nonmedical metrics with incompatible units or splits cannot be compared', () => {
  const common = { sampleSet: 'wooden-shapes', modality: 'line-scan-camera', task: 'edge-localization', evidenceStage: 'benchmark' };
  const leftMetric = { name: 'edge-error', definition: 'Mean absolute displacement from the marked edge.', unit: 'pixels', split: 'holdout', page: 2, label: '2' };
  const left = artifact({ ...common, id: 'shape-camera-a', revision: 'v1', metric: leftMetric });
  for (const patch of [{ unit: 'millimeters' }, { split: 'training' }, { unit: 'millimeters', split: 'training' }, {}]) {
    const rightMetric = { ...leftMetric, page: 3, label: 'B-1', ...patch };
    const right = artifact({ ...common, id: 'shape-camera-b', revision: 'v2', metric: rightMetric });
    const result = compareImaging(left, right);
    assert.deepEqual(result.reports, [[leftMetric, 'shape-camera-a', 'v1', left], [rightMetric, 'shape-camera-b', 'v2', right]]
      .map(([{ page, label, ...metric }, sourceId, revision, { sha256 }]) => ({ ...common, ...metric,
        definitionLocator: { sourceId, revision, sha256, page, label, section: 'metric-definition' } })));
    assert.deepEqual(result.differences, Object.keys(patch));
    assert.equal(result.comparison, Object.keys(patch).length ? 'withheld' : 'compatible-as-recorded');
    assert.equal(result.deploymentInference, 'unsupported-by-benchmark');
  }
});

const fields = ['summary', 'details', 'internalNote', 'footer'];
const pageSeed = { id: 'shape-display', revision: 's1', capturedAt: '2025-02-03T14:15:16.000Z',
  values: { summary: '', internalNote: 'FAKE-SENSITIVE-SNAPSHOT-VALUE' }, blocked: ['details'] };
const pageA = artifact(pageSeed);
const pageB = artifact({ ...pageSeed, revision: 's2', capturedAt: '2025-02-04T10:00:00.000Z',
  values: { summary: '', details: '', internalNote: 'DIFFERENT-FAKE-SENSITIVE-VALUE', footer: 'shape-display' }, blocked: [] });

test('snapshot original: report two supplied saved revisions, capture times, locators and coverage', () => {
  const receipts = [pageA, pageB].map(page => snapshotReceipt(page, fields));
  assert.deepEqual(receipts.map(({ sourceId, revision, sha256, capturedAt, coverage }) => ({ sourceId, revision, sha256, capturedAt, coverage })), [
    { sourceId: 'shape-display', revision: 's1', sha256: pageA.sha256, capturedAt: '2025-02-03T14:15:16.000Z',
      coverage: { observed: 2, expected: 4, status: 'partial' } },
    { sourceId: 'shape-display', revision: 's2', sha256: pageB.sha256, capturedAt: '2025-02-04T10:00:00.000Z',
      coverage: { observed: 4, expected: 4, status: 'complete' } },
  ]);
  assert.deepEqual(receipts.map(receipt => receipt.observations.find(row => row.locator === '/values/details')?.status),
    ['inaccessible', 'observed-empty']);
  assert.doesNotMatch(JSON.stringify(receipts), /FAKE-SENSITIVE/);
});

test('snapshot consolidated: status-only fields preserve locators without leaking captured values', () => {
  const receipt = snapshotReceipt(pageA, fields);
  assert.deepEqual(receipt.observations, [
    { locator: '/values/summary', status: 'observed-empty' },
    { locator: '/values/details', status: 'inaccessible' },
    { locator: '/values/internalNote', status: 'observed-present' },
    { locator: '/values/footer', status: 'not-captured' },
  ]);
  assert.equal(receipt.revision, 's1');
  assert.equal(receipt.sha256, pageA.sha256);
  assert.doesNotMatch(JSON.stringify(receipt), /FAKE-SENSITIVE/);
  assert.throws(() => snapshotReceipt(changed(pageA, 's1', 's9'), fields), /digest mismatch/);
  assert.throws(() => snapshotReceipt(artifact({ ...pageSeed, blocked: ['summary'] }), fields), /invalid saved snapshot/);
});

const caption = 'Bright corner on the shape card';
const cues = [{ startMs: 0, endMs: 500, text: caption }, { startMs: 500, endMs: 1500, text: caption }];
const openingA = artifact({ id: 'shape-clip-a', revision: 'a1', cues, frames: [{ atMs: 250, pixels: '0000ff00' }] });
const openingB = artifact({ id: 'shape-clip-b', revision: 'b4', cues: [{ startMs: 0, endMs: 2000, text: caption }] });
const untimed = artifact({ id: 'shape-notes', revision: 'n2', transcript: 'UNTIMED OPENING ABOUT GEOMETRY' });
const aPin = { sourceId: 'shape-clip-a', revision: 'a1', sha256: openingA.sha256 };
const bPin = { sourceId: 'shape-clip-b', revision: 'b4', sha256: openingB.sha256 };
const nPin = { sourceId: 'shape-notes', revision: 'n2', sha256: untimed.sha256 };

test('media original: contemporaneous opening intervals bind to exact revisions; untimed comparison is withheld', () => {
  const timed = compareOpenings(openingA, openingB);
  assert.equal(timed.status, 'intervals-compared');
  assert.equal(timed.durationDifferenceMs, 500);
  assert.deepEqual(timed.openings.map(({ duplicateCaptions, ...opening }) => opening), [
    { ...aPin, interval: { startMs: 0, endMs: 1500 } },
    { ...bPin, interval: { startMs: 0, endMs: 2000 } },
  ]);
  const withheld = compareOpenings(openingA, untimed);
  assert.equal(withheld.status, 'withheld-untimed-source');
  assert.ok(!Object.hasOwn(withheld, 'durationDifferenceMs'));
  assert.deepEqual(withheld.openings[1], { ...nPin, interval: null, duplicateCaptions: [] });
  assert.doesNotMatch(JSON.stringify(withheld), /UNTIMED OPENING/);
});

test('media consolidated: repeats are flagged and caption claims require actual pinned frame bytes', () => {
  const compared = compareOpenings(openingA, openingB);
  assert.deepEqual(compared.openings[0].duplicateCaptions, [{
    original: { ...aPin, cue: 1, startMs: 0, endMs: 500 }, duplicate: { ...aPin, cue: 2, startMs: 500, endMs: 1500 },
  }]);
  assert.deepEqual(compared.openings[1].duplicateCaptions, []);
  const request = { atMs: 250, x: 0, y: 1 };
  assert.deepEqual(verifyBrightPixel(openingB, request), { status: 'withheld-no-frame' });
  assert.deepEqual(verifyBrightPixel(openingA, { ...request, atMs: 249 }), { status: 'withheld-no-frame' });
  const verified = verifyBrightPixel(openingA, request);
  assert.deepEqual(verified, { status: 'verified-bright-pixel', locator: { ...aPin, ...request, frameSha256: sha(Buffer.from([0, 0, 255, 0])) } });
  assert.equal(verifyBrightPixel(openingA, { ...request, x: 1 }).status, 'not-supported-by-frame');
  assert.throws(() => verifyBrightPixel(changed(openingA, '0000ff00', '00000000'), request), /digest mismatch/);
  assert.ok(!JSON.stringify([compared, verified]).includes(caption));
});
