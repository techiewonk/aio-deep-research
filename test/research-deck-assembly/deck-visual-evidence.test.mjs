import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-deck-assembly/', import.meta.url);
const script = fileURLToPath(new URL('scripts/visual-evidence.mjs', skill));
const fixture = new URL('assets/visual-evidence/', skill);
const seed = 'b4d09d3304ae41116c038a313ffdfe5ef088c52e4fa4d308afa982c9fdfe5062';
const corrected = '4efbdf86e6c626d28ef027632a516c10f1d3fdc3428189a4aaa1b80c20582599';
const load = name => new URL(name, fixture);

function run(root, deck, review, sha, ids = ['result', 'intro', 'result']) {
  const result = spawnSync(process.execPath, [script, root, deck, review, sha, ...ids], { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function outcome(result, code, reasons, introReasons = []) {
  assert.equal(result.status, code, result.stderr);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout);
  assert.equal(report.basis, 'human-declarations-only');
  assert.equal(report.status, code ? 'held' : 'declared-checks-clear');
  assert.deepEqual(report.slides, [
    { slideId: 'intro', status: introReasons.length ? 'held' : 'declared-checks-clear', reasons: introReasons },
    { slideId: 'result', status: reasons.length ? 'held' : 'declared-checks-clear', reasons },
  ]);
  assert.doesNotMatch(result.stdout, /ocrText|reviewedText/);
  return report;
}

function invalid(result, error) {
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, error);
}

const fixtureRoot = fileURLToPath(fixture);
test('seeded clipping and conflicting recorded OCR hold the result; corrected bytes and declarations clear both checks', () => {
  const held = outcome(run(fixtureRoot, 'seed.html', 'seed-review.json', seed), 2, ['legend-clipped', 'numeric-conflict']);
  assert.equal(held.deckSha256, seed);
  assert.equal(held.numericSlideId, 'result');
  const clear = outcome(run(fixtureRoot, 'corrected.html', 'corrected-review.json', corrected), 0, []);
  assert.equal(clear.deckSha256, corrected);
});

test('Markdown handoff preserves private notes separately while the clipped and conflicting draft is held', t => {
  const root = mkdtempSync(join(tmpdir(), 'deck-visual-handoff-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(new URL('assets/synthetic/', skill), root, { recursive: true });
  const sha = value => createHash('sha256').update(value).digest('hex');
  const tool = (name, ...args) => {
    const result = spawnSync(process.execPath, [fileURLToPath(new URL(`scripts/${name}`, skill)), ...args], { encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const outline = JSON.parse(readFileSync(join(root, 'outline.json'), 'utf8'));
  outline.figure.caption = 'Legend: dark teal is the placement marker; light teal is the comparison marker.';
  const reviewedOutline = JSON.stringify(outline);
  writeFileSync(join(root, 'legend-outline.json'), reviewedOutline);
  const candidate = tool('markdown-outline.mjs', root, 'legend-outline.json', sha(reviewedOutline), 'editable-outline.md');
  writeFileSync(join(root, 'candidate.json'), candidate);
  tool('deck.mjs', 'build', root, 'candidate.json', 'notes.json', 'ready-kit');
  const replay = JSON.parse(tool('deck.mjs', 'verify', root, 'candidate.json', 'notes.json', 'ready-kit'));
  assert.deepEqual(replay.slideOrder, ['intro', 'close', 'result']);
  const notes = readFileSync(join(root, 'ready-kit', 'private', 'speaker-notes.json'), 'utf8');
  const approved = readFileSync(join(root, 'ready-kit', 'public', 'deck.html'), 'utf8');
  assert.match(notes, /SYNTHETIC-PRIVATE-NOTE-41/);
  assert.doesNotMatch(approved, /SYNTHETIC-PRIVATE-NOTE-41/);
  assert.match(approved, /Evidence paired-result · \/meanDifference/);
  // A negative review copy, not an approved/replayable deck artifact. The local visual inspection is separate.
  const clipped = approved.replace('figcaption{margin-top:6px}', 'figcaption{margin-top:6px;width:6ch;overflow:hidden;white-space:nowrap}');
  assert.notEqual(clipped, approved);
  const checkDraft = (name, html, legend, numeric) => {
    const pin = sha(html);
    writeFileSync(join(root, `${name}.html`), html);
    const findings = replay.slideOrder.map(slideId => ({ slideId, legend: slideId === 'result' ? legend : 'clear',
      numeric: slideId === 'result' ? numeric : null }));
    writeFileSync(join(root, `${name}.json`), JSON.stringify({ schemaVersion: 1, kind: 'human-declared-deck-visual-review',
      deckSha256: pin, findings }));
    return run(root, `${name}.html`, `${name}.json`, pin, ['result', ...replay.slideOrder]);
  };
  const held = checkDraft('clipped-copy', clipped, 'clipped', { status: 'conflict', ocrText: '7', reviewedText: '1' });
  assert.equal(held.status, 2, held.stderr);
  assert.deepEqual(JSON.parse(held.stdout).slides.at(-1).reasons, ['legend-clipped', 'numeric-conflict']);
  const clear = checkDraft('checked-copy', approved, 'clear', { status: 'match', ocrText: '1', reviewedText: '1' });
  assert.equal(clear.status, 0, clear.stderr);
  assert.equal(JSON.parse(clear.stdout).deckSha256, replay.exportSha256);
  assert.equal(readFileSync(join(root, 'ready-kit', 'public', 'deck.html'), 'utf8'), approved);
});

test('the old review does not follow corrected deck bytes or clear a stale slide', () => {
  outcome(run(fixtureRoot, 'corrected.html', 'seed-review.json', corrected), 2,
    ['stale-review', 'legend-clipped', 'numeric-conflict'], ['stale-review']);
  outcome(run(fixtureRoot, 'seed.html', 'corrected-review.json', seed), 2, ['stale-review'], ['stale-review']);
  invalid(run(fixtureRoot, 'corrected.html', 'corrected-review.json', seed), /Pinned deck bytes differ/);
});

test('no declaration can be reused after even a one-byte change; expected IDs must be unique and include the numeric target', t => {
  const root = mkdtempSync(join(tmpdir(), 'deck-visual-evidence-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  copyFileSync(load('corrected-review.json'), join(root, 'review.json'));
  writeFileSync(join(root, 'deck.html'), Buffer.concat([readFileSync(load('corrected.html')), Buffer.from(' ')]));
  invalid(run(root, 'deck.html', 'review.json', corrected), /Pinned deck bytes differ/);
  invalid(run(fixtureRoot, 'corrected.html', 'corrected-review.json', corrected, ['result', 'intro', 'intro', 'result']), /Usage/);
  invalid(run(fixtureRoot, 'corrected.html', 'corrected-review.json', corrected, ['result', 'intro']), /Usage/);
});

test('unknown, contradictory, missing, extra and duplicate findings cannot clear a slide', t => {
  const root = mkdtempSync(join(tmpdir(), 'deck-visual-evidence-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  copyFileSync(load('corrected.html'), join(root, 'deck.html'));
  const path = join(root, 'review.json');
  const baseline = readFileSync(load('corrected-review.json'), 'utf8');
  const cases = [
    ['unknown check states', (_, row) => { row.legend = 'unknown'; row.numeric.status = 'unknown'; }, ['legend-unknown', 'numeric-unknown']],
    ['open clipping alone', (_, row) => { row.legend = 'clipped'; }, ['legend-clipped']],
    ['open numeric conflict alone (no normalization)', (_, row) => {
      row.numeric = { status: 'conflict', ocrText: '42', reviewedText: '42.0' };
    }, ['numeric-conflict']],
    ['match with conflicting strings', (_, row) => { row.numeric.reviewedText = '24'; }, ['contradictory-numeric-finding']],
    ['conflict with matching strings', (_, row) => { row.numeric.status = 'conflict'; }, ['contradictory-numeric-finding']],
    ['non-text number', (_, row) => { row.numeric.ocrText = 42; }, ['invalid-numeric-text']],
    ['no numeric finding on the required slide', (_, row) => { row.numeric = null; }, ['invalid-numeric-finding']],
    ['missing slide', rows => { rows.pop(); }, ['missing-slide-finding']],
    ['duplicate slide', (rows, row) => { rows.push(row); }, ['duplicate-slide-finding']],
    ['unexpected slide', (rows, row) => { rows.push({ ...row, slideId: 'other' }); }, ['unexpected-finding-slide'], ['unexpected-finding-slide']],
  ];
  for (const [label, change, resultReasons, introReasons] of cases) {
    const review = JSON.parse(baseline);
    change(review.findings, review.findings[1]);
    writeFileSync(path, JSON.stringify(review));
    try { outcome(run(root, 'deck.html', 'review.json', corrected), 2, resultReasons, introReasons); }
    catch (error) { throw new Error(label, { cause: error }); }
  }
  writeFileSync(path, baseline.replace('"status": "match"', '"status": "conflict", "st\\u0061tus": "match"'));
  invalid(run(root, 'deck.html', 'review.json', corrected), /Duplicate review JSON key/);
});
