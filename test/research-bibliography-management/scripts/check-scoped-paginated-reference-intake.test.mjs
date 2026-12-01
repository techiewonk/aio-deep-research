import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, mkdtempSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const canonicalCli = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-scoped-paginated-reference-intake.mjs', import.meta.url));
const legacyCli = fileURLToPath(new URL('../../../skills/research-bibliography-management/scripts/check-scoped-paginated-reference-intake.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const item = (itemKey, workKey, edition, collections, tags = [], annotations = []) =>
  ({ itemKey, workKey, edition, collections, tags, annotations });
const page = (cursor, nextCursor, ...items) => ({ status: 200, cursor, nextCursor, items });
const mapping = (source, target) => ({ source, target });
const ref = (itemKey, edition) => ({ itemKey, edition });
const link = (sourceCollection, targetCollection) => ({ groupId: 'fixture-group', sourceCollection, targetCollection });

function batch(responses, { library = [], mappings = [mapping('reading', 'target-r'), mapping('notes', 'target-n')] } = {}) {
  return { schemaVersion: 1, groupId: 'fixture-group', collections: ['reading', 'notes'], mappings, library, responses };
}

function run(t, input, pin, args) {
  const bytes = Buffer.from(typeof input === 'string' ? input : JSON.stringify(input));
  const dir = mkdtempSync(join(tmpdir(), 'scoped-reference-preview-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'recorded.json');
  writeFileSync(path, bytes);
  const invoke = cli => {
    const fd = openSync(path, 'r');
    let result;
    try {
      result = spawnSync(process.execPath, [cli, ...(args ?? [pin ?? sha(bytes)])], {
        cwd: dir, stdio: [fd, 'pipe', 'pipe'], timeout: 10_000, maxBuffer: 1024 * 1024,
      });
    } finally { closeSync(fd); }
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    assert.deepEqual(readdirSync(dir), ['recorded.json']);
    assert.deepEqual(readFileSync(path), bytes);
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  };
  const result = invoke(canonicalCli);
  assert.deepEqual(invoke(legacyCli), result);
  return { status: result.status, stdout: result.stdout.toString('utf8'), stderr: result.stderr.toString('utf8') };
}

function receipt(t, input) {
  const result = run(t, input);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const out = JSON.parse(result.stdout);
  assert.equal(out.inputSha256, sha(JSON.stringify(input)));
  assert.equal(out.mode, 'offline-preview-only');
  return out;
}

test('two recorded pages and a 429 preserve tags, group IDs and the pending cursor without deletions', t => {
  const input = batch([
    page(null, 'cursor-2', item('i1', 'work1', 'first', ['reading'], ['Case'])),
    page('cursor-2', 'cursor-3', item('i2', 'work2', 'first', ['notes'], ['case'])),
    { status: 429, cursor: 'cursor-3' },
  ], { library: [{ ...ref('untouched', 'first'), workKey: 'not-on-captured-pages' }] });
  const out = receipt(t, input);
  assert.deepEqual(out.pagination, { status: 'partial', pagesRead: 2, pendingCursor: 'cursor-3', rateLimited: true });
  assert.equal(out.groupId, 'fixture-group');
  assert.deepEqual(out.items.map(({ itemKey, tags, memberships }) => ({ itemKey, tags, memberships })), [
    { itemKey: 'i1', tags: ['Case'], memberships: [link('reading', 'target-r')] },
    { itemKey: 'i2', tags: ['case'], memberships: [link('notes', 'target-n')] },
  ]);
  assert.equal(out.deletionAssessment, 'not-performed');
  assert.deepEqual(out.works.map(row => row.workKey), ['work1', 'work2']);
});

test('repeat plus version conflict proposes one addition and preserves the conflicting pair', t => {
  const input = batch([
    page(null, 'next', item('new1', 'new-work', 'first', ['reading']), item('old1', 'old-work', 'draft', ['reading'])),
    page('next', null, item('new1', 'new-work', 'first', ['notes']), item('old2', 'old-work', 'published', ['notes'])),
  ]);
  const out = receipt(t, input);
  assert.deepEqual(out.works, [
    { workKey: 'new-work', status: 'candidate-addition', incoming: [ref('new1', 'first')], existing: [] },
    { workKey: 'old-work', status: 'edition-conflict', incoming: [ref('old1', 'draft'), ref('old2', 'published')], existing: [] },
  ]);
  assert.deepEqual(out.items.filter(row => row.itemKey === 'new1').map(row => row.memberships), [
    [link('reading', 'target-r'), link('notes', 'target-n')],
  ]);
});

test('single mapped collection leaves only its item and annotation IDs', t => {
  const out = receipt(t, batch([
    page(null, null, item('keep-item', 'keep-work', 'first', ['reading', 'notes'], [], ['keep-note']),
      item('omit-item', 'omit-work', 'first', ['notes'], ['omit-tag'], ['omit-note'])),
  ], { mappings: [mapping('reading', 'target-r')] }));
  assert.deepEqual(out.mappings, [mapping('reading', 'target-r')]);
  assert.deepEqual(out.items, [{
    ...ref('keep-item', 'first'), workKey: 'keep-work', tags: [], memberships: [link('reading', 'target-r')],
    annotationLinks: [{ annotationId: 'keep-note', ...ref('keep-item', 'first') }],
  }]);
  assert.deepEqual(out.works.map(row => row.workKey), ['keep-work']);
});

test('two mapped collections preserve both existing work memberships and report the other edition conflict', t => {
  const out = receipt(t, batch([
    page(null, null, item('src-a', 'same-work', 'first', ['reading']), item('src-b', 'same-work', 'first', ['notes']),
      item('src-c', 'conflicting-work', 'draft', ['reading'])),
  ], { library: [
    { ...ref('target-a', 'first'), workKey: 'same-work' },
    { ...ref('target-c', 'published'), workKey: 'conflicting-work' },
  ] }));
  assert.deepEqual(out.works, [
    { workKey: 'same-work', status: 'already-present', incoming: [ref('src-a', 'first'), ref('src-b', 'first')], existing: [ref('target-a', 'first')] },
    { workKey: 'conflicting-work', status: 'edition-conflict', incoming: [ref('src-c', 'draft')], existing: [ref('target-c', 'published')] },
  ]);
  assert.deepEqual(out.items.filter(row => row.workKey === 'same-work').flatMap(row => row.memberships), [
    link('reading', 'target-r'), link('notes', 'target-n'),
  ]);
});

test('partial export keeps repeated memberships once and the annotation on the right edition only', t => {
  const out = receipt(t, batch([
    page(null, 'next', item('draft-id', 'atlas', 'draft', ['reading']),
      item('published-id', 'atlas', 'published', ['reading'], [], ['atlas-note'])),
    page('next', 'absent', item('published-id', 'atlas', 'published', ['reading', 'notes'], [], ['atlas-note'])),
  ], { library: [{ ...ref('unseen-id', 'first'), workKey: 'unseen' }] }));
  assert.deepEqual(out.pagination, { status: 'partial', pagesRead: 2, pendingCursor: 'absent', rateLimited: false });
  assert.deepEqual(out.items.map(row => [row.itemKey, row.memberships, row.annotationLinks]), [
    ['draft-id', [link('reading', 'target-r')], []],
    ['published-id', [link('reading', 'target-r'), link('notes', 'target-n')], [{ annotationId: 'atlas-note', ...ref('published-id', 'published') }]],
  ]);
  assert.deepEqual(out.works, [{ workKey: 'atlas', status: 'edition-conflict', incoming: [ref('draft-id', 'draft'), ref('published-id', 'published')], existing: [] }]);
  assert.equal(out.deletionAssessment, 'not-performed');
});

test('both CLI paths preserve the released usage diagnostic and exit status', t => {
  const input = batch([page(null, null)]);
  for (const args of [[], ['not-a-digest'], [sha(JSON.stringify(input)), 'extra']]) {
    assert.deepEqual(run(t, input, undefined, args), {
      status: 2,
      stdout: '',
      stderr: 'Usage: check-scoped-paginated-reference-intake.mjs INPUT_SHA256 < batch.json\n',
    });
  }
});

test('reject broken replay and ambiguous identities without issuing a preview', t => {
  const valid = batch([page(null, null)]);
  const scenarios = [
    [valid, /^Input SHA-256/, '0'.repeat(64)],
    [JSON.stringify(valid).replace('"schemaVersion":1', '"schemaVersion":1,"schema\\u0056ersion":1'), /Duplicate JSON member/],
    [batch([page(null, 'next'), { status: 429, cursor: 'wrong-cursor' }]), /not for the next cursor/],
    [batch([page(null, 'next'), page('next', 'next')]), /Invalid recorded page/],
    [batch([page(null, 'next', item('id', 'work', 'draft', ['reading'])),
      page('next', null, item('id', 'work', 'published', ['notes']))]), /changed work or edition/],
    [batch([page(null, null, item('d1', 'work', 'draft', ['reading'], [], ['ambiguous']),
      item('p1', 'work', 'published', ['notes'], [], ['ambiguous']))]), /ambiguous item\/edition lineage/],
    [' '.repeat(65537), /exceeds 64 KiB/],
  ];
  for (const [input, diagnostic, pin] of scenarios) {
    const result = run(t, input, pin);
    assert.equal(result.status, 2, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, diagnostic);
  }
});
