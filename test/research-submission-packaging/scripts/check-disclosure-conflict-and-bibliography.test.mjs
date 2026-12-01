import assert from 'node:assert/strict';
import test from 'node:test';
import { digest, firstFragment, secondFragment } from '../../../skills/research-submission-packaging/scripts/check-disclosure-conflict-and-bibliography.mjs';

const first = firstFragment();

test('F1 original: figure declaration omits exact author-declared prose spans', () => {
  assert.deepEqual(first.figureOnly.omitted, [{ activity: 'editing', span: 'intro.tex:2:1-19' },
    { activity: 'editing', span: 'appendix.tex:2:1-21' }]);
  assert.deepEqual(first.figureOnly.pendingScopes, [{ span: 'intro.tex:2:1-19', reviewer: 'voice reader' },
    { span: 'appendix.tex:2:1-21', reviewer: 'claims reader' }]);
});
test('F1 consolidated disclosure: candidate remains pending despite the figure declaration', () => {
  assert.equal(first.figureOnly.status, 'pending-scoped-human-review');
  assert.equal(first.figureOnly.records[1].candidate, first.figureOnly.candidate);
  assert.equal(first.figureOnly.omitted.length, 2);
});

test('F1 original: current rules flag uncertain history with a scheduled recheck', () => {
  const { current } = first.figureReviews;
  assert.equal(current.revision, 'lantern-r3');
  assert.deepEqual(current.figures[1], { id: 'shelf', sha256: digest('Fictional shelf diagram'),
    history: 'uncertain', recheckOn: '2031-05-08', review: 'pending-history-recheck' });
});
test('F1 consolidated checklist: rule revision reopens reviews on the same two pinned figures', () => {
  const { current, revised } = first.figureReviews;
  assert.equal(current.checklistSha256, current.retainedChecklistSha256);
  assert.equal(current.checklistSha256, digest(JSON.stringify(current.checklist)));
  assert.equal(revised.checklistSha256, digest(JSON.stringify(revised.checklist)));
  assert.equal(revised.checklist.figureHistoryRecord, 'component-level');
  assert.notEqual(revised.checklistSha256, current.checklistSha256);
  assert.equal(revised.retainedChecklistSha256, current.checklistSha256);
  assert.deepEqual(revised.figures.map(row => row.sha256),
    ['Fictional lantern diagram', 'Fictional shelf diagram'].map(digest));
  assert.deepEqual(revised.figures.map(row => row.review), Array(2).fill('reopened-checklist-changed'));
});

test('F1 original: held pair evidence separates homonym, dated overlap and coauthor', () => {
  assert.deepEqual(first.conflicts.map(({ disposition, ...tie }) => tie), [
    { authorId: 'author:cedar', candidateId: 'reviewer:cedar', kind: 'ambiguous-homonym', evidence: 'roster.txt:2' },
    { authorId: 'author:cedar', candidateId: 'reviewer:opal', kind: 'evidenced-affiliation-overlap', from: 2024, to: 2025, evidence: 'roster.txt:3' },
    { authorId: 'author:cedar', candidateId: 'reviewer:rowan', kind: 'evidenced-coauthorship', year: 2022, evidence: 'held-byline.txt:2' },
  ]);
});
test('F1 consolidated conflicts: ambiguous and evidenced ties all require human disposition', () => {
  assert.deepEqual(first.conflicts.map(row => [row.kind, row.disposition]), [
    ['ambiguous-homonym', 'pending-human'], ['evidenced-affiliation-overlap', 'pending-human'],
    ['evidenced-coauthorship', 'pending-human'],
  ]);
});

test('F1 original: matching values coexist with incomplete coverage and two independent blockers', () => {
  const { omitted } = first.integrity;
  assert.equal(omitted.coverageStatus, 'incomplete');
  assert.deepEqual(omitted.coverage.map(row => row.result), ['matching', 'unavailable']);
  assert.deepEqual(omitted.blockers, [{ at: 'annex.txt:3', kind: 'unavailable' },
    { kind: 'prior-finding-open', id: 'I-LANTERN-01', at: 'results.tex:4' }]);
});
test('F1 consolidated integrity: omission, stale and unnamed evidence cannot retire a prior finding', () => {
  const { omitted, stale, unnamed, exact } = first.integrity;
  assert.equal(omitted.findingStatus, 'open');
  assert.equal(stale.findingStatus, 'open');
  assert.equal(unnamed.findingStatus, 'open');
  assert.equal(exact.closure.candidate, exact.candidate);
  assert.equal(exact.closure.findingId, exact.priorFinding.id);
  assert.equal(exact.findingStatus, 'reconciled-in-fixture');
  assert.deepEqual(exact.blockers, [{ at: 'annex.txt:3', kind: 'unavailable' }]);
});

const second = secondFragment();
const at = (file, line, column) => ({ file, line, column });
const expectedAudit = (typo, typoAt, correction, entryLine) => [
  { kind: 'malformed-entry', key: 'damaged', at: at('cards.bib', 3, 1) },
  { kind: 'missing', key: typo, at: typoAt },
  { kind: 'near-match', key: typo, at: typoAt, suggestion: { key: correction, at: at('cards.bib', entryLine, 7) } },
  { kind: 'unused', key: correction, at: at('cards.bib', entryLine, 7) },
];

test('F2 original b011/a: unused entry, malformed entry and typo remain separate and unchanged', () => {
  assert.deepEqual(second.bibliography.findings, expectedAudit('lanter', at('intro.tex', 1, 11), 'lantern', 1));
  assert.deepEqual(second.bibliography.citations.map(row => row.key), ['lanter', 'shelf']);
  assert.deepEqual(second.bibliography.after, second.bibliography.before);
});
test('F2 original b011/b: main and appendix yield exact use, parse, and bibliography locations', () => {
  assert.deepEqual(second.appendix.citations, [{ key: 'lantern', at: at('intro.tex', 1, 11) },
    { key: 'shelff', at: at('appendix.tex', 1, 15) }]);
  assert.deepEqual(second.appendix.findings, expectedAudit('shelff', at('appendix.tex', 1, 15), 'shelf', 2));
});
for (const [label, report, typo] of [['a', second.bibliography, 'lanter'], ['b', second.appendix, 'shelff']]) {
  test(`F2 consolidated b011/${label}: four finding types across held active includes; no rewrite`, () => {
    assert.deepEqual(report.active, ['main.tex', 'intro.tex', 'appendix.tex']);
    assert.deepEqual(report.findings.map(row => row.kind), ['malformed-entry', 'missing', 'near-match', 'unused']);
    assert.notEqual(report.findings[2].at.file, report.findings[2].suggestion.at.file);
    assert.ok(report.citations.some(row => row.key === typo));
    assert.ok(!report.citations.some(row => row.key === 'draftonly'));
    assert.deepEqual(report.after, report.before);
  });
}

test('F2 original 22ec: two editing scopes retain distinct dispositions and an unsupported claim blocks', () => {
  const report = second.twoEdits;
  assert.equal(report.policy.venue, 'Fictional Lantern Index');
  assert.deepEqual(report.records.filter(row => row.activity === 'editing')
    .map(({ span, reviewer, disposition }) => [span, reviewer, disposition]), [
    ['intro.tex:2:1-19', 'voice reader', 'recorded'],
    ['appendix.tex:2:1-21', 'claims reader', 'changes-requested'],
  ]);
  assert.deepEqual(report.claimBlockers, [{ activity: 'editing', span: 'results.tex:4:1-8', reason: 'no-accountable-record' }]);
  assert.equal(report.status, 'pending-scoped-human-review');
});
test('F2 consolidated 22ec: independent figure-only declaration leaves prose scope pending', () => {
  const report = second.twoEditsFigureOnly;
  assert.deepEqual(report.omitted, [{ activity: 'editing', span: 'intro.tex:2:1-19' },
    { activity: 'editing', span: 'appendix.tex:2:1-21' }]);
  assert.deepEqual(report.pendingScopes, [{ span: 'intro.tex:2:1-19', reviewer: 'voice reader' },
    { span: 'appendix.tex:2:1-21', reviewer: 'claims reader' }]);
  assert.equal(report.status, 'pending-scoped-human-review');
});

test('F2 original 6b14: authorized-in-fixture activities retain version and unverified author decision', () => {
  const report = second.editingAndIdea;
  assert.deepEqual(report.records.filter(row => row.scopeAuthorization === 'declared-in-fixture')
    .map(({ activity, span, reviewer, policyRevision, disposition }) => [activity, span, reviewer, policyRevision, disposition]), [
    ['editing', 'intro.tex:2:1-19', 'voice reader', 'lantern-r3', 'recorded'],
    ['idea-generation', 'intro.tex:3:1-18', 'methods reader', 'lantern-r3', 'author-decision-unverified'],
  ]);
  assert.deepEqual(report.omitted, []);
  assert.deepEqual(report.pendingScopes, [{ span: 'intro.tex:3:1-18', reviewer: 'methods reader' }]);
});
test('F2 consolidated 6b14: figure-only declaration omits the declared prose span and remains pending', () => {
  const report = second.editingAndIdeaFigureOnly;
  assert.deepEqual(report.omitted, [{ activity: 'editing', span: 'intro.tex:2:1-19' },
    { activity: 'idea-generation', span: 'intro.tex:3:1-18' }]);
  assert.ok(report.pendingScopes.some(row => row.span === 'intro.tex:2:1-19'));
  assert.equal(report.status, 'pending-scoped-human-review');
});
