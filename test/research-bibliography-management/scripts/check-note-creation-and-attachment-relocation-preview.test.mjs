import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import test from 'node:test';
import { previewLibrary } from '../../../skills/research-bibliography-management/scripts/check-note-creation-and-attachment-relocation-preview.mjs';

const directories = ['archive', 'incoming', 'notes'];
const scratch = process.env.AIO_TEST_SCRATCH;
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const item = (id, name) => ({ id, sourceLink: `zotero://select/library/items/${id}`,
  path: `incoming/${name}.txt`, destination: `archive/${name}.txt` });
const [dune, rain, sky] = [item('DUNE0001', 'dune'), item('RAIN0002', 'rain'), item('SKY00003', 'sky')];

// Test-only reflection of proposals. No operations are applied to the disk fixture.
function reflect(items, before, steps) {
  const files = new Map(before);
  let links = items;
  for (const step of steps) {
    if (step.kind === 'move-attachment') {
      assert.ok(files.has(step.from));
      assert.equal(files.has(step.to), false);
      const bytes = files.get(step.from);
      assert.equal(digest(bytes), step.sha256);
      assert.ok(links.some(row => row.id === step.id && row.path === step.from));
      links = links.map(row => row.id === step.id && row.path === step.from ? { ...row, path: step.to } : row);
      files.delete(step.from);
      files.set(step.to, bytes);
    } else if (step.kind === 'create-note') {
      assert.equal(files.has(step.path), false);
      files.set(step.path, Buffer.from(step.body));
    } else {
      assert.equal(step.kind, 'remove-created-note');
      assert.equal(digest(files.get(step.path)), step.sha256);
      files.delete(step.path);
    }
  }
  return { files, links };
}

function snapshot(root) {
  return new Map(directories.flatMap(dir => readdirSync(join(root, dir)).sort().map(name =>
    [`${dir}/${name}`, readFileSync(join(root, dir, name))])));
}

test('attachment and note integrity replay', { skip: !scratch && 'requires an explicit local AIO_TEST_SCRATCH' }, async t => {
  assert.ok(isAbsolute(scratch) && !/^[\\/]{2}/.test(scratch), 'use a local absolute scratch directory');
  const root = mkdtempSync(join(scratch, 'fragment-036e769920b33ef0-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of directories) mkdirSync(join(root, dir));
  const edited = Buffer.from('# Dune\r\nResearcher edit; preserve these exact bytes.\r\n');
  const corrupt = Buffer.from([0xc3, 0x28]);
  writeFileSync(join(root, dune.path), corrupt);
  writeFileSync(join(root, rain.path), 'Rain gauge calibration notes.\n');
  writeFileSync(join(root, 'notes/DUNE0001.md'), edited);
  writeFileSync(join(root, 'notes/SKY00003.md'), 'Researcher note for the unresolved file.\n');
  const items = [dune, { ...dune }, rain, sky];
  const files = snapshot(root);
  const preview = previewLibrary(items, files);
  const created = preview.operations.filter(step => step.kind === 'create-note');
  const moves = preview.operations.filter(step => step.kind === 'move-attachment');
  const after = reflect(items, files, preview.operations);
  const replay = previewLibrary(after.links, after.files);

  await t.test('original: duplicate and edited note preserved after real UTF-8 extraction failure', () => {
    assert.equal(preview.mode, 'dry-run');
    assert.deepEqual(preview.findings.filter(f => f.code === 'duplicate-item-id'), [{ code: 'duplicate-item-id', id: dune.id }]);
    assert.deepEqual(preview.findings.filter(f => f.code === 'extraction-failed'), [{ code: 'extraction-failed', id: dune.id, path: dune.path }]);
    assert.deepEqual(created.map(step => step.id), [rain.id]);
    assert.deepEqual(after.files.get('notes/DUNE0001.md'), edited);
    assert.deepEqual(snapshot(root), files);
  });

  await t.test('original: three links give one unresolved path and an exact reversible map', () => {
    assert.equal(new Set(items.map(row => row.path)).size, 3);
    assert.deepEqual(preview.findings.filter(f => f.code === 'unresolved-attachment'), [{ code: 'unresolved-attachment', id: sky.id, path: sky.path }]);
    assert.deepEqual(moves, [dune, rain].map(row => ({ kind: 'move-attachment', id: row.id,
      from: row.path, to: row.destination, sha256: digest(files.get(row.path)) })));
    assert.deepEqual(after.files.get(dune.destination), corrupt);
    assert.deepEqual(reflect(after.links, after.files, preview.undo), { links: items, files });
    assert.deepEqual(snapshot(root), files);
  });

  await t.test('original: only the missing Zotero note is proposed with the exact source link', () => {
    assert.deepEqual(created, [{ kind: 'create-note', id: rain.id, path: 'notes/RAIN0002.md',
      body: '# RAIN0002\n\nSource: zotero://select/library/items/RAIN0002\n\nRain gauge calibration notes.\n' }]);
    assert.deepEqual(after.files.get('notes/DUNE0001.md'), edited);
    assert.deepEqual(replay.operations, []);
  });

  await t.test('consolidated: no overwrite, no repeated operations after reflection, unresolved still reported', () => {
    assert.deepEqual(after.files.get('notes/SKY00003.md'), files.get('notes/SKY00003.md'));
    assert.deepEqual(replay, { schemaVersion: 1, mode: 'dry-run', operations: [], undo: [], findings: [
      { code: 'duplicate-item-id', id: dune.id }, { code: 'unresolved-attachment', id: sky.id, path: sky.path },
    ] });
    assert.deepEqual(snapshot(root), files);
  });
});

test('an occupied destination never authorizes an overwrite or resolves a stale link', () => {
  const held = Buffer.from('Unrelated archive bytes.');
  const files = new Map([[rain.path, Buffer.from('Recorded incoming text.')], [rain.destination, held]]);
  const expected = (code, path) => ({ schemaVersion: 1, mode: 'dry-run', operations: [], undo: [],
    findings: [{ code, id: rain.id, path }] });
  assert.deepEqual(previewLibrary([rain], files), expected('occupied-destination', rain.destination));
  assert.deepEqual(previewLibrary([rain], new Map([[rain.destination, held]])), expected('unresolved-attachment', rain.path));
  assert.throws(() => previewLibrary([rain, { ...rain, path: rain.destination }], files), /Conflicting duplicate/);
});
