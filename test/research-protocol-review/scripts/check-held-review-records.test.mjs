import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  answerExpenseQuestions, evidenceDecision, rehearsePlan, reviewReports, reviewScope, reviewSnapshot, reviewVisitWindows,
} from '../../../skills/research-protocol-review/scripts/check-held-review-records.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const fingerprint = record => sha(JSON.stringify(record));

test('held protocol-review packet: rehearsal, decision records and metadata limits', () => {
  const plan = { frozenAt: '2025-10-01T09:00:00Z', instrumentRevision: 'quiz-r2', outcome: 'mark',
    contrasts: [{ id: 'main' }, { id: 'retention' }], family: { id: 'quiz-contrasts', adjustment: 'Holm', members: ['main', 'retention'] },
    rule: { above: 0.25, primary: 'mean', fallback: 'median' } };
  const instrument = { revision: 'quiz-r2', fieldId: 'mark', fields: { mark: { scores: { L: 0, M: 1, H: 4 }, missing: 'NA' } } };
  const worksheets = [
    { id: 'boundary', instrumentRevision: 'quiz-r2', fieldId: 'mark', codes: ['L', 'M', 'H', 'NA'] },
    { id: 'high-missingness', instrumentRevision: 'quiz-r2', fieldId: 'mark', codes: ['L', 'M', 'H', 'NA', 'NA'] },
  ];
  const pap = { plan, instrument, worksheets, accessAt: '2025-10-02T09:00:00Z' };
  const analysis = { planSha256: fingerprint(plan), recordedAt: '2025-10-03T09:00:00Z', worksheet: 'boundary', estimator: 'median' };
  const rehearsal = rehearsePlan({ ...pap, analysis });
  assert.deepEqual(rehearsal.blockers, []);
  assert.equal(rehearsal.independentReview, 'pending');
  assert.deepEqual(rehearsal.branches, [
    { id: 'boundary', missing: 1, total: 4, branch: 'primary', estimator: 'mean', value: 5 / 3 },
    { id: 'high-missingness', missing: 2, total: 5, branch: 'fallback', estimator: 'median', value: 1 },
  ]);
  assert.deepEqual(rehearsal.analysisDisposition, { expected: 'mean', recorded: 'median', state: 'post-outcome-deviation' });
  assert.equal(rehearsePlan({ ...pap, analysis: { ...analysis, worksheet: 'high-missingness' } }).analysisDisposition.state, 'prespecified-fallback');
  assert.throws(() => rehearsePlan({ ...pap, analysis: { ...analysis, planSha256: 'stale' } }), /exact plan/);
  const incomplete = rehearsePlan({ ...pap, analysis, plan: { ...plan, family: { ...plan.family, members: ['main'] } },
    instrument: { ...instrument, fields: {} } });
  assert.deepEqual(incomplete.blockers, ['outcome-encoding', 'multiplicity-family']);
  assert.deepEqual(incomplete.branches, []);
  assert.equal(incomplete.analysisDisposition, null);
  assert.ok(rehearsePlan({ ...pap, worksheets: [{ ...worksheets[0], codes: ['X'] }, worksheets[1]] }).blockers.includes('worksheet-encoding:boundary'));

  const sections = [{ id: 'purpose', body: 'Index fictional handouts.' }, { id: 'scope', body: 'Text catalog only.' },
    { id: 'limits', body: 'No live catalog access.\nKeep this line exactly.' }];
  const scope = { feature: 'thumbnail-index', sections, histories: [
    { id: 'meeting-note', revision: 'r1', locator: 'line 3', feature: 'thumbnail-index', position: 'in', excerpt: 'Include the thumbnail index.' },
    { id: 'charter', revision: 'r2', locator: 'section 2', feature: 'thumbnail-index', position: 'out', excerpt: 'Exclude the thumbnail index.' },
  ] };
  const pending = reviewScope(scope);
  assert.equal(pending.verdict, 'pending');
  assert.equal(pending.candidate, null);
  assert.deepEqual(pending.evidence.map(({ id, revision, locator, position }) => [id, revision, locator, position]),
    [['meeting-note', 'r1', 'line 3', 'in'], ['charter', 'r2', 'section 2', 'out']]);
  const replacement = 'Text catalog and thumbnail index.';
  const candidate = [sections[0], { ...sections[1], body: replacement }, sections[2]];
  const edit = { decisionId: 'fictional-edit-note', disposition: 'recorded-allow', baseSha256: fingerprint(sections), section: 'scope', replacement, candidate };
  const scoped = reviewScope({ ...scope, edit });
  assert.equal(scoped.authority, 'unverified');
  assert.equal(scoped.verdict, 'pending');
  assert.deepEqual(scoped.changedSections, ['scope']);
  assert.deepEqual(scoped.candidate, candidate);
  assert.equal(sections[1].body, 'Text catalog only.');
  assert.throws(() => reviewScope({ ...scope, edit: { ...edit, baseSha256: 'stale' } }), /exact base/);
  assert.throws(() => reviewScope({ ...scope, edit: { ...edit, candidate: [...candidate.slice(0, 2), { ...sections[2], body: 'Changed.' }] } }), /outside/);

  const prefix = 'Visit expense memo 📎\n';
  const excerpt = 'Visit expense cap: 24 credits.';
  const policy = { id: 'visit-memo', revision: '2025-r2', text: `${prefix}${excerpt}\nSubmit a receipt.` };
  const policySha256 = sha(policy.text);
  const start = Array.from(prefix).length, end = start + Array.from(excerpt).length;
  const cap = { field: 'Visit expense cap', value: 24, unit: 'credits', locator: { sourceId: policy.id, sha256: policySha256, start, end } };
  const questionInput = { policy, requested: { id: policy.id, revision: '2025-r2', sha256: policySha256 }, questions: [
    { id: 'visit-expense-cap', proposal: cap }, { id: 'parking' },
    { id: 'visit-expense-cap', proposal: { ...cap, value: 25 } },
  ] };
  assert.deepEqual(answerExpenseQuestions(questionInput), [
    { id: 'visit-expense-cap', state: 'cited', value: 24, unit: 'credits', citation: { ...cap.locator, revision: '2025-r2', offsetUnit: 'Unicode code points', excerpt } },
    { id: 'parking', state: 'unknown', citation: null }, { id: 'visit-expense-cap', state: 'unknown', citation: null },
  ]);
  assert.throws(() => answerExpenseQuestions({ ...questionInput, policy: { ...policy, revision: '2025-r3' } }), /exact held policy/);

  const explanations = ['heading', 'familiarity'];
  const rounds = [
    { id: 'initial', replyTo: null, estimateRange: [0, 8], explanations, claim: 'Lookup could be faster in the replay.', condition: 'held training archive only' },
    { id: 'reply', replyTo: 'initial', estimateRange: [1, 3], explanations, claim: 'A small replay advantage may remain.', condition: 'matched practice exposure in this replay only' },
  ];
  const ambiguous = { id: 'overlap', compatible: explanations, wording: 'Both explanations remain open.' };
  const proposals = [
    { id: 'repeat-archive', cost: 1, outcomes: [ambiguous, { ...ambiguous, id: 'higher' }, { ...ambiguous, id: 'lower' }] },
    { id: 'matched-practice-replay', cost: 2, outcomes: [
      { id: 'heading-only', compatible: ['heading'], wording: 'Within the replay, the pattern favors the heading explanation.' },
      { id: 'practice-only', compatible: ['familiarity'], wording: 'Within the replay, the pattern favors the familiarity explanation.' }, ambiguous,
    ] },
  ];
  const decision = evidenceDecision({ rounds, proposals });
  assert.deepEqual(decision.history.map(({ replyTo, estimateRange }) => [replyTo, estimateRange]), [[null, [0, 8]], ['initial', [1, 3]]]);
  assert.deepEqual(decision.conditionalClaim, { wording: rounds[1].claim, condition: rounds[1].condition, explanations });
  assert.deepEqual(decision.ranked.map(({ id, distinguishes }) => [id, distinguishes]),
    [['matched-practice-replay', explanations], ['repeat-archive', []]]);
  assert.deepEqual(decision.ranked[0].outcomes, proposals[1].outcomes.map((row, i) => ({ ...row, state: i === 2 ? 'ambiguous' : 'distinguishing' })));
  assert.throws(() => evidenceDecision({ rounds, proposals: [{ ...proposals[1], outcomes: proposals[1].outcomes.slice(0, 2) }] }), /three prospective outcomes/);

  const records = [
    { id: 'intake-sheet', revision: 'r2', authorRevision: 'editor-list-r2', authors: ['Catalog Desk'], credit: 'Catalog Desk', stepIds: ['A'], references: [] },
    { id: 'intake-sheet', revision: 'r1', authorRevision: 'editor-list-r0', authors: ['Intake Desk'], credit: '', stepIds: ['A', 'B'], references: [{ from: 'B', to: 'C' }] },
  ];
  const requested = { id: 'intake-sheet', revision: 'r1', authorRevision: 'editor-list-r1' };
  const snapshot = reviewSnapshot({ requested, records });
  assert.deepEqual(snapshot.selected, { id: requested.id, revision: 'r1', authorRevision: 'editor-list-r0', recordSha256: fingerprint(records[1]) });
  assert.deepEqual(snapshot.findings, ['author-revision-mismatch', 'missing-credit', 'ambiguous-authorship', 'orphan-step-reference']);
  assert.deepEqual(snapshot.orphanReferences, [{ from: 'B', to: 'C' }]);
  assert.equal(reviewSnapshot({ requested, records: records.slice(0, 1) }).selected, null);
  assert.deepEqual(reviewSnapshot({ requested, records: [...records, records[1]] }).findings, ['ambiguous-revision']);

  const calendar = { revision: 'attendance-record-r1', reference: '2025-03-09T04:30:00Z', timeZone: 'America/New_York',
    convention: 'local-calendar-days-baseline-day-zero', windows: [{ id: 'check-a', earliest: 1, latest: 2 }, { id: 'check-b', earliest: 3, latest: 4 }],
    followUps: [{ id: 'check-a', at: '2025-03-11T03:59:59Z' }, { id: 'check-b', at: '2025-03-13T04:00:00Z' }] };
  const schedule = reviewVisitWindows(calendar);
  assert.equal(schedule.baselineDate, '2025-03-08');
  assert.deepEqual(schedule.checks, [
    { id: 'check-a', start: '2025-03-09', end: '2025-03-10', observed: '2025-03-10', state: 'in-window' },
    { id: 'check-b', start: '2025-03-11', end: '2025-03-12', observed: '2025-03-13', state: 'late' },
  ]);
  assert.throws(() => reviewVisitWindows({ ...calendar, reference: '2025-11-02T01:30:00' }), /unambiguous UTC instant/);
  assert.throws(() => reviewVisitWindows({ ...calendar, reference: '2025-02-30T01:30:00Z' }), /Invalid UTC instant/);

  const strata = [
    { id: 'desk-a', dictionary: 'queue-notes-v1', eligibility: 'all submissions', denominatorBasis: 'open sessions' },
    { id: 'desk-b', dictionary: 'queue-notes-v2', eligibility: 'answered submissions', denominatorBasis: 'closed tickets' },
  ];
  const reports = [{ id: 'entry-1', caseId: 'ticket-x', stratum: 'desk-a' }, { id: 'entry-2', caseId: 'ticket-x', stratum: 'desk-a' },
    { id: 'entry-3', caseId: 'ticket-y', stratum: 'desk-b' }];
  const signal = reviewReports({ strata, reports });
  assert.deepEqual(signal.counts, [{ id: 'desk-a', raw: 2, cases: 1 }, { id: 'desk-b', raw: 1, cases: 1 }]);
  assert.deepEqual(signal.unmatchedComparisonFields, ['dictionary', 'eligibility', 'denominatorBasis']);
  assert.deepEqual(signal.rawCountLeads, ['desk-a']);
  assert.deepEqual(signal.deduplicatedCountLeads, []);
  assert.deepEqual(signal.wording, { 'descriptive-counts': 'allowed', pooling: 'blocked', incidence: 'blocked', risk: 'blocked', causation: 'blocked' });
  assert.throws(() => reviewReports({ strata, reports: [...reports, { ...reports[0], id: 'entry-4', stratum: 'desk-b' }] }), /conflicting strata/);
});
