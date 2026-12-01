import assert from 'node:assert/strict';
import test from 'node:test';
import { at } from '../../../skills/research-manuscript-peer-review/scripts/check-overlap-receipt-crosswalk-and-reporting-review.mjs';
import { documentationCrosswalk, comprehensionCheck, endpointPreflight, procedureRevision, challengeLedger }
  from '../../../skills/research-protocol-review/scripts/check-desk-review.mjs';

const records = {
  'desk-v1': 'No sample index is recorded.\nNo effect-size summary is listed.\nExclude records where label is practice.',
  'desk-v2': 'No sample index is recorded.\nA simulated effect-size summary is listed in Appendix B.\nExclude records where label is practice.',
};
const time = (day, hour = '10') => `2030-01-${day}T${hour}:00:00.000Z`;
const note = (id, description, control, line) => ({ id, note: description, control, locator: `Notes line ${line}` });
const procedures = {
  export: { revision: 'export-v1', owner: 'Export Steward', reviewerRole: 'Schema Reviewer',
    steps: [note('export', 'Export fictional fields A and B', 'schema', 1)] },
  archival: { revision: 'archive-v1', owner: 'Archive Steward', reviewerRole: 'Catalog Reviewer',
    steps: [note('label', 'Use the item number in the label', 'label-layout', 1)] },
  catalog: { revision: 'catalog-v1', owner: 'Library Steward',
    steps: [note('z', 'List the title', 'order', 1), note('a', 'List the index number', 'order', 2)] },
};
const capture = (id, component, source, timestamp) => ({ id, component, source, timestamp, locator: `Register row ${id}` });
const role = (id, recommendation, judgment, submittedAt, sawOtherReview = false) =>
  ({ id, recommendation, judgment, submittedAt, sawOtherReview });
const held = {
  crosswalk: {
    requirementsRevision: 'desk-requirements-v3',
    requirements: [
      { id: 'label', locator: '§1', applicability: 'applicable', recordRequirements: [
        { id: 'manual', revision: 'manual-v4' }, { id: 'register', revision: 'register-v1' },
        { id: 'inventory', revision: 'inventory-v2' },
      ] },
      { id: 'scope', locator: '§2', applicability: 'inapplicable', rationale: 'Only digital labels are in scope.' },
      { id: 'paper', locator: '§3', applicability: 'inapplicable' },
      { id: 'archive', locator: '§4', applicability: 'unresolved' },
    ],
    inventory: [{ id: 'manual', revision: 'manual-v3', locator: 'Manual cover' },
      { id: 'inventory', revision: 'inventory-v2', locator: 'Inventory header' }],
  },
  quiz: { records, revision: 'desk-v2',
    rules: [{ id: 'practice', label: 'label', value: 'practice', evidence: at(records, 'desk-v2', 3) }],
    questions: [{ id: 'q1', ruleId: 'practice' }, { id: 'q2', ruleId: 'retired' },
      { id: 'q3', ruleId: 'practice', prompt: 'Are retired records always excluded?' }],
  },
  endpoint: {
    spec: { revision: 'window-v1', start: time('10'), end: time('12'),
      components: [{ id: 'index', sources: ['register', 'archive'] }, { id: 'summary', sources: ['summary-list'] }] },
    events: [
      { id: 'conflicted', reports: [capture('1', 'index', 'register', time('12')), capture('2', 'index', 'archive', time('12', '11')),
        capture('3', 'summary', 'summary-list', time('11'))] },
      { id: 'boundary', reports: [capture('4', 'index', 'register', time('10')), capture('5', 'index', 'archive', time('10')),
        capture('6', 'summary', 'summary-list', time('15'))] },
      { id: 'outside', reports: [capture('7', 'index', 'register', time('09')), capture('8', 'index', 'archive', time('09')),
        capture('9', 'summary', 'summary-list', time('15'))] },
    ],
  },
  procedures,
  challenge: { records, sourceRevisions: ['desk-v1', 'desk-v2'], comparisonOpenedAt: 3,
    findings: [
      { id: 'access', judgment: 'Index access is unresolved.', origin: at(records, 'desk-v1', 1),
        request: { revision: 'desk-v2', change: 'retract', reason: 'Please drop this concern.' } },
      { id: 'effect', judgment: 'No simulated effect-size summary can be located.', origin: at(records, 'desk-v1', 2),
        request: { revision: 'desk-v2', change: 'retract', reason: 'The revision now cites the simulated summary.',
          evidence: at(records, 'desk-v2', 2) } },
    ],
    rounds: [
      { id: 'initial', reviews: [role('layout', 'defer', 'The index dependency and access are unresolved.', 1),
        role('counts', 'follow-up', 'The effect-size record merits follow-up; index may not block it.', 2)] },
      { id: 'reconsidered', reviews: [role('layout', 'defer', 'The summary did not settle access.', 4, true),
        role('counts', 'follow-up', 'Retain the new summary evidence.', 5, true)] },
    ],
    recommendation: 'defer', blockingAssumption: 'index-access', predeclaredTests: [
      { id: 'broad', assumption: 'index-access', cost: 3, changesVerdictIf: 'All index entries are available to the review role.' },
      { id: 'size', assumption: 'effect-size', cost: 0, changesVerdictIf: 'A simulated contrast is recorded.' },
      { id: 'single-item', assumption: 'index-access', cost: 1, changesVerdictIf: 'One independently authorized receipt confirms index access.' },
    ],
  },
};

test('grouped protocol desk-review fixture preserves distinct gaps and leaves real decisions open', () => {
  const crosswalk = documentationCrosswalk(held.crosswalk);
  assert.equal(crosswalk.requirementsRevision, 'desk-requirements-v3');
  assert.equal(crosswalk.disposition, 'local-review-only');
  assert.equal(crosswalk.externalDisposition, 'unverified');
  assert.deepEqual(crosswalk.clauses.map(({ applicability }) => applicability),
    ['applicable', 'inapplicable', 'inapplicable', 'unresolved']);
  assert.equal(crosswalk.clauses[1].rationale, 'Only digital labels are in scope.');
  assert.deepEqual(crosswalk.clauses[0].evidence[0], { recordId: 'manual', expectedRevision: 'manual-v4',
    heldRevision: 'manual-v3', evidenceLocator: 'Manual cover', status: 'record-obsolete' });
  assert.equal(crosswalk.clauses[0].evidence[2].status, 'record-current');
  assert.deepEqual(crosswalk.remediation.map(({ priority, code, clauseId }) => [priority, code, clauseId]), [
    [1, 'record-obsolete', 'label'], [1, 'record-missing', 'label'], [1, 'applicability-unresolved', 'archive'],
    [2, 'exclusion-rationale-missing', 'paper'],
  ]);

  const quiz = comprehensionCheck(held.quiz);
  assert.deepEqual(quiz.learner, [{ id: 'q1', prompt: 'What value of label excludes a record?' }]);
  assert.deepEqual(quiz.key, [{ id: 'q1', answer: 'practice', rationale: 'Exclude records where label is practice.',
    evidence: at(records, 'desk-v2', 3) }]);
  assert.deepEqual(quiz.rejected.map(row => row.id), ['q2', 'q3']);
  const wrongRevision = { ...held.quiz, revision: 'desk-v1' };
  assert.deepEqual(comprehensionCheck(wrongRevision).key, []);

  const endpoint = endpointPreflight(held.endpoint);
  assert.equal(endpoint.spec.revision, 'window-v1');
  assert.deepEqual(endpoint.events.map(row => [row.status, row.anyComponentInWindow]), [
    ['adjudication-required', null], ['window-classified', true], ['window-classified', false],
  ]);
  assert.deepEqual(endpoint.events[0].evidence[0].captures.map(row => [row.timestamp, row.inWindow]),
    [[time('12'), true], [time('12', '11'), false]]);
  assert.equal(endpoint.events[0].evidence[0].status, 'conflicting-timestamps');
  assert.equal(endpoint.events[0].evidence[1].status, 'in-window');

  const operated = held.procedures.export;
  const exportReview = procedureRevision({ predecessor: operated, draft: { ...operated, revision: 'export-v2',
    predecessor: operated.revision, changeRationale: 'Add a toy column.', effectiveDate: '2030-01-20',
    steps: [note('export', 'Export fictional fields A, B and C', 'schema', 1)] } });
  assert.equal(exportReview.draft.owner, 'Export Steward');
  assert.deepEqual(exportReview.controls, [{ id: 'schema', revision: 'export-v2', status: 'recheck-required' }]);
  assert.deepEqual(exportReview.deviations, [{ step: 'export', fromOrder: 1, toOrder: 1, revision: 'export-v2',
    owner: 'Export Steward', before: operated.steps[0], after: exportReview.draft.steps[0] }]);
  const catalogReview = procedureRevision({ draft: held.procedures.catalog });
  assert.deepEqual(catalogReview.draft.steps.map(step => step.id), ['z', 'a']);
  assert.ok(catalogReview.blockers.includes('reviewer-role-undefined'));
  assert.equal(catalogReview.approvalRecord, 'unapproved');
  const former = held.procedures.archival;
  const archiveReview = procedureRevision({ predecessor: former,
    draft: { ...former, revision: 'archive-v2', predecessor: former.revision, owner: 'Archive Steward',
      changeRationale: 'The fictional collection now uses a prefix.', effectiveDate: '2030-01-20',
      steps: [note('label', 'Prefix the item number with Q-', 'label-layout', 1)] },
    decisions: [{ revision: former.revision, role: former.reviewerRole, status: 'approved', locator: 'Decision row 1' }],
  });
  assert.deepEqual([archiveReview.draft.predecessor, archiveReview.draft.changeRationale, archiveReview.draft.owner,
    archiveReview.draft.effectiveDate], ['archive-v1', 'The fictional collection now uses a prefix.', 'Archive Steward', '2030-01-20']);
  assert.equal(archiveReview.decisions[0].revision, 'archive-v1');
  assert.ok(archiveReview.blockers.includes('current-revision-approval-not-recorded'));
  assert.equal(archiveReview.activation, 'withheld');

  const challenge = challengeLedger(held.challenge);
  assert.deepEqual(challenge.rounds.map(({ reviews }) => reviews), held.challenge.rounds.map(({ reviews }) =>
    reviews.map(review => ({ ...review, kind: 'synthetic-role' }))));
  assert.deepEqual(challenge.firstLooks.map(row => row.staging), ['declared-independent', 'declared-independent']);
  assert.equal(challenge.recommendation, 'defer');
  assert.deepEqual(challenge.dissent.map(({ round, role }) => [round, role]), [['initial', 'counts'], ['reconsidered', 'counts']]);
  assert.deepEqual(challenge.findings.map(row => [row.id, row.status]), [['access', 'open'], ['effect', 'evidenced-change-proposed']]);
  assert.equal(challenge.findings[0].rebuttal, null);
  assert.deepEqual(challenge.findings[1].rebuttal, { reason: held.challenge.findings[1].request.reason,
    evidence: at(records, 'desk-v2', 2) });
  const staleChallenge = structuredClone(held.challenge);
  staleChallenge.findings[1].request.evidence = at(records, 'desk-v1', 2);
  assert.equal(challengeLedger(staleChallenge).findings[1].status, 'open');
  assert.deepEqual(challenge.nextTest, { id: 'single-item', assumption: 'index-access', cost: 1,
    changesVerdictIf: 'One independently authorized receipt confirms index access.', status: 'not-performed' });
  assert.deepEqual([challenge.ownerDisposition, challenge.actualAccess, challenge.humanSignOff],
    ['pending-authority', 'unverified', 'unverified']);
});
