import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { contrastScores, readFixture, renderScores, replayCatalogs, replayRegions, scoreMatrix } from
  '../../../skills/research-statistical-analysis/scripts/check-catalog-score-and-regional-replays.mjs';

const sha = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');
const fixtures = readFixture();
const pair = (id, criterion, original, consolidated) => {
  test(`${id} ${criterion} original`, original);
  test(`${id} ${criterion} consolidated`, consolidated);
};

pair('S-0d2d17b33d541a6a', '772568faaf4b001ed51a0b5f3386787f8530ff374a93af0066cf1d1a76511be4', () => {
  const { reports, figure } = replayCatalogs(fixtures.enrichment);
  assert.deepEqual(reports.map(r => [r.name, r.eligibleBackgroundSize, r.status]), [
    ['catalog-one', 6, 'computed'], ['catalog-two', 5, 'failed-coverage'],
  ]);
  assert.deepEqual(reports[1].unmappedIds, ['reed-tag']);
  assert.deepEqual(figure.split('\n'), [
    'Catalog results: 1/2 computed',
    'catalog-one | universe-one-r1 (N=6) | computed',
    '  shady: adjusted p=0.4',
    '  sunny: adjusted p=1',
    'catalog-two | universe-two-r1 (N=5) | failed-coverage',
    '  Results withheld: insufficient coverage',
  ]);
}, () => {
  const input = structuredClone(fixtures.enrichment);
  const { reports: [pass, fail] } = replayCatalogs(input);
  assert.deepEqual([pass.status, fail.status], ['computed', 'failed-coverage']);
  assert.deepEqual([pass.eligibleBackgroundSize, fail.eligibleBackgroundSize], [6, 5]);
  for (const report of [pass, fail]) {
    const c = report.counts;
    assert.equal(c.submittedEntries, c.uniqueSubmitted + c.duplicateEntries);
    assert.equal(c.uniqueSubmitted, c.eligibleMapped + c.unmapped + c.mappedOutsideBackground);
  }
  assert.deepEqual([pass.counts.eligibleMapped, pass.counts.unmapped, pass.counts.mappedOutsideBackground], [3, 0, 0]);
  assert.deepEqual([fail.counts.eligibleMapped, fail.counts.unmapped, fail.counts.mappedOutsideBackground], [1, 1, 1]);
  assert.deepEqual(pass.table.map(r => [r.pathway, r.rawTail, r.adjustedP]), [
    ['shady', [4, 20], 0.4], ['sunny', [20, 20], 1],
  ]);
  assert.deepEqual(fail.plannedPathways, ['dotted']);
  assert.deepEqual(fail.table, []);

  input.catalogs[0].background.ids.push('tile-g');
  const { reports: [changed, unchanged] } = replayCatalogs(input);
  assert.equal(changed.eligibleBackgroundSize, 7);
  assert.equal(changed.lineage.background.revision, pass.lineage.background.revision);
  assert.equal(changed.lineage.background.sha256, sha(input.catalogs[0].background));
  assert.notEqual(changed.lineage.background.sha256, pass.lineage.background.sha256);
  assert.notEqual(changed.familySha256, pass.familySha256);
  assert.deepEqual(changed.table[0].rawTail, [5, 35]);
  assert.equal(changed.table[0].adjustedP, 2 * (5 / 35));
  assert.deepEqual(unchanged, fail);
});

function checkConsolidatedScores() {
  const input = structuredClone(fixtures.scoring);
  const { score, pins } = scoreMatrix(input);
  assert.deepEqual(pins, {
    score: { revision: 'relative-score-r1', sha256: sha(score) },
    set: { revision: 'marker-set-r1', sha256: sha(input.set) },
  });
  assert.deepEqual(score.set, pins.set);
  const displayOrder = [...input.labels.slice(1), input.labels[0]];
  assert.notDeepEqual(displayOrder.map(row => row.id), input.matrix.columns);
  const heatmap = renderScores(score, pins, displayOrder);
  const contrast = contrastScores(score, pins, displayOrder);
  assert.deepEqual(heatmap.cells.map(({ id, value }) => [id, value]), [
    ['sample-a', 2], ['sample-d', 8], ['sample-b', 4], ['sample-c', 6],
  ]);
  assert.deepEqual(contrast.groups, [
    { group: 'first', ids: ['sample-a', 'sample-b'], mean: 3 },
    { group: 'second', ids: ['sample-d', 'sample-c'], mean: 7 },
  ]);
  assert.equal(contrast.difference, 4);
  assert.deepEqual(heatmap.pins, pins);
  assert.deepEqual(contrast.pins, pins);

  const newSet = { ...input.set, revision: 'marker-set-r2' };
  const rerun = scoreMatrix({ ...input, set: newSet });
  assert.deepEqual(rerun.score.cells, score.cells);
  assert.notEqual(rerun.pins.score.sha256, pins.score.sha256);
  assert.notEqual(rerun.pins.set.sha256, pins.set.sha256);
  for (const consume of [renderScores, contrastScores]) {
    assert.throws(() => consume(score, pins, displayOrder.slice(1)), /sample labels/);
    assert.throws(() => consume(score, pins, [{ id: 'sample-z', group: 'first' }, ...displayOrder.slice(1)]), /sample labels/);
    assert.throws(() => consume(score, pins, [displayOrder[1], ...displayOrder.slice(1)]), /sample labels/);
    assert.throws(() => consume(rerun.score, pins, displayOrder), /Score pin mismatch/);
    assert.throws(() => consume(rerun.score, { score: rerun.pins.score, set: pins.set }, displayOrder), /Set pin mismatch/);
  }
}

pair('S-09c031930fe5db41', '7c67e5f168503d6be2634cc6685fba23a4776be765a2f780e874a098f679dd99', () => {
  const { score, pins } = scoreMatrix(fixtures.scoring);
  const { cells, heatmap } = renderScores(score, pins, fixtures.scoring.labels);
  assert.deepEqual(cells, [['sample-c', 6], ['sample-a', 2], ['sample-d', 8], ['sample-b', 4]].map(([id, value]) => ({
    id, value, setRevision: 'marker-set-r1', method: 'mean-of-selected-rows', scale: 'relative-toy-score',
  })));
  assert.deepEqual(heatmap.split('\n').slice(1), ['sample-c + 6', 'sample-a . 2', 'sample-d # 8', 'sample-b : 4']);
}, checkConsolidatedScores);

pair('S-09c031930fe5db41', 'e4b37a124c9d8c9298703251f3473caa173679fa150d7d7ffa6c1d64ef3b1dfa', () => {
  const { score, pins } = scoreMatrix(fixtures.scoring);
  assert.deepEqual(score.cells.map(c => c.value), [4, 8, 2, 6]);
  assert.deepEqual(score.set, { revision: 'marker-set-r1', sha256: sha(fixtures.scoring.set) });
  assert.equal(score.scale, 'relative-toy-score');
  const labels = fixtures.scoring.labels.map((row, i) => i === 2 ? { ...row, id: 'sample-other' } : row);
  assert.throws(() => renderScores(score, pins, labels), /sample labels/);
}, checkConsolidatedScores);

pair('S-09c031930fe5db41', 'f78733b753b98a5c8dcbea8ba63b8641d59dcfc96e3f34e78e9f02acccf7baf7', () => {
  const { score, pins } = scoreMatrix(fixtures.scoring);
  const labels = fixtures.scoring.labels.filter(row => row.id !== 'sample-a');
  assert.throws(() => contrastScores(score, pins, labels), /sample labels/);
  const repaired = [...labels, { id: 'sample-a', group: 'first' }];
  const contrast = contrastScores(score, pins, repaired);
  const heatmap = renderScores(score, pins, repaired);
  assert.equal(contrast.difference, 4);
  assert.equal(contrast.pins.score.sha256, sha(score));
  assert.equal(heatmap.pins.score.sha256, contrast.pins.score.sha256);
  assert.match(heatmap.heatmap, /sample-a \. 2$/);
}, checkConsolidatedScores);

pair('S-692ddde0e0a5a8b0', '6b86de2291a1a1a9df6a34a2543194c1824a621ff7f47deb7d0cf814416c1244', () => {
  const { estimates, cutoff } = replayRegions(fixtures.regions);
  assert.deepEqual(estimates.map(r => [r.region, r.term, r.meaning, r.window, r.peak.offset]), [
    ['region-one', 'glimmer', 'code-one', [10, 14], 11], ['region-two', 'gleam', 'code-two', [20, 23], 22],
  ]);
  assert.deepEqual(cutoff, { value: null, status: 'withheld', blockers: ['different-meaning-codes', 'unequal-windows'] });
}, () => {
  const [one, two] = fixtures.regions;
  const { estimates, cutoff } = replayRegions([one, two]);
  assert.deepEqual(estimates.map(r => [r.region, r.peak, r.isolatedSurge, r.uncertainty]), [
    ['region-one', { offset: 11, value: 9 }, false, { method: 'delete-one-peak-offset-sensitivity', range: [11, 13] }],
    ['region-two', { offset: 22, value: 19 }, true, { method: 'delete-one-peak-offset-sensitivity', range: [22, 23] }],
  ]);
  assert.deepEqual(cutoff, { value: null, status: 'withheld', blockers: ['different-meaning-codes', 'unequal-windows'] });
  assert.deepEqual(replayRegions([one, { ...two, meaning: one.meaning }]).cutoff,
    { value: null, status: 'withheld', blockers: ['unequal-windows'] });
  assert.deepEqual(replayRegions([one, { ...two, start: 10, values: [...two.values, 5] }]).cutoff,
    { value: null, status: 'withheld', blockers: ['different-meaning-codes'] });
});
