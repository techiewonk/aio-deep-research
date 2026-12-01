import assert from 'node:assert/strict';
import test from 'node:test';
import {
  digest, reconstructionReceipt, surveyVisuals, posterReview, conferenceOutline, reviewConferenceOutline,
  previewSequence, sequenceRereview, rebuildLabels,
} from '../../../skills/research-figure-planning/scripts/check-offline-figure-handoffs.mjs';

const file = bytes => ({ bytes, sha256: digest(bytes) });
const svg = text => `<svg xmlns="http://www.w3.org/2000/svg"><text x="2" y="12" font-family="serif">${text}</text></svg>`;
function receiptFixture() {
  const reference = file('reference label: Tray');
  const editable = file(svg('Tray'));
  const page = file('fictional compiled page revision A');
  return { reference, editable, page, scale: 1, labels: { tray: { text: 'Tray', font: 'serif' } },
    mapping: { tray: { sourceRegion: 'left label', referenceText: 'Tray' } },
    proof: { referenceSha256: reference.sha256, sourceSha256: editable.sha256, pageSha256: page.sha256, scale: 1,
      geometryMatches: true, edgesMatch: true, labels: { tray: { text: 'Tray', font: 'serif', clipped: false } } } };
}

test('F1 reconstruction: same-revision size observations reject clipping and font change independently', () => {
  const clean = receiptFixture();
  assert.deepEqual(reconstructionReceipt(clean), { issues: [], observationStatus: 'supplied-record-only' });
  for (const [mutate, issue] of [[label => { label.clipped = true; }, 'clipping:tray'],
    [label => { label.font = 'monospace'; }, 'font:tray']]) {
    const input = structuredClone(clean);
    mutate(input.proof.labels.tray);
    assert.deepEqual(reconstructionReceipt(input).issues, [issue]);
  }
  assert.deepEqual(reconstructionReceipt({ ...clean, page: file('other page revision') }).issues, ['intended-size-proof-missing-or-stale']);
  assert.equal(reconstructionReceipt({ ...clean, reference: { ...clean.reference, bytes: 'changed' } }).issues[0], 'reference-pin');
  assert.deepEqual(reconstructionReceipt({ ...clean, mapping: {} }).issues, ['mapping:tray', 'reference-text:tray']);
});

test('F1 survey: three notes yield one timeline and two citation-linked briefs without replacing reviewed work', () => {
  const notes = Object.freeze([
    Object.freeze({ key: 'toy-test', milestone: 'Tested a tray', year: 2010 }),
    Object.freeze({ key: 'toy-fold', milestone: 'Folded a tray' }),
    Object.freeze({ key: 'toy-sketch', milestone: 'Sketched a tray', year: 2000 }),
  ]);
  const specs = [{ id: 'sequence', question: 'What came first?', citationKeys: ['toy-test', 'toy-sketch'] },
    { id: 'process', question: 'How was it folded?', citationKeys: ['toy-fold'] }];
  const result = surveyVisuals(notes, specs);
  assert.deepEqual(result.timeline.dated.map(x => x.key), ['toy-sketch', 'toy-test']);
  assert.deepEqual(result.timeline.undated, [{ key: 'toy-fold', milestone: 'Folded a tray', dateStatus: 'unknown' }]);
  assert.deepEqual(result.briefs, specs);
  const reviewed = Object.freeze({ ...result, status: 'fixture-reviewed' });
  const before = JSON.stringify(reviewed);
  const bad = [specs[0], { ...specs[1], citationKeys: ['invented-key'] }];
  assert.throws(() => surveyVisuals(notes, bad), /Unknown citation key: invented-key/);
  assert.throws(() => surveyVisuals(notes, bad, reviewed), /must not be overwritten/);
  assert.throws(() => surveyVisuals(notes, specs, reviewed), /must not be overwritten/);
  assert.equal(JSON.stringify(reviewed), before);
});

test('F1 poster: budget, walkthrough result parity and same-export caveat/axis observations', () => {
  const result = 'Both empty trays held the card.';
  const plan = { areaPercent: { question: 25, result: 55, caveat: 20 }, scale: 1, primaryResult: result,
    walkBy: { seconds: 30, result, script: `What held? ${result}` },
    explanation: { seconds: 180, result, script: `We tested two trays. ${result} Loaded trays were not tested.` } };
  const master = file(JSON.stringify(plan)), pdf = file('fictional poster PDF revision A');
  const proof = { planSha256: digest(JSON.stringify(plan)), masterSha256: master.sha256, pdfSha256: pdf.sha256, scale: 1, caveatClipped: true, axisReadable: false };
  assert.deepEqual(posterReview(plan).issues, []);
  assert.equal(posterReview(plan).observationStatus, 'not-tested');
  assert.deepEqual(posterReview(plan, { master, pdf, proof }), { issues: ['clipped-or-unobserved-caveat', 'unreadable-or-unobserved-axis'], observationStatus: 'supplied-record-only' });
  assert.deepEqual(posterReview(plan, { master, pdf, proof: { ...proof, caveatClipped: false, axisReadable: true } }).issues, []);
  assert.equal(posterReview(plan, { master, pdf: file('different'), proof }).observationStatus, 'not-tested');
  assert.deepEqual(posterReview({ ...plan, areaPercent: { question: 60, result: 30, caveat: 10 },
    walkBy: { seconds: 30, result, script: 'It did not hold.' } }).issues, ['panel-budget', 'primary-result-drift']);
});

test('F1 conference: fixed paper yields ten minutes with notes; omitted caveat and stale PDF record fail independently', () => {
  const paper = file(JSON.stringify({ question: 'Can a tray hold a card?', method: 'Try two empty trays.',
    result: 'Both held the card.', caveat: 'Loaded trays were not tested.' }));
  const plan = conferenceOutline(paper.bytes, paper.sha256);
  assert.equal(plan.slides.reduce((sum, slide) => sum + slide.seconds, 0), 600);
  assert.ok(plan.slides.every(slide => slide.notes.includes(slide.text)));
  const stale = { ...plan, slides: plan.slides.map(slide => slide.id === 'caveat' ? { ...slide, text: '', notes: 'Questions' } : slide) };
  const pdf = file('fictional PDF of earlier outline');
  const record = { outlineSha256: digest(JSON.stringify(stale)), pdfSha256: pdf.sha256 };
  const review = (outline, receipt) => reviewConferenceOutline(paper.bytes, paper.sha256, outline, receipt, pdf.bytes);
  assert.deepEqual(review(stale, record), ['missing-or-changed:caveat']);
  assert.deepEqual(review(plan, record), ['stale-or-unbound-pdf']);
  assert.deepEqual(review(stale, { ...record, pdfSha256: digest('newer PDF') }), ['missing-or-changed:caveat', 'stale-or-unbound-pdf']);
  assert.deepEqual(review(plan, { ...record, outlineSha256: digest(JSON.stringify(plan)) }), []);
  assert.throws(() => conferenceOutline(paper.bytes, digest('other paper')), /revision mismatch/);
});

function sequenceFixture() {
  return {
    figures: [{ id: 'decoration', openingEvidence: '', panels: [{ id: 'cover', bytes: 'bright mockup' }, { id: 'dup', bytes: 'same detail' }] },
      { id: 'method', openingEvidence: 'fixed toy protocol, step 1', panels: [{ id: 'setup', bytes: 'tray setup' }] },
      { id: 'result', openingEvidence: 'fixed toy ledger, row 3', panels: [{ id: 'main', bytes: 'tray result' }, { id: 'detail', bytes: 'same detail' }] }],
    references: [{ locator: 'p1', panelId: 'main' }, { locator: 'p2', panelId: 'setup' }, { locator: 'p3', panelId: 'dup' }, { locator: 'p4', panelId: 'cover' }],
    missingAnalysis: ['loaded-tray-check'],
  };
}
const newOrder = ['result', 'decoration', 'method'];
const removal = preview => ({ panelId: 'dup', duplicateOf: 'detail', action: 'remove-redundant',
  reason: 'Same detail, retained next to primary result', sourceSha256: preview.sourceSha256 });

test('F2 sequence: explicit revision-bound removal, unchanged hashes and reconciled references', () => {
  const input = sequenceFixture();
  const original = previewSequence(input, ['method', 'result', 'decoration']);
  const before = JSON.stringify(input);
  const reorderOnly = previewSequence(input, newOrder);
  assert.equal(reorderOnly.ordered[1].panels.length, 2);
  assert.throws(() => previewSequence(input, newOrder, [{ ...removal(original), sourceSha256: digest('other') }]), /explicit redundancy decision/);
  const proposal = previewSequence(input, newOrder, [removal(original)]);
  assert.deepEqual(proposal.omissions, [removal(original)]);
  assert.deepEqual(proposal.ordered.map(x => x.id), newOrder);
  assert.equal(proposal.ordered[0].bytes, original.ordered[1].bytes);
  assert.equal(proposal.ordered[0].sha256, original.ordered[1].sha256);
  assert.equal(proposal.ordered[2].bytes, original.ordered[0].bytes);
  assert.equal(proposal.ordered[2].sha256, original.ordered[0].sha256);
  assert.notEqual(proposal.ordered[1].sha256, original.ordered[2].sha256);
  assert.equal(proposal.ordered[1].panels[0].sha256, original.ordered[2].panels[0].sha256);
  assert.deepEqual(proposal.references, [
    { locator: 'p1', panelId: 'main', display: 'Figure 1, panel 1' },
    { locator: 'p2', panelId: 'setup', display: 'Figure 3, panel 1' },
    { locator: 'p3', panelId: 'detail', display: 'Figure 1, panel 2' },
    { locator: 'p4', panelId: 'cover', display: 'Figure 2, panel 1' },
  ]);
  assert.equal(JSON.stringify(input), before);
});

test('F2 re-review: weak opening rejected; omission and missing analysis remain distinct', () => {
  const input = sequenceFixture();
  assert.throws(() => previewSequence(input, ['decoration', 'method', 'result']), /Opening figure needs an evidence anchor/);
  const baseline = previewSequence(input, newOrder);
  const proposal = previewSequence(input, newOrder, [removal(baseline)]);
  assert.equal(proposal.openingEvidence, 'fixed toy ledger, row 3');
  assert.throws(() => sequenceRereview(proposal, { previewSha256: baseline.previewSha256, omittedPanelIds: ['dup'] }), /Stale/);
  assert.deepEqual(sequenceRereview(proposal, { previewSha256: proposal.previewSha256, omittedPanelIds: [] }).omissions,
    [{ panelId: 'dup', status: 'open' }]);
  assert.deepEqual(sequenceRereview(proposal, { previewSha256: proposal.previewSha256, omittedPanelIds: ['dup'] }), {
    observationStatus: 'supplied-record-only', omissions: [{ panelId: 'dup', status: 'recorded-absent' }],
    missingAnalysis: [{ id: 'loaded-tray-check', status: 'open' }],
  });
  assert.equal(proposal.references.find(x => x.locator === 'p3').panelId, 'detail');
  assert.equal(proposal.ordered[0].sha256, baseline.ordered[0].sha256);
});

function rebuiltProof(reference, rebuilt) {
  const page = file('fictional page observation target');
  return { reference, editable: rebuilt.editable, mapping: rebuilt.mapping, labels: rebuilt.labels, page, scale: 1,
    proof: { referenceSha256: reference.sha256, sourceSha256: rebuilt.editable.sha256, pageSha256: page.sha256,
      scale: 1, geometryMatches: true, edgesMatch: true, labels: Object.fromEntries(Object.entries(rebuilt.labels)
        .map(([id, label]) => [id, { ...label, clipped: false }])) } };
}

test('F2 raster transcription: ambiguous glyph stays open even when supplied page text matches', () => {
  // A single hand-transcribed glyph could be O or 0; no OCR is implied.
  const raster = file('P1\n3 5\n0 1 0\n1 0 1\n1 0 1\n1 0 1\n0 1 0\n');
  const draft = file(JSON.stringify([{ id: 'glyph', text: 'O', sourceRegion: 'x0..2,y0..4', ambiguous: true }]));
  const rebuilt = rebuildLabels(raster, draft);
  assert.match(rebuilt.editable.bytes, /<text id="glyph"[^>]*>O<\/text>/);
  assert.equal(rebuilt.referenceSha256, raster.sha256);
  assert.equal(rebuilt.mapping.glyph.sourceRegion, 'x0..2,y0..4');
  const receipt = rebuiltProof(raster, rebuilt);
  assert.deepEqual(reconstructionReceipt(receipt).issues, ['ambiguous:glyph']);
  receipt.proof.labels.glyph.text = '0';
  receipt.proof.labels.glyph.clipped = true;
  assert.deepEqual(reconstructionReceipt(receipt).issues, ['ambiguous:glyph', 'page-text:glyph', 'clipping:glyph']);
});

test('F2 rebuild: two exact corrections, separate pins and unchanged reference-only delivery', () => {
  const reference = file('<svg xmlns="http://www.w3.org/2000/svg"><text x="2" y="16">Tray</text><text x="80" y="16">Card</text></svg>');
  const draft = file(JSON.stringify([{ id: 'tray', text: 'Try', referenceText: 'Tray', sourceRegion: 'left' },
    { id: 'card', text: 'Cord', referenceText: 'Card', sourceRegion: 'right' }]));
  const corrections = [{ id: 'tray', from: 'Try', to: 'Tray' }, { id: 'card', from: 'Cord', to: 'Card' }];
  assert.deepEqual(rebuildLabels(reference), { mode: 'reference-only', referenceSha256: reference.sha256, bytes: reference.bytes });
  const rebuilt = rebuildLabels(reference, draft, corrections);
  assert.equal(rebuilt.mode, 'editable-reconstruction');
  assert.equal(rebuilt.referenceSha256, reference.sha256);
  assert.equal(rebuilt.draftSha256, draft.sha256);
  assert.equal(rebuilt.editable.sha256, digest(rebuilt.editable.bytes));
  assert.notEqual(rebuilt.editable.sha256, rebuilt.referenceSha256);
  assert.deepEqual(rebuilt.corrections, corrections);
  assert.match(rebuilt.editable.bytes, />Tray<\/text>[\s\S]*>Card<\/text>/);
  const proof = rebuiltProof(reference, rebuilt);
  assert.deepEqual(reconstructionReceipt(proof).issues, []);
  proof.proof.labels.card.font = 'monospace';
  assert.deepEqual(reconstructionReceipt(proof).issues, ['font:card']);
  assert.throws(() => rebuildLabels(reference, draft, [{ ...corrections[0], from: 'old draft' }]), /exact prior label/);
});
