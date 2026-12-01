import assert from 'node:assert/strict';
import test from 'node:test';
import { authorityMatrix, nextEvidenceRegister, relationGraph, retrospectiveLedger, verifyMinimumTransfer }
  from '../../../skills/research-theory-mapping/scripts/check-retrospective-comparison-and-evidence.mjs';

const source = (id, locator, excerpt) => ({ id, revision: 'toy-v1', locator, excerpt });
const graphFixture = () => {
  const explicit = { from: 'Cue', type: 'precedes', to: 'sorting', excerpt: 'Cue comes before sorting.' };
  const speculative = { from: 'Cue', type: 'might-reduce', to: 'rechecks', excerpt: 'Cue might reduce rechecks.' };
  return {
    entities: [
      { id: 'prompt-card', verifiedAliases: ['Cue', 'Reminder'] },
      { id: 'workspace-tab', verifiedAliases: [] },
      { id: 'sorting', verifiedAliases: [] }, { id: 'rechecks', verifiedAliases: [] },
    ],
    passages: [
      { ...source('notebook-a', 'p. 1 ¶ 2', explicit.excerpt), approved: true,
        annotations: [{ ...explicit, status: 'explicit', uncertainty: 'Order reported; no causal test.' }] },
      { ...source('notebook-b', 'p. 2 ¶ 1', speculative.excerpt), approved: true,
        annotations: [{ ...speculative, status: 'speculative', uncertainty: 'Conjecture only; no outcome measured.' }] },
    ],
    candidates: [
      { ...explicit, id: 'order', passageId: 'notebook-a' },
      { ...speculative, id: 'conjecture', passageId: 'notebook-b' },
      { ...explicit, type: 'causes', id: 'unsupported', passageId: 'notebook-a' },
    ],
  };
};

test('F-12296da1db51eb67 S-f5cef0be30a9ffaf: excerpt graph separates reported order from conjecture', () => {
  const input = graphFixture();
  const { edges, rejected } = relationGraph(input);
  assert.deepEqual(edges.map(edge => [edge.id, edge.type, edge.status, edge.source.locator, edge.uncertainty]), [
    ['order', 'precedes', 'explicit', 'p. 1 ¶ 2', 'Order reported; no causal test.'],
    ['conjecture', 'might-reduce', 'speculative', 'p. 2 ¶ 1', 'Conjecture only; no outcome measured.'],
  ]);
  assert.deepEqual(rejected, [{ id: 'unsupported', reason: 'unsupported' }]);
  input.passages[0].approved = false;
  assert.deepEqual(relationGraph(input).edges.map(edge => edge.id), ['conjecture']);
});

function ledgerFixture({ observable = 'lab-queue-turnaround-hours', value = 8, comparatorValue = 12,
  counterValue = value, windowDays = 7, comparatorWindow = windowDays, comparatorRevision = 'p1',
  rival = 'staffing change', next = ['Same queue and season', 'Matched staffing and intake mix'] } = {}) {
  const focal = { observable, season: 'April', protocolRevision: 'p1', windowDays,
    date: '2025-04-07', value, source: source('queue-log', 'row 1', `Focal ${observable}: ${value}.`) };
  return {
    focal,
    comparator: { ...focal, date: '2024-04-07', value: comparatorValue,
      windowDays: comparatorWindow, protocolRevision: comparatorRevision,
      source: source('queue-log', 'row 2', `Comparator ${observable}: ${comparatorValue}.`) },
    countercase: { ...focal, date: '2023-04-07', changeObserved: false, value: counterValue,
      source: source('queue-log', 'row 3', `Countercase ${observable}: ${counterValue}; neither triage nor ${rival} changed.`) },
    proposedChange: 'queue triage rule',
    concurrentChange: { date: focal.date, rival, source: source('queue-notes', 'entry 4', `Concurrent ${rival}.`) },
    decisionRevision: 'decision-v1', transferConditions: next,
  };
}

function assertLedgerGuardrails(input) {
  const result = retrospectiveLedger(input);
  assert.deepEqual(result.concurrentChange, input.concurrentChange);
  assert.deepEqual(result.sameSeasonCountercase, input.countercase);
  assert.equal(result.transfer.status, 'unsupported');
  const mismatched = retrospectiveLedger({ ...input, comparator: { ...input.comparator, windowDays: 99 } });
  assert.equal(mismatched.comparison, 'blocked');
  assert.ok(mismatched.differences.includes('windowDays'));
  return result;
}

test('F-12296da1db51eb67 S-f8bd3e421667093a: staffing rival survives matched turnaround review', () => {
  const input = ledgerFixture();
  const result = assertLedgerGuardrails(input);
  assert.equal(result.comparison, 'aligned-for-review');
  assert.ok(result.focal.value < result.comparator.value);
  assert.equal(result.proposedChange, 'queue triage rule');
  assert.equal(result.concurrentChange.rival, 'staffing change');
  assert.equal(result.sameSeasonCountercase.changeObserved, false);
  assert.equal(result.sameSeasonCountercase.value, result.focal.value);
  assert.deepEqual(result.decision, { revision: 'decision-v1', status: 'hold-procedure-revision',
    nextEvidence: 'Compare matched periods that vary the proposed change while holding rival conditions fixed.' });
  assert.equal(retrospectiveLedger({ ...input, comparator: null }).comparison, 'open');
});

test('F-12296da1db51eb67 S-f8bd3e421667093a: five-week counts block a 7/30-day comparison', () => {
  const input = ledgerFixture({ observable: 'five-week-count', value: 18, comparatorValue: 32, comparatorWindow: 30 });
  const result = assertLedgerGuardrails(input);
  assert.equal(result.comparison, 'blocked');
  assert.deepEqual(result.differences, ['windowDays']);
  assert.deepEqual([result.focal.windowDays, result.comparator.windowDays], [7, 30]);
  const recounted = { ...input.comparator, windowDays: 7, value: 17,
    source: source('queue-log', 'row 5', 'Recount using 7-day window: 17.') };
  assert.equal(retrospectiveLedger({ ...input, comparator: recounted }).comparison, 'aligned-for-review');
});

test('F-12296da1db51eb67 S-f8bd3e421667093a: same-month revisions cannot pool across sample mixes', () => {
  const next = ['Common protocol revision or documented equivalence', 'Matched sample mix'];
  const input = ledgerFixture({ comparatorRevision: 'p2', rival: 'sample mix change', next });
  const result = assertLedgerGuardrails(input);
  assert.equal(result.comparison, 'blocked');
  assert.deepEqual(result.differences, ['protocolRevision']);
  assert.equal(result.focal.season, result.comparator.season);
  assert.equal(result.concurrentChange.rival, 'sample mix change');
  assert.deepEqual(result.transfer, { status: 'unsupported', conditions: next });
  assert.equal(retrospectiveLedger({ ...input, countercase: { ...input.countercase, season: 'May' } }).sameSeasonCountercase, null);
});

test('F-82ffa2c7392acf29 S-d91da9fc7f9778c3: legal scholarship distinguishes roles without validating authority', () => {
  const rows = [
    { kind: 'majority', jurisdiction: 'North Reed', date: '2020-03-10',
      source: source('reed-opinion', '¶ 12', 'The filing rule applies to blue cards.') },
    { kind: 'dissent', jurisdiction: 'North Reed', date: '2020-03-10',
      source: source('reed-dissent', '¶ 45', 'The rule should not cover blue cards.') },
    { kind: 'commentary', jurisdiction: 'South Fen', date: '2021-01-04',
      source: source('fen-journal', 'p. 19', 'The ruling distinguishes card colors.') },
  ];
  const result = authorityMatrix(rows, 'North Reed');
  assert.deepEqual(result, [
    { ...rows[0], role: 'holding', status: 'majority-opinion', scope: 'focal-jurisdiction', validity: 'unknown' },
    { ...rows[1], role: 'non-holding', status: 'dissenting-opinion', scope: 'focal-jurisdiction', validity: 'unknown' },
    { ...rows[2], role: 'secondary-source', status: 'scholarly-commentary', scope: 'outside-jurisdiction', validity: 'unknown' },
  ]);
  assert.deepEqual(authorityMatrix([{ ...rows[0], source: { ...rows[0].source, locator: '' }, validity: 'valid' }], 'North Reed'),
    [{ status: 'open', validity: 'unknown' }]);
});

test('F-82ffa2c7392acf29 S-efd6a09e0926db61: unordered target needs demonstrated replacement', () => {
  const proof = { ...source('toy-proof', 'step 1', 'In a nondecreasing list, the first element is a minimum.'),
    assumption: 'nondecreasing', guarantee: 'first-is-minimum' };
  const target = { source: source('toy-data', 'row 1', '[1, 4, 2]'), values: [1, 4, 2] };
  const check = replacement => verifyMinimumTransfer({ proof, target, replacement });
  const held = check({ source: source('toy-check', 'line 1', 'Declared checked; no values recorded.') });
  assert.deepEqual(held, { proof, target: target.source, ordering: 'missing', status: 'withheld', replacement: null,
    widerTransfer: 'unsupported' });
  const replacement = { source: source('toy-check', 'line 2', 'For [1, 4, 2], checked 1 ≤ 4 and 1 ≤ 2.'), values: [1, 4, 2] };
  assert.equal(check({ ...replacement, values: [1, 2, 4] }).status, 'withheld');
  const result = check(replacement);
  assert.equal(result.status, 'revalidated-for-this-input');
  assert.equal(result.ordering, 'missing');
  assert.equal(result.widerTransfer, 'unsupported');
  assert.deepEqual(result.replacement, { condition: 'first-no-larger-than-any-element', source: replacement.source,
    checkedComparisons: 2 });
  assert.equal(verifyMinimumTransfer({ proof, target: null, replacement }).ordering, 'unknown');
  const failed = { values: [3, 4, 2], source: source('toy-data', 'row 2', '[3, 4, 2]') };
  assert.equal(verifyMinimumTransfer({ proof, target: failed, replacement: failed }).status, 'withheld');
});

test('F-82ffa2c7392acf29 S-f01c9a7e7c4f0e3b: independent simulation comparator outranks subgroup extension', () => {
  const comparator = { id: 'independent-recheck', kind: 'comparator', independent: true, observable: 'simulated-recheck-count',
    predictions: [{ account: 'prompt-dependent', outcome: 'higher' }, { account: 'practice-only', outcome: 'unchanged' }] };
  const subgroup = { id: 'toy-subgroup', kind: 'subgroup-extension' };
  const result = nextEvidenceRegister([subgroup, comparator]);
  assert.deepEqual(result, { ranked: [
    { id: comparator.id, kind: comparator.kind, priority: 'required', observable: comparator.observable,
      predictions: comparator.predictions, status: 'proposed-not-observed' },
    { id: subgroup.id, kind: subgroup.kind, priority: 'optional', observable: null,
      predictions: null, status: 'proposed-not-observed' },
  ], population: 'simulation-only', classroomTransfer: 'unsupported' });
  assert.equal(nextEvidenceRegister([{ ...comparator, independent: false }]).ranked[0].priority, 'open');
  assert.equal(nextEvidenceRegister([{ ...comparator, predictions: undefined }]).ranked[0].priority, 'open');
});

test('F-82ffa2c7392acf29 S-f5cef0be30a9ffaf: verified aliases share endpoints but the homonym stays unresolved', () => {
  const input = graphFixture();
  input.ambiguousMentions = ['Tab']; // Could refer to either the prompt card or workspace tab.
  const reminder = { ...input.passages[1].annotations[0], from: 'Reminder', excerpt: 'Reminder might reduce rechecks.' };
  const homonym = { ...reminder, from: 'Tab', excerpt: 'Tab might reduce rechecks.' };
  input.passages[1].excerpt = `${reminder.excerpt} ${homonym.excerpt}`;
  input.passages[1].annotations = [reminder, homonym];
  input.candidates = [input.candidates[0], { ...reminder, id: 'reminder', passageId: 'notebook-b' },
    { ...homonym, id: 'homonym', passageId: 'notebook-b' }];
  const result = relationGraph(input);
  assert.deepEqual(result.edges.map(({ id, from, to, type, source }) => ({ id, from, to, type, source })), [
    { id: 'order', from: 'prompt-card', to: 'sorting', type: 'precedes',
      source: source('notebook-a', 'p. 1 ¶ 2', 'Cue comes before sorting.') },
    { id: 'reminder', from: 'prompt-card', to: 'rechecks', type: 'might-reduce',
      source: source('notebook-b', 'p. 2 ¶ 1', reminder.excerpt) },
  ]);
  assert.deepEqual(result.rejected, [{ id: 'homonym', reason: 'unresolved-entity' }]);
  input.entities[0].verifiedAliases.pop();
  assert.equal(relationGraph(input).edges.length, 1);
});
