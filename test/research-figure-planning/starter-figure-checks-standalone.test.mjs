import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkSectorTracks } from '../../skills/research-figure-planning/scripts/check-sector-track-and-storyboard-planning.mjs';
import { parsePinnedRecord } from '../../skills/research-task-contracts/scripts/check-revision-bound-slice-evidence.mjs';

const bundle = 'check-sector-track-and-storyboard-planning.mjs';
const cli = fileURLToPath(new URL('../../bin/aio-deep-research.mjs', import.meta.url));
const maxBytes = 16 * 1024;
const sizeError = 'Expected at most 16 KiB of bytes.';
const pinError = 'Record pin mismatch.';
const jsonError = 'Expected compact UTF-8 JSON without duplicate keys.';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(JSON.stringify(value));
const pin = (bytes, sha256 = hash(bytes)) => ({ bytes, sha256 });

function sectorFixture() {
  const sectors = [{ id: 'left', length: 4 }, { id: 'middle', length: 6 }, { id: 'right', length: 9 }];
  const intervals = sectors.map(({ id, length }) => ({ id, start: 1, end: length }));
  const plan = { basis: 'zero-based-half-open', sectors, tracks: [
    { id: 'outer', intervals }, { id: 'inner', intervals: [...intervals].reverse() },
  ], padding: '' };
  plan.padding = 'é'.repeat((maxBytes - encode(plan).length) / 2);
  const record = pin(encode(plan), 'fd9bcf2448a8ebcaaa8172aeda0f5e269f2822c37e905d24730e5aa250a6e796');
  const expected = { planSha256: record.sha256, basis: 'zero-based-half-open', aligned: [
    { sector: 'left', start: 1, end: 4, tracks: ['outer', 'inner'] },
    { sector: 'middle', start: 1, end: 6, tracks: ['outer', 'inner'] },
    { sector: 'right', start: 1, end: 9, tracks: ['outer', 'inner'] },
  ] };
  return { plan, record, expected };
}

function storyboardFixture() {
  const source = { order: ['fold', 'mark', 'file'], excerpts: {
    fold: 'Fold the toy card.', mark: 'Mark the fold.', file: 'File the marked card.',
  } };
  const sourcePin = pin(encode(source), 'd9fc000b156e951d8d223f91a115861b5d0688d354f64ba5cce694bd0441c621');
  const scenes = source.order.map((id, from) => ({
    id, from, to: from + 1,
    narration: { sourceSha256: sourcePin.sha256, excerpt: id, text: source.excerpts[id] },
    caption: { text: source.excerpts[id], from, to: from + 1 },
  }));
  const planPin = pin(encode({ primarySha256: sourcePin.sha256, scenes }),
    '014b1aac981ed03ce9da39ac7529f8ff133ff270aa10b8c730eca6af413a6fcf');
  const expected = { planSha256: planPin.sha256, sourceSha256: [sourcePin.sha256], timing: 'planned-only',
    timeline: scenes.map(({ id, ...scene }) => ({ scene: id, ...scene, frame: undefined })), issues: [] };
  return { planPin, sourcePin, expected };
}

test('figure pin consumer matches the producer at the inclusive 16 KiB byte bound', () => {
  const { plan, record, expected } = sectorFixture();
  assert.equal(record.bytes.length, maxBytes);
  assert.deepEqual(parsePinnedRecord(record.bytes, record.sha256), plan);
  assert.deepEqual(checkSectorTracks(record), expected);
});

test('figure pin consumer matches exact producer errors for malformed or unbound bytes', () => {
  const { plan, record } = sectorFixture();
  const oversized = encode({ ...plan, padding: `${plan.padding}x` });
  assert.equal(oversized.length, maxBytes + 1);
  const malformedUtf8 = Buffer.concat([Buffer.from('{"padding":"'), Buffer.from([0xff]), Buffer.from('"}')]);
  const cases = [
    ['non-Buffer', { ...record, bytes: Uint8Array.from(record.bytes) }, sizeError],
    ['over limit, correct digest', pin(oversized), sizeError],
    ['over limit, wrong digest', pin(oversized, record.sha256), sizeError],
    ['uppercase digest', pin(record.bytes, record.sha256.toUpperCase()), pinError],
    ['changed bytes with frozen digest', pin(encode({ ...plan, padding: `${plan.padding.slice(1)}ñ` }), record.sha256), pinError],
    ['malformed UTF-8 with wrong digest', pin(malformedUtf8, record.sha256), pinError],
    ['malformed UTF-8 with correct digest', pin(malformedUtf8), jsonError],
    ['UTF-8 BOM', pin(Buffer.from('﻿{}')), jsonError],
    ['whitespace', pin(Buffer.from('{ "padding":0}')), jsonError],
    ['invalid JSON', pin(Buffer.from('{')), jsonError],
    ['duplicate key', pin(Buffer.from('{"padding":1,"padding":2}')), jsonError],
    ['nested escaped duplicate key', pin(Buffer.from('{"row":{"id":1,"\\u0069d":2}}')), jsonError],
    ['noncanonical number', pin(Buffer.from('{"padding":1e0}')), jsonError],
  ];
  for (const [name, candidate, message] of cases) {
    const error = { name: 'Error', message };
    assert.throws(() => parsePinnedRecord(candidate.bytes, candidate.sha256), error, `producer: ${name}`);
    assert.throws(() => checkSectorTracks(candidate), error, `figure: ${name}`);
  }
});

test('offline starter install replays both figure checks without task contracts', async t => {
  const project = await mkdtemp(join(tmpdir(), 'aio-starter-figures-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  // The local CLI installs directly from disk; no registry or remote fetch is needed.
  execFileSync(process.execPath, [cli, 'install', '--project', project, '--pack', 'starter'], { cwd: project });
  const skills = join(project, '.agents', 'skills');
  assert.deepEqual((await readdir(skills)).sort(), [
    'research-figure-planning', 'research-paper-retrieval', 'research-statistical-analysis',
  ]);
  const installed = await import(pathToFileURL(join(skills, 'research-figure-planning', 'scripts', bundle)).href);
  const sectors = sectorFixture();
  assert.deepEqual(installed.checkSectorTracks(sectors.record), sectors.expected);
  const { planPin, sourcePin, expected } = storyboardFixture();
  assert.deepEqual(installed.checkStoryboard({ planPin, sourcePins: [sourcePin] }), expected);
  const duplicateSource = pin(Buffer.from('{"excerpts":{"fold":"First","fold":"Second"}}'));
  assert.throws(() => installed.checkStoryboard({ planPin, sourcePins: [duplicateSource] }),
    { name: 'Error', message: jsonError });
});
