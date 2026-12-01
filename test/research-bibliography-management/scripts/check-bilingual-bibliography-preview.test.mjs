import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { previewPinnedFixture } from '../../../skills/research-bibliography-management/scripts/check-bilingual-bibliography-preview.mjs';

const script = new URL('../../../skills/research-bibliography-management/scripts/check-bilingual-bibliography-preview.mjs', import.meta.url);
const evidence = new URL('../../../skills/research-bibliography-management/assets/bilingual-bibliography-preview.md', import.meta.url);
const run = (...args) => spawnSync(process.execPath, [fileURLToPath(script), ...args], { encoding: 'utf8', timeout: 10_000 });

const expectedRecords = [
  {
    recordId: 'fixture-row-01', identity: 'synthetic-work-A',
    title: { original: '纸桥的夜间测量', translation: 'Nighttime Measurements of a Paper Bridge' },
    authors: [
      { original: '李明', transliteration: 'Li Ming', nameOrder: 'family-given' },
      { original: '陈岚', transliteration: 'Chen Lan', nameOrder: 'family-given' },
    ],
  },
  {
    recordId: 'fixture-row-02', identity: 'synthetic-work-B',
    title: { original: '盐纸的折痕图谱', translation: 'An Atlas of Creases in Salt Paper' },
    authors: [
      { original: '黎鸣', transliteration: 'Li Ming', nameOrder: 'family-given' },
      { original: '白桐', transliteration: 'Bai Tong', nameOrder: 'family-given' },
    ],
  },
  {
    recordId: 'fixture-row-03', identity: 'synthetic-work-C',
    title: { original: '雨后木纹记录', translation: 'A Record of Wood Grain After Rain' },
    authors: [{ original: '周宁', transliteration: 'Zhou Ning', nameOrder: 'family-given' }],
  },
];

test('CLI emits all three pinned bilingual records with exact bylines and title pairs', () => {
  const before = readFileSync(evidence);
  const result = run();
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  assert.equal(result.stderr, '');
  const preview = JSON.parse(result.stdout);
  assert.equal(preview.schemaVersion, 1);
  assert.equal(preview.fixtureKind, 'synthetic-cnki-style-bilingual-import');
  assert.equal(preview.evidenceSha256, createHash('sha256').update(before).digest('hex'));
  assert.deepEqual(preview.reviewedRecords, expectedRecords);
  assert.deepEqual(readFileSync(evidence), before);
});

test('same transliteration flags a collision without conflating names or identities', () => {
  const { reviewedRecords, transliterationCollisions } = previewPinnedFixture(readFileSync(evidence));
  assert.deepEqual(transliterationCollisions, [{ transliteration: 'Li Ming', occurrences: [
    { recordId: 'fixture-row-01', identity: 'synthetic-work-A', original: '李明' },
    { recordId: 'fixture-row-02', identity: 'synthetic-work-B', original: '黎鸣' },
  ] }]);
  assert.equal(new Set(reviewedRecords.map(record => record.identity)).size, 3);
});

test('exact identity conflict blocks the overwrite and keeps the target unchanged', () => {
  const { overwritePreview, reviewedRecords } = previewPinnedFixture(readFileSync(evidence));
  assert.deepEqual(overwritePreview, {
    targetRecordId: 'fixture-row-01', targetIdentity: 'synthetic-work-A',
    incomingRecordId: 'fixture-row-02', incomingIdentity: 'synthetic-work-B',
    status: 'blocked', reason: 'exact-identity-conflict', applied: false,
  });
  assert.deepEqual(reviewedRecords, expectedRecords);
});

test('changed or oversized fixture bytes fail before parsing', () => {
  const modified = readFileSync(evidence);
  modified[0] ^= 1;
  assert.throws(() => previewPinnedFixture(modified), /SHA-256 does not match/);
  assert.throws(() => previewPinnedFixture(Buffer.alloc(16 * 1024 + 1)), /exceeds 16 KiB/);
});

test('CLI rejects a supplied path instead of attempting to import it', () => {
  const result = run('other.json');
  assert.equal(result.status, 1, result.error?.message ?? result.stderr);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /Usage: .*\(no arguments\)/);
});
