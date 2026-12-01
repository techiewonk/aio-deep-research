import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bundle = new URL('../../skills/research-deck-assembly/', import.meta.url);
const script = fileURLToPath(new URL('scripts/deck.mjs', bundle));
const adapter = fileURLToPath(new URL('scripts/markdown-outline.mjs', bundle));
const fixture = fileURLToPath(new URL('assets/synthetic/', bundle));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const sentinel = 'SYNTHETIC-PRIVATE-NOTE-41';

function setup(t) {
  const root = mkdtempSync(join(tmpdir(), 'aio-deck-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  cpSync(fixture, root, { recursive: true });
  const read = name => readFileSync(join(root, name));
  const json = name => JSON.parse(read(name));
  const put = (name, data) => writeFileSync(join(root, name), `${JSON.stringify(data, null, 2)}\n`);
  const run = (mode, out, outline = 'outline.json', notes = 'notes.json') => {
    const result = spawnSync(process.execPath, [script, mode, root, outline, notes, out], { encoding: 'utf8' });
    assert.ifError(result.error);
    return result;
  };
  return { root, read, json, put, run };
}
const html = 'public/deck.html';
const order = source => Array.from(source.matchAll(/<section id="s-([^" ]+)"/gu), match => match[1]);

test('reorders editable slides, preserves notes/evidence IDs and leaves the previous deck byte-identical', t => {
  const { read, json, put, run } = setup(t);
  const frozenInputs = [read('outline.json'), read('notes.json')];
  const before = run('build', 'first');
  assert.equal(before.status, 0, before.stderr);
  const original = read(`first/${html}`);
  assert.deepEqual(order(original.toString('utf8')), ['intro', 'result', 'close']);
  const outline = json('outline.json');
  outline.slides[0].title = 'Edited <script> title';
  const [intro, result, close] = outline.slides;
  outline.slides = [intro, close, result];
  put('reordered.json', outline);
  const after = run('build', 'moved', 'reordered.json');
  assert.equal(after.status, 0, after.stderr);
  assert.deepEqual(read(`first/${html}`), original);
  const moved = read(`moved/${html}`).toString('utf8');
  assert.deepEqual(order(moved), ['intro', 'close', 'result']);
  assert.match(moved, /<a href="#s-intro">Edited &lt;script&gt; title<\/a>/);
  assert.doesNotMatch(moved, /<script|SYNTHETIC-PRIVATE-NOTE-41|(?:href|src)="https?:/);
  assert.match(moved, /@media print/);
  assert.match(moved, /Evidence paired-result/);
  const notes = json('moved/private/speaker-notes.json').notes;
  assert.equal(notes.find(row => row.text.includes(sentinel)).slideId, 'result');
  const receipt = json('moved/private/build-receipt.json');
  assert.equal(receipt.results[0].slideId, 'result');
  assert.equal(receipt.results[0].evidenceId, 'paired-result');
  assert.equal(receipt.artifacts[0].sha256, sha(Buffer.from(moved)));
  const verified = run('verify', 'moved', 'reordered.json');
  assert.equal(verified.status, 0, verified.stderr);
  assert.equal(JSON.parse(verified.stdout).status, 'bytes-reproduced');
  assert.equal(run('build', 'first').status, 1);
  assert.deepEqual(read(`first/${html}`), original);
  assert.equal(run('build', 'replay', 'reordered.json').status, 0);
  assert.deepEqual(read(`replay/${html}`), Buffer.from(moved));
  assert.deepEqual([read('outline.json'), read('notes.json')], frozenInputs);
});

function stage(root, pin, baseline = 'outline.json') {
  const result = spawnSync(process.execPath, [adapter, root, baseline, pin, 'editable-outline.md'], { encoding: 'utf8' });
  assert.ifError(result.error);
  return result;
}

test('Markdown stages title and order edits without notes and the existing deck builds and verifies the candidate', t => {
  const { root, read, json, run } = setup(t);
  const baseline = read('outline.json');
  const notes = read('notes.json');
  const markdown = read('editable-outline.md').toString('utf8');
  writeFileSync(join(root, 'editable-outline.md'), markdown.replace(/\r?\n/g, '\r\n').replace('Walkthrough orientation', 'Orientation révisée'));
  rmSync(join(root, 'notes.json'));
  const staged = stage(root, sha(baseline));
  assert.equal(staged.status, 0, staged.stderr);
  assert.equal(staged.stderr, '');
  assert.ok(!staged.stdout.includes(sentinel));
  assert.deepEqual(read('outline.json'), baseline);
  const expected = JSON.parse(baseline);
  const [intro, result, close] = expected.slides;
  expected.slides = [
    { ...intro, title: 'Orientation révisée', statement: 'Follow the synthetic evidence from its source to this local deck.' },
    { ...close, title: 'Next review steps', statement: 'Check the source and inspect the print view separately.' },
    result,
  ];
  assert.deepEqual(JSON.parse(staged.stdout), expected);
  writeFileSync(join(root, 'candidate.json'), staged.stdout);
  writeFileSync(join(root, 'notes.json'), notes);
  const built = run('build', 'markdown-deck', 'candidate.json');
  assert.equal(built.status, 0, built.stderr);
  const publicDeck = read(`markdown-deck/${html}`).toString('utf8');
  assert.deepEqual(order(publicDeck), ['intro', 'close', 'result']);
  assert.match(publicDeck, /Orientation révisée/);
  assert.doesNotMatch(publicDeck, /SYNTHETIC-PRIVATE-NOTE-41/);
  const stagedNotes = json('markdown-deck/private/speaker-notes.json').notes;
  const inputNotes = new Map(JSON.parse(notes).notes.map(row => [row.slideId, row.text]));
  assert.deepEqual(stagedNotes, ['intro', 'close', 'result'].map(slideId => ({ slideId, text: inputNotes.get(slideId) })));
  const receipt = json('markdown-deck/private/build-receipt.json');
  assert.equal(receipt.outlineSha256, sha(read('candidate.json')));
  assert.equal(receipt.results[0].slideId, result.id);
  assert.equal(receipt.results[0].claimId, result.claimId);
  assert.equal(receipt.results[0].evidenceId, result.evidenceId);
  const verified = run('verify', 'markdown-deck', 'candidate.json');
  assert.equal(verified.status, 0, verified.stderr);
  assert.equal(JSON.parse(verified.stdout).status, 'bytes-reproduced');
});

test('Markdown fails closed on result drift, unknown or duplicate IDs, unexpected markup and ambiguous JSON', t => {
  const { root, read } = setup(t);
  const baseline = read('outline.json');
  const markdown = read('editable-outline.md').toString('utf8').replaceAll('\r\n', '\n');
  const rejects = (result, message) => {
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
  };
  for (const [input, message] of [
    [markdown.replace('1 fixture unit', '9 fixture units'), /result statement cannot change/],
    [markdown.replace('ID: close', 'ID: unknown'), /Unknown or duplicate slide ID/],
    [markdown.replace('ID: close', 'ID: intro'), /Unknown or duplicate slide ID/],
    [markdown.replace('---\n', ''), /one Markdown section per reviewed slide/],
    [markdown.replace('Walkthrough orientation', '[Link](somewhere)'), /plain title and statement/],
    [markdown.replace('Walkthrough orientation', '**Emphasis**'), /plain title and statement/],
    [markdown.replace('Walkthrough orientation', '<!-- comment -->'), /plain title and statement/],
    [markdown.replace('ID: intro', 'ID: intro\nNotes: No inline notes'), /Invalid Markdown slide section/],
    [Buffer.concat([Buffer.from(markdown), Buffer.from([0xff])]), /strict UTF-8/],
  ]) {
    writeFileSync(join(root, 'editable-outline.md'), input);
    rejects(stage(root, sha(baseline)), message);
  }
  writeFileSync(join(root, 'editable-outline.md'), markdown);
  const changedBytes = Buffer.concat([baseline, Buffer.from(' ')]);
  writeFileSync(join(root, 'changed.json'), changedBytes);
  rejects(stage(root, sha(baseline), 'changed.json'), /Pinned reviewed outline bytes differ/);
  const duplicate = Buffer.from(baseline.toString('utf8').replace('"id": "result"', '"id": "wrong", "\\u0069d": "result"'));
  writeFileSync(join(root, 'duplicate.json'), duplicate);
  rejects(stage(root, sha(duplicate), 'duplicate.json'), /Duplicate reviewed outline JSON key/);
});

test('rejects changed or unsupported claims, stale reviews, altered figures, unsafe paths and duplicate keys', t => {
  const { root, read, json, put, run } = setup(t);
  const cases = [
    [input => { input.slides[1].statement = 'A new population claim.'; }, /exact reviewed statement/],
    [input => { input.claimReceipt.sha256 = 'f'.repeat(64); }, /Pinned claim receipt/],
    [input => { input.useRevision = 'synthetic-use-v2'; }, /Figure review is stale/],
    [input => { input.figure.name = '../figure.png'; }, /Invalid reviewed PNG/],
  ];
  for (const [index, [change, expected]] of cases.entries()) {
    const input = json('outline.json');
    change(input);
    put('changed.json', input);
    const blocked = run('build', `invalid-${index}`, 'changed.json');
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, expected);
    assert.equal(existsSync(join(root, `invalid-${index}`)), false);
  }
  const unsupported = json('claim-receipt.json');
  unsupported.status = 'not-ready';
  unsupported.claims[0].status = 'review-needed';
  put('unsupported.json', unsupported);
  const outline = json('outline.json');
  outline.claimReceipt = { name: 'unsupported.json', sha256: sha(read('unsupported.json')) };
  put('bad-review.json', outline);
  assert.match(run('build', 'unsupported-deck', 'bad-review.json').stderr, /stale or not ready/);
  writeFileSync(join(root, 'duplicate.json'), read('outline.json').toString('utf8').replace('{', '{"title":"wrong",'));
  assert.match(run('build', 'duplicate-deck', 'duplicate.json').stderr, /Duplicate JSON object key/);
  writeFileSync(join(root, 'figure.png'), Buffer.concat([read('figure.png'), Buffer.from([0])]));
  assert.match(run('build', 'bad-figure').stderr, /Pinned PNG bytes differ/);
});

test('byte replay refuses tampered or incomplete kits and extra public content', t => {
  const { root, read, run } = setup(t);
  assert.equal(run('build', 'kit').status, 0);
  const expected = read(`kit/${html}`);
  writeFileSync(join(root, 'kit', 'public', 'extra.txt'), 'unexpected');
  assert.match(run('verify', 'kit').stderr, /inventory differs/);
  rmSync(join(root, 'kit', 'public', 'extra.txt'));
  writeFileSync(join(root, 'kit', html), Buffer.concat([expected.subarray(0, expected.length - 1), Buffer.from(' ')]));
  assert.match(run('verify', 'kit').stderr, /Deck replay differs/);
  writeFileSync(join(root, 'kit', html), expected);
  rmSync(join(root, 'kit', 'private', 'build-receipt.json'));
  assert.match(run('verify', 'kit').stderr, /inventory differs/);
});
