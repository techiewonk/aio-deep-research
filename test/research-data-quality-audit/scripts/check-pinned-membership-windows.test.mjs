import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { auditArchive, auditRecordings, auditTiles, auditSpots, auditSnapshots } from '../../../skills/research-data-quality-audit/scripts/check-archive-recording-tile-and-snapshot-audits.mjs';

const pin = value => {
  const bytes = JSON.stringify(value);
  return { bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
};
const destination = { types: ['card'], fields: ['title'] };
const rows = [
  { id: '001', type: 'card', metadata: { title: 'Amber', annotation: 'Drawer C', tray: 'R' } },
  { id: '002', type: 'card', metadata: { title: 'Indigo' } },
  { id: '003', type: 'map', metadata: { title: 'Jade', legend: 'Squares' } },
  { id: 'same', type: 'card', metadata: {} },
  { id: 'same', type: 'card', metadata: {} },
  { id: 'bad id', type: 'card', metadata: {} },
];
const recA = 'sub-A_task-dots_run-01', recB = 'sub-B_task-dots_run-01';
const recordings = [{ key: recA, duration: 5 }, { key: recB, duration: 4 }];
const sidecars = [{ key: 'task-dots', metadata: { unit: 'ticks', sample: 2 } },
  { key: 'sub-B_task-dots', metadata: { sample: 3 } }, { key: recB, metadata: { sample: 4 } }];
const events = [{ recording: recA, id: 'event-a', onset: 4, duration: 1 },
  { recording: recB, id: 'event-b', onset: 3, duration: 2 }];
const derivatives = [{ recording: recA, id: 'out-a', label: recB }, { recording: recB, id: 'out-b', label: recB }];
const slide = pin({ scale: 4, magnification: 5, grid: [
  ['content', 'background', 'background'], ['content', 'background', 'background'],
] });
const content = { id: 'colored', x: 0, y: 1, w: 1, h: 1, blur: true };
const background = { id: 'blank', x: 1, y: 0, w: 2, h: 1, blur: false };
const overrun = { id: 'edge', x: 2, y: 0, w: 2, h: 1 };

const archive1 = '96556e39336c0cca06c87131f588cba7c969fcb92f7953bc57e2e7484c7b1b56';
const archive2 = 'ed78291d86ad83e7f13974772c7f278bdaddf567b484c4c7e1676faa0ad437dd';
const bids = 'ffdbe3b0748060f34c30a170bc33e56dc22b8b266996551c032221823b971d79';
const region = '0160a37e5b4a38d5a910a63d533a093d45def7fd4da7e161735bd7b223dfc88a';

test(`${archive1} original: tree mapping and dropped annotation`, () => {
  const result = auditArchive(rows, destination, ['001', 'stray']);
  assert.deepEqual(result.reconciledIds, ['001', '002']);
  assert.deepEqual(result.treeCheck, { state: 'failed', missingTips: ['002'], unexpectedTips: ['stray'], duplicateTips: [] });
  assert.deepEqual(result.issues.filter(item => item.reason === 'duplicate').map(item => item.index), [3, 4]);
  assert.ok(result.lost.some(item => item.id === '001' && item.field === 'annotation'));
  assert.equal(auditArchive(rows, destination, ['001', '002']).treeCheck.state, 'verified');
});
test(`${archive2} original: stable IDs and exact destination losses`, () => {
  const result = auditArchive(rows, destination);
  assert.deepEqual(result.converted, [{ id: '001', type: 'card', metadata: { title: 'Amber' } },
    { id: '002', type: 'card', metadata: { title: 'Indigo' } }]);
  assert.deepEqual(result.unsupported, [{ id: '003', type: 'map' }]);
  assert.deepEqual(result.lost, [{ id: '001', field: 'annotation' }, { id: '001', field: 'tray' },
    { id: '003', field: 'legend' }, { id: '003', field: 'title' }]);
  assert.deepEqual(result.treeCheck, { state: 'unknown' });
});
for (const criteria of [archive1, archive2]) {
  test(`${criteria} consolidated: export reconciliation`, () => {
    const result = auditArchive(rows, destination);
    assert.deepEqual(result.issues, [{ index: 3, id: 'same', reason: 'duplicate' },
      { index: 4, id: 'same', reason: 'duplicate' }, { index: 5, reason: 'malformed' }]);
    assert.deepEqual(result.reconciledIds, ['001', '002']);
    assert.deepEqual(result.lost.map(({ id, field }) => `${id}/${field}`), ['001/annotation', '001/tray', '003/legend', '003/title']);
  });
}
test(`${bids} original: recording-specific defects and field inheritance`, () => {
  const result = auditRecordings(recordings, sidecars, events, derivatives);
  assert.deepEqual(result.recordings[0].metadata.sample, { value: 2, source: 'task-dots' });
  assert.deepEqual(result.recordings[1].metadata.sample, { value: 4, source: recB });
  assert.deepEqual(result.issues, [{ recording: recB, row: 'event-b', reason: 'invalid-event' },
    { recording: recA, row: 'out-a', reason: 'mislabeled-derivative' }]);
});
test(`${bids} consolidated: specificity and correct recording IDs`, () => {
  const result = auditRecordings(recordings, sidecars, events, derivatives);
  assert.deepEqual(result.recordings.map(({ key, metadata: m }) => [key, m.unit.value, m.unit.source, m.sample.value]),
    [[recA, 'ticks', 'task-dots', 2], [recB, 'ticks', 'task-dots', 4]]);
  assert.deepEqual(result.issues.map(item => [item.reason, item.recording]), [['invalid-event', recB], ['mislabeled-derivative', recA]]);
  assert.equal(auditRecordings(recordings, sidecars.slice(0, 2), [], []).recordings[1].metadata.sample.source, 'sub-B_task-dots');
  assert.equal(auditRecordings(recordings, [], [], []).recordings[0].state, 'absent');
  assert.throws(() => auditRecordings(recordings, [sidecars[0], sidecars[0]], [], []), /ambiguous sidecar/);
});
test(`${region} original: level mapping, rejected crop, and blur declaration`, () => {
  const [tile, rejected] = auditTiles(slide, [content, overrun]);
  assert.deepEqual(tile.levelZero, { x: 0, y: 4, w: 4, h: 4 });
  assert.equal(tile.blur, true);
  assert.deepEqual(rejected, { id: 'edge', state: 'failed', reason: 'out-of-bounds' });
});
function assertTileConsolidation() {
  const [tile, blank, rejected, unknown] = auditTiles(slide, [content, background, overrun, { ...content, blur: undefined }]);
  assert.deepEqual(blank.levelZero, { x: 4, y: 0, w: 8, h: 4 });
  assert.equal(blank.scale, 4);
  assert.equal(blank.sha256, slide.sha256);
  assert.deepEqual([tile.background, tile.blur, blank.background, blank.blur, unknown.blur], [false, true, true, false, 'unknown']);
  assert.equal(rejected.reason, 'out-of-bounds');
  assert.throws(() => auditTiles({ ...slide, bytes: slide.bytes + ' ' }, []), /digest/);
}
test(`${region} consolidated: pinned coordinates and independent flags`, assertTileConsolidation);

const tiling = '1c94425cbebbcff22a1f28dfefddae7ab03ac49f6ba84949697a5014f0d689f9';
const spots = 'e215ae73b6fa065c97073df425e22015bb2ed0f6b9b1a7ffe71bacb4da7f00fe';
const cohorts = '199af2e288f764fea54c6741c8a9d2cacdd2d25dd16b308f0a6f71b2718efd82';
const exports = '4c8355c35a7fef563b2bef1ce10fe5a627b32c8c3f3ade605457d692da43badf';

test(`${tiling} original: systematic tile grid and lineage`, () => {
  const tiled = [0, 1].flatMap(y => [0, 1, 2, 3].map(x => ({ id: `tile-${x}-${y}`, x, y, w: 1, h: 1 })));
  const result = auditTiles(slide, tiled);
  assert.deepEqual(result.map(row => [row.id, row.state, row.background]), [
    ['tile-0-0', 'verified', false], ['tile-1-0', 'verified', true], ['tile-2-0', 'verified', true], ['tile-3-0', 'failed', undefined],
    ['tile-0-1', 'verified', false], ['tile-1-1', 'verified', true], ['tile-2-1', 'verified', true], ['tile-3-1', 'failed', undefined],
  ]);
  assert.deepEqual(result[6].levelZero, { x: 8, y: 4, w: 4, h: 4 });
  assert.deepEqual(result.filter(row => row.state === 'verified').map(row => [row.magnification, row.sha256]),
    Array.from({ length: 6 }, () => [5, slide.sha256]));
});
test(`${tiling} consolidated: pinned coordinates and independent flags`, assertTileConsolidation);

const controls = [{ id: 'mark-a', xy: [0, 0] }, { id: 'mark-b', xy: [3, 0] }, { id: 'mark-c', xy: [0, 4] }];
const transform = pin({ scale: 2, offset: [10, 20], controls });
const spotRows = [...controls, { id: 'spot-ok', xy: [1, 2] }, { id: 'spot-missing', xy: [2, 3] }];
const frame = [{ id: 'spot-ok', xy: [12, 24] }, { id: 'mark-c', xy: [10, 28] },
  { id: 'mark-b', xy: [16, 20] }, { id: 'mark-a', xy: [10, 20] }];
const flipped = frame.map(row => ({ ...row, xy: [20 - row.xy[0], row.xy[1]] }));
test(`${spots} original: landmark check and ID-based matching`, () => {
  const result = auditSpots(transform, spotRows, frame);
  assert.equal(result.state, 'verified');
  assert.deepEqual(result.matches.map(row => row.id), ['mark-a', 'mark-b', 'mark-c', 'spot-ok']);
  assert.deepEqual(result.unmatched, ['spot-missing']);
  assert.throws(() => auditSpots(transform, spotRows, [...frame, frame[0]]), /duplicate fixture ID/);
  assert.deepEqual(auditSpots(transform, spotRows, flipped), { state: 'failed', reason: 'control-mismatch', failures: ['mark-b'] });
});
test(`${spots} consolidated: require transform pin before checking the frame`, () => {
  assert.throws(() => auditSpots({ bytes: transform.bytes }, spotRows, frame), /digest/);
  assert.throws(() => auditSpots({ ...transform, bytes: transform.bytes.replace('"scale":2', '"scale":3') }, spotRows, frame), /digest/);
  assert.equal(auditSpots(transform, spotRows, flipped).matches, undefined);
  const result = auditSpots(transform, spotRows, frame);
  assert.equal(result.transformSha256, transform.sha256);
  assert.deepEqual(result.unmatched, ['spot-missing']);
});

const ids = Array.from({ length: 12 }, (_, i) => `card-${i + 1}`);
const expected = pin({ cutoff: 10, rows: ids.map(id => ({ id })) });
const observedRows = ids.map((id, i) => i === 11 ? { id, kind: 'closed-no-match' } :
  { id, kind: 'observed', at: i === 1 ? 11 : 10 });
const observed = pin([...observedRows].reverse());
const finalized = [{ id: 'small', window: 'finalized', members: ids.slice(0, 2) },
  { id: 'large', window: 'finalized', members: ids.slice(2) }];
const scope = pin(finalized);
const overlap = pin([finalized[0], { ...finalized[1], members: [ids[0], ...finalized[1].members] }]);
const pending = pin([finalized[0], { ...finalized[1], window: 'pending' }]);

test(`${cohorts} original: distinguish overlap and an unfinished window`, () => {
  const failed = auditSnapshots(expected, observed, overlap);
  assert.deepEqual([failed.state, failed.total, failed.blockers],
    ['failed', null, [{ id: 'card-1', reason: 'overlap' }]]);
  const waiting = auditSnapshots(expected, observed, pending);
  assert.deepEqual([waiting.state, waiting.total, waiting.blockers],
    ['unknown', null, [{ cohort: 'large', reason: 'pending' }]]);
  assert.equal(auditSnapshots(expected, observed, scope).total.residual, 2);
});
test(`${exports} original: pinned join classifies late and absent rows`, () => {
  const missing = pin(observedRows.slice(0, -1));
  const result = auditSnapshots(expected, missing, scope);
  assert.deepEqual(result.pins, { expected: expected.sha256, observed: missing.sha256, scope: scope.sha256 });
  assert.deepEqual(result.byId[1], { id: 'card-2', disposition: 'timing', observation: 'present' });
  assert.deepEqual(result.byId.at(-1), { id: 'card-12', disposition: 'unresolved', observation: 'absent' });
  assert.equal(result.total, null);
  assert.throws(() => auditSnapshots(expected, { ...missing, sha256: observed.sha256 }, scope), /digest/);
});
for (const criteria of [cohorts, exports]) {
  test(`${criteria} consolidated: account for each ID and aggregate only complete disjoint scope`, () => {
    const result = auditSnapshots(expected, observed, scope);
    assert.deepEqual(result.byId.map(row => row.id), ids);
    assert.deepEqual(result.byId.map(row => row.disposition), ['on-time', 'timing', ...Array(9).fill('on-time'), 'closed-no-match']);
    assert.deepEqual(result.parts, [{ id: 'small', numerator: 1, denominator: 2 }, { id: 'large', numerator: 9, denominator: 10 }]);
    assert.deepEqual(result.total, { numerator: 10, denominator: 12, residual: 2 });
    for (const unready of [overlap, pending]) assert.equal(auditSnapshots(expected, observed, unready).total, null);
    const allOnTime = pin(ids.map(id => ({ id, kind: 'observed', at: 10 })));
    assert.equal(auditSnapshots(expected, allOnTime, scope).total.residual, 0);
  });
}
