import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { buildPack, readExample, reconcile } from '../../skills/research-viva-preparation/scripts/check-editable-viva-pack-and-stage-reconciliation.mjs';
import { buildExample as buildTimedBeamer, readExample as readTimedBeamer } from '../../skills/research-viva-preparation/scripts/check-timed-beamer-backup-evidence.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const ids = ['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'B01'];
const sectionIds = html => [...html.matchAll(/<section id="([SB]0\d)">/g)].map(match => match[1]);
const issue = (receipt, slide, code) => receipt.findings.some(row => row.slide === slide && row.code === code);

function variant(edit) {
  const input = readExample();
  edit(input);
  return buildPack(input);
}

test('viva packet: editable local outputs, evidence and stage parity, timed route, and held observations', () => {
  const input = readExample();
  const clean = buildPack(input);
  const { receipt, deck, handout, notes } = clean;
  assert.deepEqual(input.source.pages, [1, 2, 3]);
  assert.equal(input.source.captions.length, 2);
  assert.equal(receipt.preflight, 'local-output-built');
  assert.deepEqual(receipt.findings, []);
  assert.equal(receipt.plannedSeconds, 480);
  assert.deepEqual(receipt.unusedFigures, []);
  assert.equal(sha(deck), receipt.deckSha256);
  assert.equal(sha(handout), receipt.handoutSha256);
  assert.equal(sha(notes), receipt.notesSha256);
  assert.deepEqual(receipt.slides.map(row => row.id), ids);
  assert.deepEqual(sectionIds(deck), ids);
  assert.deepEqual(sectionIds(handout), ids);
  assert.match(deck, /Backup: Q and A only<\/h2>\s*<section id="B01">/);
  const notesOnRead = JSON.parse(notes).notes;
  assert.deepEqual(notesOnRead.map(row => row.id), ids);
  assert.equal(notesOnRead.at(-1).seconds, null);
  for (const [i, note] of notesOnRead.entries()) {
    assert.equal(sha(JSON.stringify(note)), receipt.slides[i].noteSha256);
    assert.equal(note.sourceSha256, receipt.slides[i].sourceSha256);
  }
  assert.doesNotMatch(deck + handout, /Speaker cue|<(?:script|iframe)\b|https?:\/\//i);
  assert.deepEqual(new Set(receipt.slides.map(row => `${row.page}:${row.locator}`)),
    new Set(['1:Scope paragraph 1', '2:Table 1 row A', '3:Limitations paragraph 1']));
  assert.deepEqual(receipt.slides.slice(1, 4).map(s => [s.figure.id, s.figure.revision, s.figure.page, s.figure.caption]),
    [['F1', 'r2', 2, 'K1'], ['F1', 'r2', 2, 'K1'], ['F2', 'r1', 3, 'K2']]);
  assert.match(deck, /Median sorting time: 12 seconds; interval: 10 to 14 seconds\./);
  assert.deepEqual([...deck.matchAll(/<summary>Stage (\d)<\/summary>/g)].map(m => m[1]), ['1', '2', '3']);
  assert.deepEqual(receipt.slides[2].stages, [1, 2, 3].map(number => ({ number, caption: 'K1' })));
  assert.match(handout, /Stage 3: Cards A and B placed\./);
  assert.doesNotMatch(handout, /Stage [12]:/);
  for (const html of [deck, handout]) {
    assert.equal([...html.matchAll(/<figcaption>Card positions in the mock run\. \(F1\/r2; p\. 2, K1\)<\/figcaption>/g)].length, 2);
  }

  const fiveMinutes = variant(({ plan }) => {
    plan.budgetSeconds = 300;
    [40, 60, 60, 40, 50, 50].forEach((seconds, i) => { plan.slides[i].seconds = seconds; });
    plan.slides[5].claim = 'C4';
  });
  assert.equal(fiveMinutes.receipt.plannedSeconds, 300);
  assert.ok(issue(fiveMinutes.receipt, 'S06', 'claim-not-in-reviewed-register'));
  assert.doesNotMatch(fiveMinutes.deck + fiveMinutes.handout + fiveMinutes.notes, /All future sorting runs are faster|id="S06"/);
  assert.equal(new Set(fiveMinutes.receipt.slides.map(s => s.locator)).size, 3);

  const bad = variant(({ assets, plan, source }) => {
    plan.slides[1].figure.revision = 'r1';
    delete plan.slides[1].interval;
    assets.delete('F1');
    source.captions[1].figure = 'F9'; // F2 still has bytes, but its caption no longer points back to it.
  });
  assert.equal(bad.receipt.preflight, 'blocked');
  assert.ok(issue(bad.receipt, 'S02', 'figure-revision-mismatch'));
  assert.ok(issue(bad.receipt, 'S02', 'result-interval-mismatch'));
  assert.ok(issue(bad.receipt, 'S03', 'asset-missing'));
  assert.ok(issue(bad.receipt, 'S04', 'orphan-figure'));
  assert.deepEqual(sectionIds(bad.deck), ['S01', 'S05', 'S06', 'B01']);
  assert.ok(issue(variant(({ assets }) => assets.set('F1', 'Changed fixture bytes.')).receipt, 'S02', 'asset-bytes-mismatch'));

  const edited = variant(({ plan }) => {
    plan.slides[4].seconds += 1;
    plan.slides[4].title = 'Amended scope limits';
  });
  assert.equal(edited.receipt.plannedSeconds, 481);
  assert.ok(issue(edited.receipt, undefined, 'time-budget-exceeded'));
  const stale = reconcile(edited, receipt, clean);
  for (const code of ['stale-receipt', 'deck-bytes-mismatch', 'notes-bytes-mismatch', 'S05:stale-notes', 'S05:stale-slide']) {
    assert.ok(stale.findings.includes(code), code);
  }
  const mismatched = structuredClone(receipt);
  mismatched.slides[1].unit = 'minutes';
  mismatched.slides[2].handoutStage = 2;
  mismatched.slides[3].id = 'S03';
  mismatched.slides[4].sourceRevision = 'paper-r1';
  mismatched.slides[4].noteSha256 = '0'.repeat(64);
  const held = reconcile(clean, mismatched, {
    deck: deck.replace('id="S04"', 'id="S03"'),
    notes, handout: handout.replace('Stage 3: Cards A and B placed.', 'Stage 2: Card A placed.'),
  });
  for (const code of ['deck-bytes-mismatch', 'handout-bytes-mismatch', 'slide-order-or-census-mismatch',
    'S02:result-export-mismatch', 'S03:stage-export-mismatch', 'S05:stale-source', 'S05:stale-notes']) {
    assert.ok(held.findings.includes(code), code);
  }
  assert.equal(held.readiness, 'held');
  assert.deepEqual(reconcile(clean, receipt, clean), { readiness: 'held', findings: [] });
  assert.ok(receipt.unobserved.includes('layout-clipping'));
  assert.ok(receipt.unobserved.includes('keyboard-and-narrow-layout'));
  assert.ok(receipt.unobserved.includes('pdf-and-pptx-round-trip'));

  const { thesisText, plan } = readTimedBeamer();
  const beamerSource = buildTimedBeamer(thesisText, plan);
  assert.equal(beamerSource.mainSeconds, 420);
  assert.ok(beamerSource.backupFrames > 0);
  assert.match(beamerSource.source, /\\appendix\b/); // Editable source only, no compile or render claim.
});
