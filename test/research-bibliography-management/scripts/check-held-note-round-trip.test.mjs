import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-held-note-round-trip.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fixture = {
  schemaVersion: 1,
  revisions: [
    { revisionId: 'kestrel-draft', doi: '10.0000/synthetic-kestrel', bibliographicPages: '40–52' },
    { revisionId: 'kestrel-revised', doi: '10.0000/synthetic-kestrel', bibliographicPages: '40–54' },
  ],
  notes: [
    { noteId: 'margin-a', revisionId: 'kestrel-draft', body: 'Check the sample ledger.', pageLocator: 'p. 47' },
    { noteId: 'margin-b', revisionId: 'kestrel-revised', body: 'Check the revised heading.', pageLocator: 'pp. 49–50' },
  ],
};
const encode = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`, 'utf8');
const original = encode(fixture);
const faithful = encode({ schemaVersion: 1, revisions: fixture.revisions.toReversed(), notes: fixture.notes.toReversed() });
const dropped = encode({ ...fixture, notes: [
  { noteId: 'margin-a', revisionId: 'kestrel-draft', body: 'Check the sample ledger.' },
  fixture.notes[1],
] });
const merged = encode({ ...fixture, revisions: [fixture.revisions[0]], notes: [
  fixture.notes[0], { ...fixture.notes[1], revisionId: 'kestrel-draft' },
] });
const pins = {
  original: '9f876b1b455c711593d3692f8e7bfeaf65c55ab8d72acd1d0b431e419acb3dc1',
  faithful: 'c0bcfceed684e0766e596bfcf444cdb90c4fbad7890c0a24d74231605730dfa7',
  dropped: '9d1fd2daf5bca56577dd487bbc5a9951abbc280b99f43a7e5c0bc59bfced0637',
  merged: '264717029224a968b42d48b86240fd514498c9665ccbcbf3a9c6cc1992b87f98',
};

function replay(t, returned, { originalBytes = original, originalPin = pins.original, returnedPin = sha(returned) } = {}) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'held-note-round-trip-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const before = join(dir, 'original.json');
  const after = join(dir, 'returned.json');
  writeFileSync(before, originalBytes);
  writeFileSync(after, returned);
  const run = spawnSync(process.execPath, [checker, before, originalPin, after, returnedPin], { encoding: 'utf8', timeout: 5000 });
  assert.ifError(run.error);
  assert.deepEqual(readFileSync(before), originalBytes, 'original bytes must remain unchanged');
  assert.deepEqual(readFileSync(after), returned, 'returned bytes must remain unchanged');
  return run;
}

function report(run, exitCode, originalPin, returnedPin, findings) {
  assert.equal(run.status, exitCode, run.stderr);
  assert.equal(run.stderr, '');
  assert.deepEqual(JSON.parse(run.stdout), {
    schemaVersion: 1, status: exitCode ? 'blocked' : 'passed', originalSha256: originalPin,
    returnedSha256: returnedPin, findings,
  });
}

const invalid = (run, error) => {
  assert.equal(run.status, 2, run.stderr);
  assert.equal(run.stdout, '');
  assert.match(run.stderr, error);
};

test('replays the pinned original and faithful return, retaining separate revisions with the same DOI', t => {
  report(replay(t, faithful, { returnedPin: pins.faithful }), 0, pins.original, pins.faithful, []);
});

test('rejects a dropped note locator even though bibliographic pages survive', t => {
  report(replay(t, dropped, { returnedPin: pins.dropped }), 1, pins.original, pins.dropped,
    [{ code: 'missing-page-locator', noteId: 'margin-a' }]);
});

test('rejects a merged DOI-identical revision even though both notes and their locators survive', t => {
  report(replay(t, merged, { returnedPin: pins.merged }), 1, pins.original, pins.merged, [
    { code: 'missing-revision', revisionId: 'kestrel-revised' },
    { code: 'merged-revision', noteId: 'margin-b', revisionId: 'kestrel-revised', returnedRevisionId: 'kestrel-draft' },
  ]);
});

test('rejects substitution of bibliographic pages for a note locator', t => {
  const returned = encode({ ...fixture, notes: [{ ...fixture.notes[0], pageLocator: fixture.revisions[0].bibliographicPages }, fixture.notes[1]] });
  report(replay(t, returned), 1, pins.original, sha(returned), [{ code: 'changed-page-locator', noteId: 'margin-a' }]);
});

test('checks exact bytes on both sides even for whitespace-only changes', t => {
  invalid(replay(t, faithful, { originalBytes: Buffer.concat([original, Buffer.from(' ')]) }), /Original worklist: SHA-256 mismatch/);
  invalid(replay(t, Buffer.concat([faithful, Buffer.from(' ')]), { returnedPin: pins.faithful }), /Returned worklist: SHA-256 mismatch/);
});

test('rejects escaped duplicate JSON members and duplicate revision or note IDs', t => {
  const duplicate = Buffer.from(faithful.toString().replace('"pageLocator": "pp.', '"page\\u004cocator": "pp. 49–50", "pageLocator": "pp.'));
  invalid(replay(t, duplicate), /duplicate JSON member/);
  invalid(replay(t, faithful, { originalBytes: duplicate, originalPin: sha(duplicate) }), /Original worklist: duplicate JSON member/);
  invalid(replay(t, encode({ ...fixture, revisions: [...fixture.revisions, fixture.revisions[0]] })), /duplicate revision ID/);
  invalid(replay(t, encode({ ...fixture, notes: [...fixture.notes, fixture.notes[0]] })), /duplicate note ID/);
});

test('rejects inputs beyond the read, row count or nesting limits', t => {
  invalid(replay(t, Buffer.alloc(256 * 1024 + 1, 32)), /at most 256 KiB/);
  const notes = Array.from({ length: 257 }, (_, i) => ({ ...fixture.notes[0], noteId: `note-${i}` }));
  invalid(replay(t, encode({ ...fixture, notes })), /bounded version 1 note worklist/);
  invalid(replay(t, Buffer.from(`${'['.repeat(9)}null${']'.repeat(9)}`)), /JSON nesting exceeds the limit/);
});
