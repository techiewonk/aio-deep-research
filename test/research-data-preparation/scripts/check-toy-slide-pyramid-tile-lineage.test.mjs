import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { auditSyntheticPyramids } from '../../../skills/research-data-preparation/scripts/check-toy-slide-pyramid-tile-lineage.mjs';

function fixture() {
  const pyramids = [
    { id: 'amber', subject: 'subject-one', split: 'train', width0: 8, height0: 6, pixelNm0: 250,
      levels: [
        { downsample: 1, mask: ['TTTT....', 'TTTT....', 'TTTTAA..', 'TTTTAA..', '........', '........'] },
        { downsample: 2, mask: ['TT..', 'TTA.', '....'] },
      ] },
    { id: 'blue', subject: 'subject-one', split: 'train', width0: 6, height0: 4, pixelNm0: 400,
      levels: [
        { downsample: 1, mask: ['..TTTT', '..TTTT', 'TT....', 'TT....'] },
        { downsample: 2, mask: ['.TT', 'T..'] },
      ] },
  ];
  const cases = [
    ['amber-wide', 'amber', 1, [0, 0, 2, 2], { score: 2 }],
    ['amber-overlap', 'amber', 1, [1, 0, 1, 2], { score: 6 }],
    ['amber-base', 'amber', 0, [3, 2, 1, 1], { pixelNm: 250, score: 4 }],
    ['blue-wide', 'blue', 1, [1, 0, 2, 1], { pixelNm: 800, score: 9 }],
    ['amber-out', 'amber', 1, [3, 0, 2, 1], {}],
    ['amber-blank', 'amber', 1, [3, 2, 1, 1], {}],
    ['amber-artifact', 'amber', 1, [2, 1, 1, 1], {}],
    ['amber-misbound', 'amber', 1, [0, 0, 1, 1], { slide: 'blue' }],
    ['blue-misscaled', 'blue', 1, [1, 0, 1, 1], { pixelNm: 400 }],
    ['amber-test', 'amber', 1, [0, 1, 1, 1], { split: 'test' }],
    ['blue-test', 'blue', 1, [0, 1, 1, 1], { split: 'test', pixelNm: 800 }],
  ];
  const candidates = cases.map(([id, slide, level, box]) => ({ id, slide, level, box }));
  const tiles = cases.map(([id, slide, level, , patch]) => ({ id, slide, level, pixelNm: 500,
    score: 99, split: 'train', ...patch })).reverse();
  return { pyramids, candidates, tiles };
}

test('synthetic pyramids replay QC, split leakage, coordinates and retained-only aggregates', () => {
  const snapshot = fixture();
  const saved = JSON.stringify(snapshot);
  const reloaded = JSON.stringify(JSON.parse(saved));
  const before = auditSyntheticPyramids(saved);
  const after = auditSyntheticPyramids(reloaded);
  assert.deepEqual(after, before);
  assert.equal(after.snapshotSha256, createHash('sha256').update(saved, 'utf8').digest('hex'));
  assert.deepEqual(after.retained.map(({ id, level, box0, pixelNm, pixelNm0 }) =>
    [id, level, box0, pixelNm, pixelNm0]), [
    ['amber-wide', 1, [0, 0, 4, 4], 500, 250],
    ['amber-overlap', 1, [2, 0, 2, 4], 500, 250],
    ['amber-base', 0, [3, 2, 1, 1], 250, 250],
    ['blue-wide', 1, [2, 0, 4, 2], 800, 400],
  ]);
  assert.deepEqual(after.rows.filter(row => row.reasons.length).map(({ id, reasons }) => [id, reasons]), [
    ['amber-out', ['out-of-bounds']],
    ['amber-blank', ['blank']],
    ['amber-artifact', ['artifact']],
    ['amber-misbound', ['wrong-slide']],
    ['blue-misscaled', ['wrong-scale']],
    ['amber-test', ['split-mismatch']],
    ['blue-test', ['split-mismatch']],
  ]);
  assert.deepEqual(after.leakage, {
    slides: [
      { id: 'amber', splits: ['test', 'train'], tiles: ['amber-wide', 'amber-overlap', 'amber-base', 'amber-test'] },
      { id: 'blue', splits: ['test', 'train'], tiles: ['blue-wide', 'blue-test'] },
    ],
    subjects: [{ id: 'subject-one', splits: ['test', 'train'],
      tiles: ['amber-wide', 'amber-overlap', 'amber-base', 'blue-wide', 'amber-test', 'blue-test'] }],
  });
  assert.deepEqual(after.aggregates, [
    { slide: 'amber', ids: ['amber-wide', 'amber-overlap', 'amber-base'], count: 3, sum: 12, mean: 4 },
    { slide: 'blue', ids: ['blue-wide'], count: 1, sum: 9, mean: 9 },
  ]);

  // The same fixture also distinguishes cross-slide subject leakage from within-slide leakage.
  snapshot.tiles.find(tile => tile.id === 'amber-test').split = 'train';
  snapshot.tiles.find(tile => tile.id === 'blue-wide').split = 'test';
  const acrossSlides = auditSyntheticPyramids(JSON.stringify(snapshot));
  assert.deepEqual(acrossSlides.leakage.slides, []);
  assert.deepEqual(acrossSlides.leakage.subjects.map(({ id, splits }) => [id, splits]),
    [['subject-one', ['test', 'train']]]);
  assert.deepEqual(acrossSlides.aggregates[1], { slide: 'blue', ids: [], count: 0, sum: 0, mean: null });
});

test('synthetic lineage rejects plan, scale geometry and subject assignment ambiguity', () => {
  const snapshot = fixture();
  const encode = () => JSON.stringify(snapshot);
  const first = snapshot.tiles.pop();
  assert.throws(() => auditSyntheticPyramids(encode()), /Tile IDs do not match/);
  snapshot.tiles.push(first, first);
  assert.throws(() => auditSyntheticPyramids(encode()), /duplicate tile ID/);
  snapshot.tiles.pop();
  snapshot.pyramids[1].levels[1].downsample = 3;
  assert.throws(() => auditSyntheticPyramids(encode()), /mask geometry/);
  snapshot.pyramids[1].levels[1].downsample = 2;
  snapshot.pyramids[1].split = 'test';
  assert.throws(() => auditSyntheticPyramids(encode()), /Conflicting subject assignments/);
});
