import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { checkAbstractBrief, checkConventionReuse, compareFigurePlans, planReadingPack, posterExportRechecks, readingPageDigest } from
  '../../../skills/research-figure-planning/scripts/check-figure-planning-records-and-poster-export.mjs';

// All records concern fictional paper folders. Observations are seeded, not render or review receipts.
const relation = { from: 'shelf A', to: 'folder count', kind: 'measured' };
const borrowed = { from: 'shelf B', to: 'folder count', kind: 'causes' };
const ledger = { revision: 'folder-ledger-r2', relationships: [relation] };
const grouped = {
  id: 'grouped', ledgerRevision: ledger.revision, layout: 'grouped', palette: 'blue',
  observation: { locator: 'grouped: category labels', issue: 'Labels crowd at narrow width' }, relationships: [relation],
};
const multiples = {
  ...grouped, id: 'split', layout: 'small-multiple',
  observation: { locator: 'split: panel axes', issue: 'Repeated axes use more space' },
};

test('F-29524: compare same-ledger options, keep each issue and reject a palette clone', () => {
  const comparison = compareFigurePlans(ledger, [grouped, multiples, { ...grouped, id: 'recolor', palette: 'green' },
    { ...multiples, id: 'borrowed', relationships: [borrowed] }]);
  assert.equal(comparison.comparable, true);
  assert.equal(comparison.ledgerRevision, 'folder-ledger-r2');
  assert.deepEqual(comparison.rows.map(row => row.ledgerRevision), Array(4).fill(ledger.revision));
  assert.deepEqual(comparison.rows.slice(0, 2).map(row => row.observation), [grouped.observation, multiples.observation]);
  assert.deepEqual(comparison.rows.map(row => row.findings), [[], [], [{ code: 'duplicate-approach', duplicateOf: 'grouped' }],
    [{ code: 'unsupported-relationship', relation: borrowed }, { code: 'duplicate-approach', duplicateOf: 'split' }]]);
  const wrongLedger = compareFigurePlans(ledger, [grouped, { ...multiples, ledgerRevision: 'folder-ledger-r1' }]);
  assert.equal(wrongLedger.comparable, false);
  assert.deepEqual(wrongLedger.rows[1].findings, [{ code: 'wrong-ledger-revision' }]);
  assert.equal(compareFigurePlans(ledger, [grouped, { ...multiples, relationships: [borrowed] }]).comparable, false);
  assert.throws(() => compareFigurePlans(ledger, [{ ...grouped, observation: { issue: ' ' } }]), /Missing issue or locator/);
});

const abstract = { revision: 'abstract-r3', sentences: [
  { id: 'A1', role: 'method', text: 'We counted folders on two shelves.' },
  { id: 'A2', role: 'outcome', text: 'Shelf A held eight folders.' },
  { id: 'A3', text: 'The count records the number of folders on shelf A.' },
], relationships: [{ from: 'A1', to: 'A2', kind: 'records', evidenceSentenceId: 'A3' }] };
const brief = { abstractRevision: abstract.revision, panels: [
  { id: 'count', role: 'method', sentenceId: 'A1', quote: 'We counted folders on two shelves.' },
  { id: 'result', role: 'outcome', sentenceId: 'A2', quote: 'Shelf A held eight folders.' },
], arrows: [{ from: 'count', to: 'result', kind: 'records', evidenceSentenceId: 'A3' }] };

test('F-29524: bind exact method and outcome sentences and block an unsupported causal arrow', () => {
  const valid = checkAbstractBrief(abstract, brief);
  assert.equal(valid.status, 'record-checks-pass');
  assert.deepEqual(valid.bindings, [
    { panel: 'count', role: 'method', sourceRevision: 'abstract-r3', sentenceId: 'A1', quote: 'We counted folders on two shelves.' },
    { panel: 'result', role: 'outcome', sourceRevision: 'abstract-r3', sentenceId: 'A2', quote: 'Shelf A held eight folders.' },
  ]);
  const arrow = { ...brief.arrows[0], kind: 'causes' };
  const unsupported = checkAbstractBrief(abstract, { ...brief, arrows: [arrow] });
  assert.equal(unsupported.status, 'blocked-before-render');
  assert.deepEqual(unsupported.findings, [{ code: 'unsupported-arrow', arrow }]);
  assert.equal(checkAbstractBrief(abstract, { ...brief, arrows: [{ ...brief.arrows[0], evidenceSentenceId: 'A1' }] }).status, 'blocked-before-render');
  const altered = checkAbstractBrief(abstract, { ...brief, panels: [{ ...brief.panels[0], quote: 'We counted folders.' }, brief.panels[1]] });
  assert.deepEqual(altered.findings.map(row => row.code), ['unbound-panel', 'missing-role', 'unsupported-arrow']);
  assert.throws(() => checkAbstractBrief(abstract, { ...brief, abstractRevision: 'abstract-r2' }), /revision mismatch/);
});

const register = { revision: 'folder-conventions-r4', conventions: [
  { id: 'U1', subject: 'mean folders per shelf', value: '95% confidence interval' },
  { id: 'T1', subject: 'observational count', value: 'observed', rejected: ['proved'] },
  { id: 'L1', subject: 'folder-count axis', value: 'Folders (count)' },
  { id: 'A1', subject: 'storage room', value: 'SR' },
  { id: 'E1', subject: 'cohort A/B series', value: 'A=solid; B=dashed' },
] };
const use = (id, locator, value) => {
  const convention = register.conventions.find(c => c.id === id);
  return { conventionId: id, subject: convention.subject, locator, value: value ?? convention.value };
};
const draft = (revision, uses) => ({ revision, registerRevision: register.revision, uses });
const caption = use('U1', 'slide 4: caption', 'standard deviation');
const reversal = use('E1', 'slide 4: series', 'A=dashed; B=solid');
const rejected = use('T1', 'figure 2: published-intent draft legend', 'proved');
const deck = draft('deck-r7', [caption, reversal, use('T1', 'slide 4: caption')]);
const manuscript = draft('manuscript-r9', [rejected, use('L1', 'figure 2: y axis'), use('A1', 'figure 2: legend')]);
const expectedFinding = (code, revision, usage) => ({ code, registerRevision: 'folder-conventions-r4', draftRevision: revision,
  locator: usage.locator, observed: usage.value, approved: register.conventions.find(c => c.id === usage.conventionId) });
const crossDraftFindings = [expectedFinding('convention-mismatch', 'deck-r7', reversal), expectedFinding('rejected-term', 'manuscript-r9', rejected)];

test('F-29524: shared uncertainty convention exposes changed meaning for the same measure', () => {
  assert.deepEqual(checkConventionReuse(register, [draft('manuscript-r8', [use('U1', 'figure 2: caption')]), deck, manuscript]),
    [expectedFinding('convention-mismatch', 'deck-r7', caption), ...crossDraftFindings]);
  assert.equal(checkConventionReuse(register, [deck])[0].approved.subject, 'mean folders per shelf');
  const stale = { ...deck, registerRevision: 'folder-conventions-r3' };
  assert.deepEqual(checkConventionReuse(register, [stale]).map(row => row.code), Array(3).fill('unbound-convention'));
});

test('F-29524: shared claim strength and chart labels distinguish allowed, rejected and inconsistent reuse', () => {
  const wrongLabel = use('L1', 'slide 4: y axis', 'Folders (%)');
  const clean = draft('manuscript-r8', [use('T1', 'figure 2: legend'), use('L1', 'figure 2: y axis')]);
  assert.deepEqual(checkConventionReuse(register, [clean]), []);
  assert.deepEqual(checkConventionReuse(register, [clean, draft('deck-r7', [wrongLabel, reversal]), manuscript]),
    [expectedFinding('convention-mismatch', 'deck-r7', wrongLabel), ...crossDraftFindings]);
  assert.deepEqual(crossDraftFindings[1].approved, { id: 'T1', subject: 'observational count', value: 'observed', rejected: ['proved'] });
});

test('F-6b94: pin abbreviation, uncertainty and series; flag the chart mapping reversal', () => {
  const approved = [use('A1', 'figure 1: legend'), use('U1', 'figure 1: caption'), use('E1', 'figure 1: series')];
  assert.deepEqual(approved.map(record => record.value), ['SR', '95% confidence interval', 'A=solid; B=dashed']);
  assert.deepEqual(checkConventionReuse(register, [draft('deck-r6', approved)]), []);
  const swapped = draft('deck-r7', [approved[0], approved[1], reversal]);
  assert.deepEqual(checkConventionReuse(register, [swapped, manuscript]), crossDraftFindings);
  const wrongSubject = { ...approved[0], subject: 'different abbreviation' };
  assert.equal(checkConventionReuse(register, [draft('deck-r8', [wrongSubject])])[0].code, 'unbound-convention');
});

test('F-6b94: locate rejected legend text at both draft revisions of the exact shared brief', () => {
  const deckLegend = use('T1', 'slide 4: published-intent draft legend', 'proved');
  const findings = checkConventionReuse(register, [draft('deck-r7', [reversal, deckLegend]), manuscript]);
  assert.deepEqual(findings, [crossDraftFindings[0], expectedFinding('rejected-term', 'deck-r7', deckLegend), crossDraftFindings[1]]);
  assert.deepEqual(findings.filter(row => row.code === 'rejected-term').map(row => [row.draftRevision, row.registerRevision]),
    [['deck-r7', 'folder-conventions-r4'], ['manuscript-r9', 'folder-conventions-r4']]);
});

const pageRows = [
  ['intro', 1, 'overview', '§1 ¶1', 'The catalog covers two shelves.', 'Two shelves in the catalog'],
  ['count', 2, 'mechanism', '§2 ¶1', 'Folders were tallied shelf by shelf.', 'How the tally was made'],
  ['detail', 3, 'detail', '§2 ¶2', 'Blank dividers were excluded.', 'How blank dividers were handled'],
  ['result', 4, 'result', '§3 ¶1', 'Shelf A held eight folders.', 'Tally for shelf A'],
];
const paper = { revision: 'fictional-paper-r5', excerpts: pageRows.map(([, , , locator, text]) => ({ locator, text })) };
const review = { revision: 'fictional-review-record-r2', paperRevision: paper.revision, state: 'reviewed' };
const pages = pageRows.map(([id, number, role, locator, quote, caption]) => ({
  id, revision: `${id}-r1`, number, role, paperRevision: paper.revision, cue: { locator, quote }, caption,
}));
const decisions = pages.filter(page => page.role !== 'detail').map(page => ({
  pageId: page.id, state: 'approved', pageSha256: readingPageDigest(page),
}));

test('F-6b94: plan four pages against one recorded paper revision; omit the open page from the sequence', () => {
  const result = planReadingPack(paper, review, [...pages].reverse(), decisions);
  assert.equal(result.paperRevision, 'fictional-paper-r5');
  assert.equal(result.reviewRevision, 'fictional-review-record-r2');
  assert.deepEqual(result.sequence, [pages[0], pages[1], pages[3]].map(page => ({ ...page, state: 'approved-in-record' })));
  assert.deepEqual(result.open, [{ ...pages[2], state: 'open' }]);
  assert.deepEqual(result.sequence.map(page => [page.number, page.role]), [[1, 'overview'], [2, 'mechanism'], [4, 'result']]);
  assert.throws(() => planReadingPack(paper, { ...review, paperRevision: 'fictional-paper-r4' }, pages, decisions), /No review record/);
  const wrongCue = { ...pages[0], cue: { ...pages[0].cue, locator: pages[1].cue.locator } };
  assert.throws(() => planReadingPack(paper, review, [wrongCue, ...pages.slice(1)], decisions), /Unbound page: intro/);
  const recaptioned = [{ ...pages[0], caption: 'Different caption' }, ...pages.slice(1)];
  assert.deepEqual(planReadingPack(paper, review, recaptioned, decisions).open.map(page => page.id), ['intro', 'detail']);
});

test('F-6b94: byte changes require a new poster export or fresh overlap and size checks', () => {
  // Byte stand-ins exercise only digest and invalidation behavior, never editability or PDF QA.
  const old = { master: Buffer.from('Panel X at (10, 20)'), pdf: Buffer.from('Old export bytes') };
  const moved = { master: Buffer.from('Panel X at (10, 30)'), pdf: Buffer.from('New export bytes') };
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  const pending = ['panel-overlap', 'physical-size'];
  assert.deepEqual(posterExportRechecks(old, moved), {
    baseline: { sourceSha256: sha(old.master), exportSha256: sha(old.pdf) },
    current: { sourceSha256: sha(moved.master), exportSha256: sha(moved.pdf) }, status: 'rechecks-required', pending,
  });
  assert.equal(posterExportRechecks(old, { ...moved, pdf: old.pdf }).status, 'new-export-required');
  assert.deepEqual(posterExportRechecks(old, { ...old, pdf: moved.pdf }).pending, pending);
  assert.deepEqual(posterExportRechecks(old, old).pending, []);
});
