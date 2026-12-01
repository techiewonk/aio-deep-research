import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  trialReportingPreview, proseNormalizationPreview, surveyDraftGate, handoffReview, auditGapMove, audienceFidelity,
} from '../../skills/research-manuscript-drafting/scripts/check-manuscript-revision-handoffs.mjs';
import { sha256, strengthenedPageReview } from '../../skills/research-manuscript-drafting/scripts/check-offline-manuscript-text-and-page-checks.mjs';
import { digest, templatePreflight } from '../../skills/research-manuscript-drafting/scripts/check-revision-bound-manuscript-preflight.mjs';
import { syntheticCase } from '../../skills/research-manuscript-drafting/scripts/check-editorial-profile-uncertainty-gate.mjs';

test('trial report separates missing, unverified, and inapplicable', () => {
  const input = { family: 'trial', assignmentUnit: 'individual', analysisPopulation: 'toy exercise records',
    analysisDenominator: 8, flow: { randomized: 10 }, approval: { reference: 'toy-template-01', status: 'approved' } };
  const review = trialReportingPreview(input);
  assert.deepEqual(review.rows.map(row => [row.item, row.status]), [
    ['flow.randomized', 'observed'], ['flow.analyzed', 'missing'], ['approval', 'unverified'],
    ['cluster-count', 'not-applicable'],
  ]);
  assert.match(review.rows[3].reason, /individual/);
  assert.equal(review.rows[2].reference, 'toy-template-01');
  assert.deepEqual(review.blockers, ['flow-counts-missing-or-invalid', 'approval-unverified']);
  assert.equal(review.complianceVerdict, null);
  assert.deepEqual(trialReportingPreview({ ...input, assignmentUnit: 'cluster', flow: { randomized: 10, analyzed: 8 },
    clusterCount: 2 }).blockers, ['approval-unverified']);
});

test('mixed-language preview unwraps prose without changing protected bytes and is idempotent', () => {
  const front = '\uFEFF---\r\ntitle: "队列"\r\n---\r\n\r\n';
  const tail = '\r\n\r\n> "保留"\r\n> continued\r\n\r\n~~~md\n"保留" [@fenced]\n~~~\n\n$$\r\nx-1\r\n$$\r\n\r\n- item\r\n  detail\r\n\r\n[@key]: fictional reference\r\n';
  const original = Buffer.from(front + 'The note doesn\'t change the term "队列".\r\nIt keeps `"样例"` and $x-1$ [@key].' + tail);
  const copy = Buffer.from(original);
  const expected = Buffer.from(front + 'The note doesn\'t change the term “队列”. It keeps `"样例"` and $x-1$ [@key].' + tail);
  const first = proseNormalizationPreview(original);
  assert.equal(first.changed, true);
  assert.deepEqual(first.preview, expected);
  assert.deepEqual(original, copy);
  const second = proseNormalizationPreview(first.preview);
  assert.equal(second.changed, false);
  assert.deepEqual(second.preview, expected);
  const nested = Buffer.from('> "队列"\n> second line\n');
  assert.deepEqual(proseNormalizationPreview(nested).preview, nested);
  assert.equal(proseNormalizationPreview(Buffer.from('First line  \nHard break.')).status, 'out-of-scope');
});

test('misplacement does not supply evidence and dissent does not vanish', () => {
  const taxonomy = { sections: [{ id: 'floor', category: 'surface' }, { id: 'shelf', category: 'storage' }], assignments: [
    { paper: 'toy-a', category: 'surface' }, { paper: 'toy-b', category: 'surface' }, { paper: 'toy-c', category: 'surface' },
  ] };
  const evidence = [{ section: 'floor', paper: 'toy-a', stance: 'support', locator: 'p1' },
    { section: 'floor', paper: 'toy-b', stance: 'contradicts', locator: 'p3' },
    { section: 'shelf', paper: 'toy-c', stance: 'support', locator: 'p2' }];
  const review = surveyDraftGate({ taxonomy, evidence });
  assert.deepEqual(review.findings, [{ code: 'misplaced-paper', section: 'shelf', paper: 'toy-c', locator: 'p2', expected: 'surface' }]);
  assert.deepEqual(review.sections, [
    { id: 'floor', status: 'support-recorded', support: [{ paper: 'toy-a', locator: 'p1' }], dissent: [{ paper: 'toy-b', locator: 'p3' }] },
    { id: 'shelf', status: 'blocked-no-support', support: [], dissent: [] },
  ]);
});

test('pinned text excerpts locate the changed passage, not a PDF verification', () => {
  const source = 'Cover\f{#rack}\nThe toy reading may vary.\n$x-1$ [@rack]\n';
  const target = 'Couverture\fSommaire\f{#rack}\nLa mesure fictive varie nécessairement.\n$x+1$ [@rack-other]\n';
  const pins = { source: sha256(source), target: sha256(target) };
  const review = strengthenedPageReview(source, target, pins, 'rack');
  assert.deepEqual(review.location, { anchor: 'rack', originalPage: 2, derivativePage: 3 });
  assert.deepEqual(review.findings.map(f => f.kind), ['equation', 'citation', 'qualifier']);
  assert.equal(review.authority, 'original');
  assert.equal(review.layout, 'unverified');
  assert.throws(() => strengthenedPageReview(source, target + ' ', pins, 'rack'), /target digest mismatch/);
});

test('template migration static preflight stays distinct from an authorized build', () => {
  const candidate = '\\documentclass{toy-old}\n\\includegraphics{old.png}\n';
  const profile = { className: 'toy-target', figurePaths: ['ready.png'] };
  const first = templatePreflight(candidate, profile);
  assert.deepEqual(first.findings, [{ code: 'missing-figure', path: 'old.png', line: 2 },
    { code: 'stale-class', path: 'toy-old', line: 1 }]);
  const corrected = '\\documentclass{toy-target}\n\\includegraphics{ready.png}\n';
  const second = templatePreflight(corrected, { ...profile, priorPdfSha256: digest('old artifact') });
  assert.equal(second.sourceSha256, digest(corrected));
  assert.notEqual(first.sourceSha256, second.sourceSha256);
  assert.deepEqual(second.findings, []);
  assert.equal(second.check, 'static-only');
  assert.equal(second.build, 'not-observed');
  assert.equal(Object.hasOwn(second, 'pdfSha256'), false);
});

test('handoff reconciles edit claims, coverage and only affected checks', () => {
  const plan = [{ chapter: 'one', figures: ['agreed-missing'], sourceIds: ['toy-source'] },
    { chapter: 'two', figures: ['kept'], sourceIds: [] },
    { chapter: 'three', figures: [], sourceIds: ['toy-source'] }];
  const prior = { chapters: { one: 'first text', two: 'second text', three: 'third text' }, figures: {
    'agreed-missing': { access: 'permitted', artifact: 'planned bar' }, kept: { access: 'permitted', artifact: 'retained mark' },
  }, sources: { 'toy-source': { access: 'permitted', revision: 'r1' } } };
  const current = { chapters: { ...prior.chapters, one: 'revised first text' }, figures: { kept: prior.figures.kept },
    sources: { 'toy-source': { access: 'restricted', revision: 'r1' } } };
  const editClaims = [{ chapter: 'one', editor: 'editor-a' }, { chapter: 'one', editor: 'editor-b' },
    { chapter: 'two', editor: 'editor-c' }, { chapter: 'three', editor: 'editor-c' }];
  const review = handoffReview({ prior, current, plan, editClaims });
  assert.deepEqual(review.issues.map(x => [x.chapter, x.code]), [
    ['one', 'duplicate-edit-claim'], ['one', 'agreed-figure-missing'], ['one', 'source-unavailable'], ['three', 'source-unavailable'],
  ]);
  assert.deepEqual(review.permittedFigures, ['kept']);
  assert.deepEqual(review.checks.map(x => [x.composition, x.evidence, x.figures, x.coverage.permitted, x.coverage.agreed]), [
    ['stale', 'stale', 'stale', 0, 1], ['unchanged', 'unchanged', 'unchanged', 1, 1], ['unchanged', 'stale', 'unchanged', 0, 0],
  ]);
  assert.equal(review.checks[0].editableSha256, sha256(current.chapters.one));
  assert.deepEqual(review.next, { chapter: 'one', action: 'duplicate-edit-claim' });
  assert.deepEqual(handoffReview({ prior, current, plan, editClaims: editClaims.slice(1) }).next,
    { chapter: 'one', action: 'source-unavailable' });
});

test('a located gap move transfers structure only; an unlabeled excerpt is rejected', () => {
  const { original, revision } = syntheticCase();
  const exemplar = { id: 'toy-intro', text: 'The rack workbook lists the colors.\nYet no comparison records both rack colors.\n' };
  const permit = { id: exemplar.id, sha256: sha256(exemplar.text), scope: 'structure-only' };
  const proposal = { kind: 'abstract-move', description: 'Narrow the established topic to an unanswered comparison before stating the question.' };
  const input = { exemplar, permit, proposal, line: 2, editorialBriefs: { original, revision } };
  const review = auditGapMove(input);
  assert.deepEqual(review.card?.source, { id: exemplar.id, sha256: permit.sha256, line: 2 });
  assert.equal(review.card.move, proposal.description);
  assert.match(review.card.note, /Do not copy/);
  const pasted = auditGapMove({ ...input, proposal: { description: exemplar.text.split('\n')[1] } });
  assert.deepEqual(pasted, { finding: 'unlabeled-or-nonabstract-transfer', card: null });
  assert.equal(auditGapMove({ ...input, exemplar: { ...exemplar, text: exemplar.text + '\n' } }).card, null);
});

test('lay and specialist drafts remain held, with located drift and stale review bindings', () => {
  const facts = { population: 'one toy room', effect: -2, lower: -5, upper: 1, comparator: 'gray rack',
    limitation: 'Only one room was observed.' };
  const source = { ...facts, revision: 'r1', claim: 'The blue rack was associated with a 2-second shorter wait than the gray rack.',
    claimLocator: 'Toy brief §1 line 1', limitationLocator: 'Toy brief §1 line 2' };
  const drafts = [
    { id: 'lay', locale: 'en', prose: 'The blue rack caused a 2-second shorter wait than the gray rack.', facts: { ...facts, limitation: null } },
    { id: 'specialist', locale: 'en', prose: 'Compared with the amber rack: −2 s (−5 to 1). Only one room was observed.',
      facts: { ...facts, comparator: 'amber rack' } },
  ];
  const first = audienceFidelity({ source, drafts });
  assert.deepEqual(first.derivatives.map(row => row.findings.map(f => [f.code, f.sourceLocator])), [
    [['omitted-field', source.limitationLocator], ['association-to-cause', source.claimLocator]],
    [['changed-field', source.claimLocator]],
  ]);
  const recorded = drafts.map((d, i) => ({ ...d, review: { sourceSha256: first.sourceSha256, draftSha256: first.derivatives[i].draftSha256 } }));
  assert.deepEqual(audienceFidelity({ source, drafts: recorded }).derivatives.map(d => d.review), ['current-record-only', 'current-record-only']);
  const revised = audienceFidelity({ source: { ...source, revision: 'r2' }, drafts: recorded });
  assert.deepEqual(revised.derivatives.map(d => [d.review, d.disposition]), [['stale', 'held'], ['stale', 'held']]);
  const corrected = audienceFidelity({ source, drafts: recorded.map(d => ({ ...d, facts, prose: `${source.claim} ${source.limitation}` })) });
  assert.deepEqual(corrected.derivatives.map(d => d.findings), [[], []]);
  assert.equal(corrected.export, null);
  assert.equal(corrected.release, 'held-for-exact-authorization');
});
