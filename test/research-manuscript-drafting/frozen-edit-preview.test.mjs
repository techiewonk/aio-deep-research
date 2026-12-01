import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/check-frozen-edit-preview.mjs', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const roles = ['base', 'local', 'collaborator', 'plan'];
const json = proposals => JSON.stringify({ schemaVersion: 1, proposals });
const base = '﻿café at dawn\r\nmoss slate\r\ncafé at dusk\r\n';
const anchor = (id, origin, before, after, start = Buffer.from(base).indexOf(before)) =>
  ({ id, origin, start, end: start + Buffer.byteLength(before), before, after });
const disputedLocal = anchor('first-light', 'local', 'dawn', 'first light');
const disputedCollaborator = anchor('sunrise', 'collaborator', 'dawn', 'sunrise');
const localEdit = anchor('soft-moss', 'local', 'moss ', 'soft moss ');
const collaboratorEdit = anchor('blue-slate', 'collaborator', 'slate', 'blue slate');
const stale = anchor('stale-dusk', 'collaborator', 'café', 'cafe', collaboratorEdit.start);
const fixture = {
  base,
  local: '﻿café at first light\r\nsoft moss slate\r\ncafé at dusk\r\n',
  collaborator: '﻿café at sunrise\r\nmoss blue slate\r\ncafé at dusk\r\n',
  plan: json([collaboratorEdit, disputedLocal, stale, localEdit, disputedCollaborator]),
};
const mixed = '﻿café at dawn\r\nsoft moss blue slate\r\ncafé at dusk\r\n';

function prepare(t, values = fixture) {
  const dir = mkdtempSync(join(tmpdir(), 'frozen-edit-preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const expected = Object.fromEntries(roles.map(role => [role, Buffer.from(values[role])]));
  // Keep review-time pins independently of the files; never derive expected
  // digests from the paths at preview time.
  const pins = Object.fromEntries(roles.map(role => [role, hash(expected[role])]));
  const paths = Object.fromEntries(roles.map(role => [role, join(dir, `${role}.input`)]));
  for (const role of roles) writeFileSync(paths[role], expected[role], { flag: 'wx' });
  return {
    pins,
    paths,
    run(args, override = {}) {
      const { status, stdout, stderr, error } = spawnSync(process.execPath, [script,
        ...roles.flatMap(role => [override[role] ?? paths[role], pins[role]]), ...args], { timeout: 5000 });
      assert.ifError(error);
      return { status, stdout, report: JSON.parse(stderr.toString('utf8')) };
    },
    unchanged(overrides = {}) {
      assert.deepEqual(readdirSync(dir).sort(), roles.map(role => `${role}.input`).sort());
      for (const role of roles) assert.deepEqual(readFileSync(paths[role]), overrides[role] ?? expected[role], role);
    },
  };
}

const draft = (result, expected) => {
  assert.equal(result.status, 0);
  assert.equal(result.report.status, 'preview');
  assert.deepEqual(result.stdout, Buffer.from(expected));
  assert.equal(result.report.previewSha256, hash(expected));
};
const blocked = result => {
  assert.equal(result.status, 1);
  assert.equal(result.report.status, 'blocked');
  assert.equal(result.stdout.length, 0);
};

test('inspect reports overlapping and unmatched proposals without emitting draft bytes', t => {
  const run = prepare(t);
  const result = run.run(['--inspect']);
  assert.equal(result.status, 0);
  assert.equal(result.stdout.length, 0);
  assert.equal(result.report.status, 'inspected');
  assert.deepEqual(result.report.pins, run.pins);
  assert.deepEqual(result.report.overlaps, [{ ids: ['first-light', 'sunrise'], start: disputedLocal.start, end: disputedLocal.end }]);
  assert.deepEqual(result.report.unmatched, [{ id: 'stale-dusk', origin: 'collaborator', start: stale.start, end: stale.end }]);
  assert.equal(result.report.previewSha256, null);
  run.unchanged();
});

test('preview combines explicitly selected touching local and collaborator edits without applying either competitor', t => {
  assert.equal(localEdit.end, collaboratorEdit.start);
  const run = prepare(t);
  const result = run.run(['--preview', 'blue-slate', 'soft-moss']);
  draft(result, mixed);
  assert.deepEqual(result.report.applied.sort(), ['blue-slate', 'soft-moss']);
  assert.equal(result.report.overlaps.length, 1);
  assert.equal(result.report.unmatched.length, 1);
  assert.deepEqual(result.report.conflicts, []);
  draft(run.run(['--preview']), base);
  run.unchanged();
});

test('one explicitly chosen competitor resolves that overlap without selecting unrelated changes', t => {
  const run = prepare(t);
  const result = run.run(['--preview', 'first-light']);
  draft(result, '﻿café at first light\r\nmoss slate\r\ncafé at dusk\r\n');
  assert.deepEqual(result.report.applied, ['first-light']);
  run.unchanged();
});

test('competing, unmatched, unknown, duplicate and implicit selections emit no draft', t => {
  const run = prepare(t);
  const both = run.run(['--preview', 'first-light', 'sunrise', 'soft-moss']);
  blocked(both);
  assert.deepEqual(both.report.conflicts, both.report.overlaps);
  assert.deepEqual(both.report.issues, [{ code: 'overlapping-selection' }]);
  assert.deepEqual(both.report.applied, []);
  for (const [id, code] of [['stale-dusk', 'unmatched-selection'], ['no-such-edit', 'unknown-selection']]) {
    const result = run.run(['--preview', id, 'soft-moss']);
    blocked(result);
    assert.deepEqual(result.report.issues, [{ code, id }]);
  }
  blocked(run.run(['--preview', 'soft-moss', 'soft-moss']));
  blocked(run.run(['--inspect', 'soft-moss']));
  blocked(run.run([]));
  run.unchanged();
});

test('a proper partial intersection is reported at base byte offsets', t => {
  const local = anchor('wide', 'local', 'at dawn', 'near dawn');
  const remote = anchor('narrow', 'collaborator', 'dawn\r\n', 'sunrise\r\n');
  const run = prepare(t, { base, local: base.replace('at dawn', 'near dawn'),
    collaborator: base.replace('dawn', 'sunrise'), plan: json([local, remote]) });
  const result = run.run(['--inspect']);
  assert.equal(result.status, 0);
  assert.deepEqual(result.report.overlaps, [{ ids: ['wide', 'narrow'], start: remote.start, end: local.end }]);
  blocked(run.run(['--preview', 'wide', 'narrow']));
  run.unchanged();
});

test('out-of-range and split UTF-8 anchors are reported without searching for another occurrence', t => {
  const outside = anchor('outside', 'local', 'dusk', 'night', Buffer.byteLength(base) + 1);
  const split = anchor('split', 'local', 'é', 'e', Buffer.from(base).indexOf('é') + 1);
  const run = prepare(t, { base, local: base, collaborator: base, plan: json([outside, split]) });
  const result = run.run(['--inspect']);
  assert.equal(result.status, 0);
  assert.deepEqual(result.report.unmatched.map(row => row.id), ['outside', 'split']);
  blocked(run.run(['--preview', 'split']));
  run.unchanged();
});

test('a deletion and a replacement containing JSON punctuation preserve literal output bytes', t => {
  const after = '{"path":"\\\\notes:[draft]"}';
  const erase = anchor('erase', 'local', 'dawn', '');
  const replace = anchor('literal', 'collaborator', 'slate', after);
  const run = prepare(t, { base, local: base.replace('dawn', ''), collaborator: base.replace('slate', after),
    plan: json([replace, erase]) });
  draft(run.run(['--preview', 'erase', 'literal']), base.replace('dawn', '').replace('slate', after));
  run.unchanged();
});

test('undeclared changes in a correctly pinned branch prevent any preview', t => {
  const run = prepare(t, { ...fixture, collaborator: fixture.collaborator.replace('dusk', 'night') });
  const result = run.run(['--preview', 'soft-moss']);
  blocked(result);
  assert.deepEqual(result.report.issues, [{ code: 'revision-not-reconstructed', origin: 'collaborator' }]);
  run.unchanged();
});

test('overlap within a pinned revision is reported but cannot reconstruct that revision', t => {
  const plan = json([disputedLocal, { ...disputedCollaborator, origin: 'local' }]);
  const run = prepare(t, { ...fixture, collaborator: base, plan });
  const result = run.run(['--preview', 'first-light']);
  blocked(result);
  assert.equal(result.report.overlaps.length, 1);
  assert.deepEqual(result.report.issues, [{ code: 'overlap-within-revision', origin: 'local' }]);
  run.unchanged();
});

test('same-size changes to any input fail against independently retained pins', async t => {
  for (const role of roles) await t.test(role, sub => {
    const run = prepare(sub);
    const changed = Buffer.from(fixture[role]);
    changed[changed.length - 1] ^= 1;
    writeFileSync(run.paths[role], changed);
    const result = run.run(['--preview', 'soft-moss']);
    blocked(result);
    assert.equal(result.report.error, `${role}: SHA-256 pin mismatch.`);
    run.unchanged({ [role]: changed });
  });
});

test('strict JSON rejects decoded duplicate keys at root and within proposals', async t => {
  for (const plan of ['{"schemaVersion":1,"schemaVersion":1,"proposals":[]}',
    fixture.plan.replace('"id":"blue-slate"', '"id":"blue-slate","\\u0069d":"blue-slate"')]) {
    await t.test(plan.slice(0, 50), sub => {
      const run = prepare(sub, { ...fixture, plan });
      const result = run.run(['--inspect']);
      blocked(result);
      assert.equal(result.report.error, 'Duplicate JSON object key.');
      run.unchanged();
    });
  }
});

test('invalid UTF-8, unsafe offset spellings and oversized input are rejected', async t => {
  for (const [name, values] of [
    ['bad UTF-8', { ...fixture, base: Buffer.from([0xff]) }],
    ['decimal offset', { ...fixture, plan: fixture.plan.replace(/"start":(\d+)/, '"start":$1.0') }],
    ['oversized file', { ...fixture, plan: ' '.repeat(1024 * 1024 + 1) }],
    ['excessive depth', { ...fixture, plan: '['.repeat(200) + ']'.repeat(200) }],
    ['excessive proposal count', { ...fixture, plan: json(Array.from({ length: 129 }, (_, i) => ({ ...localEdit, id: `edit-${i}` }))) }],
  ]) await t.test(name, sub => {
    const run = prepare(sub, values);
    blocked(run.run(['--inspect']));
    run.unchanged();
  });
});

test('individual revisions can fit while the selected combined preview is oversized', t => {
  const base = 'aa';
  // Each revision is 950,001 bytes; together the edits exceed the 1 MiB cap.
  const suffix = 'z'.repeat(850_000);
  const insertion = 'b'.repeat(100_000);
  const run = prepare(t, { base: base + suffix, local: insertion + 'a' + suffix,
    collaborator: 'a' + insertion + suffix, plan: json([
      { id: 'A', origin: 'local', start: 0, end: 1, before: 'a', after: insertion },
      { id: 'B', origin: 'collaborator', start: 1, end: 2, before: 'a', after: insertion },
    ]) });
  const result = run.run(['--preview', 'A', 'B']);
  blocked(result);
  assert.deepEqual(result.report.issues, [{ code: 'preview-too-large' }]);
  run.unchanged();
});
