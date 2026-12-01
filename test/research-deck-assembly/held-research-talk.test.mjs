import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { checkHeldResearchTalk } from '../../skills/research-deck-assembly/scripts/check-held-research-talk.mjs';

const scripts = {
  claim: 'research-claim-audit/scripts/claim-coverage.mjs',
  rights: 'research-figure-audit/scripts/check-figure-rights.mjs',
  deck: 'research-deck-assembly/scripts/deck.mjs',
  timing: 'research-viva-preparation/scripts/check-defense-brief.mjs',
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = value => sha(JSON.stringify(value));
const encode = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const order = ['setup', 'result', 'close'];
const ids = ['s-setup', 's-result', 's-close'];
const revision = 'fictional-card-paper-v1';
const useRevision = 'fixture-talk-v1';
const exactPassage = 'In three fictional paired rounds, Set B took 2 fewer seconds on average than Set A; no population inference was made.';
const shortening = 'In three fictional paired rounds, Set B averaged 2 seconds less than Set A.';
const caption = 'Fig. 1. Two example cards used in the fictional task.';
const locator = '/results/0/passage';
const figureLocator = '/figures/0';
const noteDrift = { code: 'note-drift', slideId: 'result', renderId: 's-result' };

function cli(name, args = [], { input, status = 0, error } = {}) {
  const script = fileURLToPath(new URL(`../../skills/${scripts[name]}`, import.meta.url));
  const result = spawnSync(process.execPath, [script, ...args], { input, encoding: 'utf8', timeout: 20000 });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stderr);
  if (error) assert.match(result.stderr, error);
  return result.stdout ? JSON.parse(result.stdout) : null;
}

// Fictional paper Fig. 1: two sample cards, not a data plot.
function cardFigure() {
  const width = 48, height = 24;
  const pixels = Buffer.alloc((width + 1) * height, 255);
  for (let y = 0; y < height; y++) {
    const i = y * (width + 1);
    pixels[i] = 0;
    if (y >= 4 && y < 20) {
      pixels.fill(68, i + 6, i + 22);
      pixels.fill(140, i + 28, i + 44);
    }
  }
  const chunk = (type, bytes) => {
    const body = Buffer.concat([Buffer.from(type), bytes]);
    const size = Buffer.alloc(4), checksum = Buffer.alloc(4);
    size.writeUInt32BE(bytes.length); checksum.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, checksum]);
  };
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.from([0, 0, 0, width, 0, 0, 0, height, 8, 0, 0, 0, 0])),
    chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}

function fixture() {
  const figure = cardFigure();
  const paper = encode({ revision, title: 'A fictional card-sorting exercise', methods: 'Sort cards from Set A and Set B in three paired rounds.',
    results: [{ passage: exactPassage, pairedSeconds: [[11, 9], [14, 11], [12, 11]] }],
    figures: [{ id: 'fig-1', caption, sha256: sha(figure) }] });
  const notes = { schemaVersion: 1, kind: 'research-deck-notes', notes: [
    { slideId: 'setup', text: 'Introduce the fictional sorting task.' },
    { slideId: 'result', text: `${shortening} Do not generalize beyond these rounds.` },
    { slideId: 'close', text: 'Invite questions about the exercise.' },
  ] };
  // Stub declarations for fictional materials; neither identity nor permissions are asserted.
  const handoff = encode({ schemaVersion: 1, kind: 'synthetic-research-talk-handoff', paperSha256: sha(paper), paperRevision: revision,
    claim: { locator, quote: exactPassage, sha256: digest(['sort-time', useRevision, 'measured', shortening]) },
    figure: { locator: figureLocator, sha256: sha(figure) }, budgetSeconds: 45,
    notes: notes.notes.map(({ slideId, text }, i) => ({ slideId, sha256: sha(text), speechSeconds: [12, 25, 8][i] })) });
  return { paper, figure, handoff, notes };
}

function assemble(t, { paper, figure, handoff, notes }, { statement = shortening, reject } = {}) {
  const root = mkdtempSync(join(process.env.HELD_TALK_TMPDIR || tmpdir(), 'held-talk-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (name, bytes) => {
    writeFileSync(join(root, name), bytes, { flag: 'wx' });
    return { name, sha256: sha(bytes) };
  };
  const get = (...parts) => readFileSync(join(root, ...parts));
  const parsed = JSON.parse(paper);
  const heldEvidence = { ...put('paper.json', paper), id: 'passage-1' };
  const png = put('fig-1.png', figure);
  const measured = { id: 'sort-time', kind: 'measured', text: shortening };
  const evidence = { id: heldEvidence.id, kind: 'measured-result', sourceRevision: revision, locator,
    access: 'available', contentSha256: heldEvidence.sha256 };
  const reviewerId = 'fixture-declaration-only';
  const claims = { schemaVersion: 1, kind: 'claim-worklist', manuscriptRevision: useRevision, claims: [measured], evidence: [evidence],
    reviews: [{ claimId: measured.id, evidenceId: evidence.id, reviewerId, judgment: 'supports',
      claimSha256: digest([measured.id, useRevision, measured.kind, measured.text]),
      evidenceSha256: digest([evidence.id, evidence.kind, evidence.sourceRevision, evidence.locator, evidence.access, evidence.contentSha256]) }] };
  const component = { origin: 'original', sourceRevision: revision, sourceSha256: png.sha256 };
  const rights = { schemaVersion: 1, kind: 'figure-rights-worklist', releaseRevision: useRevision,
    figures: [{ id: 'fig-1', figureSha256: png.sha256, components: [{ id: 'card-art', ...component,
      rights: { ...component, decision: 'cleared', reviewerId, releaseRevision: useRevision, figureSha256: png.sha256,
        evidenceRef: 'Synthetic declaration for original fixture pixels, not a permission claim.' } }] }] };
  function review(name, work) {
    const ref = put(`${name}.json`, encode(work));
    return [ref, put(`${name}-receipt.json`, encode(cli(name, [join(root, ref.name)])))];
  }
  const [claimWorklist, claimReceipt] = review('claim', claims);
  const [rightsWorklist, rightsReceipt] = review('rights', rights);
  const outline = put('outline.json', encode({ schemaVersion: 1, kind: 'reviewed-research-deck', title: parsed.title,
    useRevision, claimWorklist, claimReceipt, heldEvidence, figure: { ...png, id: 'fig-1', width: 48, height: 24,
      caption: parsed.figures[0].caption, alt: 'Two rectangular sample cards.', rightsWorklist, rightsReceipt }, slides: [
    { id: 'setup', kind: 'orientation', title: 'Task', statement: parsed.methods },
    { id: 'result', kind: 'result', title: 'Result', statement, claimId: measured.id, evidenceId: evidence.id },
    { id: 'close', kind: 'takeaway', title: 'Questions', statement: 'Questions about the exercise?' },
  ] }));
  const notesRef = put('notes.json', encode(notes));
  put('handoff.json', handoff);
  const args = [root, outline.name, notesRef.name, 'kit'];
  if (reject) return cli('deck', ['build', ...args], { status: 1, error: reject });
  assert.equal(cli('deck', ['build', ...args]).status, 'built-not-visually-reviewed');
  const replay = cli('deck', ['verify', ...args]);
  const snapshots = { paper: get('paper.json'), figure: get('fig-1.png'), handoff: get('handoff.json'), outline: get(outline.name),
    notes: get(notesRef.name), html: get('kit', 'public', 'deck.html'), privateNotes: get('kit', 'private', 'speaker-notes.json'),
    receipt: get('kit', 'private', 'build-receipt.json') };
  return { snapshots, replay, claimWorklist, heldEvidence };
}

function rebindHtml(snapshots, html) {
  const bytes = Buffer.from(html);
  const receipt = JSON.parse(snapshots.receipt);
  Object.assign(receipt.artifacts.find(row => row.path === 'public/deck.html'), { sha256: sha(bytes), bytes: bytes.length });
  return { ...snapshots, html: bytes, receipt: encode(receipt) };
}

function changeHandoff(snapshots, edit) {
  const record = JSON.parse(snapshots.handoff);
  edit(record);
  return { ...snapshots, handoff: encode(record) };
}

function drift(input) {
  const notes = structuredClone(input.notes);
  notes.notes.find(note => note.slideId === 'result').text = 'Set B is always faster than Set A.';
  return { ...input, notes };
}

test('original: synthetic paper to editable outline, timed HTML deck and separate notes with one drift finding', t => {
  const input = fixture();
  const { snapshots, replay, claimWorklist, heldEvidence } = assemble(t, input);
  const report = checkHeldResearchTalk(snapshots);
  assert.equal(JSON.parse(snapshots.outline).kind, 'reviewed-research-deck');
  assert.equal(replay.status, 'bytes-reproduced');
  assert.equal(replay.exportSha256, report.exportSha256);
  assert.deepEqual(replay.slideOrder, order);
  assert.deepEqual(JSON.parse(snapshots.privateNotes).notes, input.notes.notes);
  assert.doesNotMatch(snapshots.html.toString(), /Do not generalize beyond these rounds/);
  assert.deepEqual(report.timing.map(row => [row.slideId, row.speechSeconds]), [['setup', 12], ['result', 25], ['close', 8]]);
  assert.deepEqual(report.timing.map(row => row.notesSha256), input.notes.notes.map(row => sha(row.text)));
  assert.equal(report.budgetSeconds, 45);
  const brief = { schemaVersion: 1, kind: 'defense-brief-worklist', thesisSha256: claimWorklist.sha256,
    deckSha256: report.exportSha256, budgetSeconds: report.budgetSeconds,
    claims: [{ id: 'sort-time', thesisSha256: claimWorklist.sha256, evidenceSha256: heldEvidence.sha256, status: 'verified' }],
    slides: report.timing.map(({ slideId, notesSha256, speechSeconds }) => ({ id: slideId, notesSha256, speechSeconds,
      kind: slideId === 'result' ? 'evidence' : 'orientation', visual: null,
      references: slideId === 'result' ? [{ claimId: 'sort-time', evidenceSha256: heldEvidence.sha256 }] : [],
    })) };
  const timing = cli('timing', [], { input: encode(brief) });
  assert.equal(timing.status, 'declared-brief-reconciled');
  assert.equal(timing.totalSeconds, report.totalSeconds);
  assert.equal(timing.deckSha256, sha(snapshots.html));
  assert.equal(report.totalSeconds, 45);
  const source = JSON.parse(input.paper);
  assert.deepEqual(source.results[0].pairedSeconds.map(([a, b]) => a - b), [2, 3, 1]);
  assert.equal(report.claim.text, shortening);
  assert.equal(report.claim.quote, source.results[0].passage);
  assert.ok(report.claim.text.length < report.claim.quote.length);
  assert.equal(report.figure.sha256, source.figures[0].sha256);
  assert.equal(report.claim.renderId, report.figure.renderId);
  assert.deepEqual(report.findings, []);
  assert.deepEqual(checkHeldResearchTalk(changeHandoff(snapshots, row => { row.budgetSeconds = 44; })).findings,
    [{ code: 'time-budget-exceeded' }]);
  assemble(t, input, { statement: 'Set B is faster.', reject: /exact reviewed statement/ });
  const variant = assemble(t, drift(input));
  assert.deepEqual(variant.snapshots.html, snapshots.html);
  assert.deepEqual(checkHeldResearchTalk(variant.snapshots).findings, [noteDrift]);
});

test('consolidated: exact paper passage and figure bytes tie to one render ID even when the note drifts', t => {
  const input = fixture();
  const { snapshots } = assemble(t, input);
  const report = checkHeldResearchTalk(snapshots);
  const binding = { renderId: 's-result', sourceRevision: revision, paperSha256: sha(input.paper) };
  assert.deepEqual(report.ids, ids);
  assert.deepEqual(report.claim, { ...binding, locator, text: shortening, quote: exactPassage });
  assert.deepEqual(report.figure, { ...binding, locator: figureLocator, id: 'fig-1', sha256: sha(input.figure) });
  const variant = assemble(t, drift(input));
  const drifted = checkHeldResearchTalk(variant.snapshots);
  assert.deepEqual(drifted, { ...report, findings: [noteDrift], timing: report.timing.map(row => row.slideId === 'result' ?
    { ...row, notesSha256: sha('Set B is always faster than Set A.') } : row) });
  assert.notEqual(sha(variant.snapshots.notes), sha(snapshots.notes));
});

test('rejects stale bytes and false lineage even when altered HTML is rehashed into the receipt', t => {
  const { snapshots } = assemble(t, fixture());
  const html = snapshots.html.toString();
  const wrongId = html.replace('section id="s-result"', 'section id="s-other"');
  const image = html.match(/<figure>.*?<\/figure>/s)[0];
  assert.throws(() => checkHeldResearchTalk({ ...snapshots, html: Buffer.from(wrongId) }), /Kit bytes/);
  assert.throws(() => checkHeldResearchTalk(rebindHtml(snapshots, wrongId)), /Render IDs/);
  assert.throws(() => checkHeldResearchTalk(rebindHtml(snapshots, html.replace(shortening, 'Set B is faster.'))), /Slide content/);
  assert.throws(() => checkHeldResearchTalk(rebindHtml(snapshots, html.replace(locator, '/results/1/passage'))), /Claim lineage/);
  assert.throws(() => checkHeldResearchTalk(rebindHtml(snapshots, html.replace(image, '').replace('</section>', `${image}</section>`))), /Figure lineage/);
  assert.throws(() => checkHeldResearchTalk(rebindHtml(snapshots, html.replace(/(src="data:image\/png;base64,)[A-Za-z0-9+/=]+/, '$1AAAA'))), /Figure lineage/);
  assert.throws(() => checkHeldResearchTalk(changeHandoff(snapshots, row => { row.claim.quote = 'Not in the paper.'; })), /Exact passage/);
  assert.throws(() => checkHeldResearchTalk(changeHandoff(snapshots, row => { row.claim.sha256 = 'f'.repeat(64); })), /Claim lineage/);
  assert.throws(() => checkHeldResearchTalk(changeHandoff(snapshots, row => { row.notes.pop(); })), /planned duration/);
  assert.throws(() => checkHeldResearchTalk({ ...snapshots, paper: encode({ ...JSON.parse(snapshots.paper), title: 'New revision' }) }), /Paper revision or bytes/);
  const wrongFigure = Buffer.from(snapshots.figure);
  wrongFigure[35] ^= 1;
  assert.throws(() => checkHeldResearchTalk({ ...snapshots, figure: wrongFigure }), /Source figure/);
  assert.throws(() => checkHeldResearchTalk({ ...snapshots, privateNotes: Buffer.from('{}') }), /Kit bytes/);
});
