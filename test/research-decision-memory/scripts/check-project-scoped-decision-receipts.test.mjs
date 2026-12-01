import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import * as checker from '../../../skills/research-decision-memory/scripts/check-project-scoped-decision-receipts.mjs';

const project = 'synthetic-index-study';
const restricted = 'private-project-sentinel';
const topic = 'index completeness';
const access = { project, allowedProjects: [project] };
const hash = text => createHash('sha256').update(text).digest('hex');
const pin = (locator, bytes) => ({ locator, sha256: hash(bytes) });
const requiredChange = 'Observe a clean restart with the incomplete index restored.';

function historyFixture() {
  const artifacts = [];
  const addArtifact = (locator, bytes) => {
    artifacts.push({ project, locator, bytes });
    return pin(locator, bytes);
  };
  const closure = id => ({
    fix: addArtifact(`${id}/fix`, `${id} fix replay verified`),
    prevention: addArtifact(`${id}/prevention`, `${id} prevention regression check passed`),
  });
  const records = [
    { id: 'method-v3', kind: 'decision', status: 'active', supersedes: 'method-v2', choice: 'Rebuild from a clean cache.' },
    { id: 'method-v2', kind: 'decision', status: 'superseded', supersedes: 'method-v1' },
    { id: 'method-v1', kind: 'decision', status: 'superseded', supersedes: 'private-case-sentinel' },
    { id: 'restart', kind: 'failure', status: 'closed', symptom: 'incomplete index', cause: 'stale local cache',
      closure: closure('restart'), reopenCondition: requiredChange },
    { id: 'dedupe', kind: 'failure', status: 'closed', symptom: 'incomplete index', cause: 'duplicate labels',
      closure: closure('dedupe'), reopenCondition: 'Observe duplicate labels after the prevention check.' },
    { id: 'retry', kind: 'rejected-fix', status: 'rejected', closure: closure('retry'),
      reopenCondition: 'Observe a retry restoring the index without losing labels.' },
    { id: 'stale', kind: 'failure', status: 'closed', closure: closure('stale') },
    { id: 'off-topic', kind: 'decision', status: 'active', topic: 'timing' },
    { id: 'private-case-sentinel', kind: 'decision', status: 'superseded', project: restricted },
    { id: 'restart', kind: 'failure', status: 'closed', symptom: 'private-content-sentinel', project: restricted },
  ].map(record => ({ project, topic, ...record }));
  artifacts.find(row => row.locator === 'stale/fix').bytes = 'replacement bytes';
  artifacts.push({ project: restricted, locator: 'stale/fix', bytes: 'stale fix replay verified' });
  const reopenPin = addArtifact('restart/reopen', 'Index restored after clean restart in synthetic run r2.');
  return { access, topic, records, artifacts, reopenPin };
}

function checkConsolidatedHistory(input, receipt) {
  assert.deepEqual(receipt.active.map(row => [row.id, row.status]), [['method-v3', 'active']]);
  assert.deepEqual(receipt.superseded.map(row => [row.id, row.status]), [
    ['method-v2', 'superseded'], ['method-v1', 'superseded'],
  ]);
  const stale = receipt.pastOutcomes.find(row => row.id === 'stale').closure;
  assert.equal(stale.status, 'stale');
  assert.deepEqual(stale.fix, { ...pin('stale/fix', 'stale fix replay verified'),
    observedSha256: hash('replacement bytes'), status: 'changed' });
  assert.deepEqual(receipt, checker.lookupHistory({ ...input,
    records: input.records.filter(row => row.project !== restricted),
    artifacts: input.artifacts.filter(row => row.project !== restricted),
    newObservations: input.newObservations?.filter(row => row.project !== restricted),
  }));
  assert.doesNotMatch(JSON.stringify(receipt), /private-|off-topic/);
}

function expectClosure(row) {
  assert.equal(row.closure.status, 'current');
  for (const [key, text] of [['fix', 'fix replay verified'], ['prevention', 'prevention regression check passed']]) {
    const expected = pin(`${row.id}/${key}`, `${row.id} ${text}`);
    assert.deepEqual(row.closure[key], { ...expected, observedSha256: expected.sha256, status: 'matches' });
  }
}

test('02bffb27: closed failure and rejected fix retain closure and explicit reopen evidence', () => {
  const input = historyFixture();
  const receipt = checker.lookupHistory(input);
  checkConsolidatedHistory(input, receipt);
  const [failure, , rejected] = receipt.pastOutcomes;
  assert.deepEqual([failure.id, failure.status, rejected.id, rejected.status], ['restart', 'closed', 'retry', 'rejected']);
  for (const row of [failure, rejected]) expectClosure(row);
  assert.deepEqual(failure.reconsideration, { status: 'hold', requiredChange, recommendReplay: false });
  assert.equal(rejected.reconsideration.requiredChange, 'Observe a retry restoring the index without losing labels.');
  const observation = { project, id: 'restart', condition: requiredChange, evidence: input.reopenPin };
  const withObservation = newObservations => checker.lookupHistory({ ...input, newObservations }).pastOutcomes[0];
  assert.equal(withObservation([{ ...observation, project: restricted }]).reconsideration.status, 'hold');
  assert.equal(withObservation([{ ...observation, evidence: failure.closure.fix }]).reconsideration.status, 'hold');
  assert.deepEqual(withObservation([observation]).reconsideration, {
    status: 'review-needed', requiredChange, recommendReplay: false,
    evidence: { ...input.reopenPin, observedSha256: input.reopenPin.sha256, status: 'matches' },
  });
  assert.equal(withObservation([observation]).status, 'closed');
});

test('61e190d0: authorized supersession chain stays visible with prior revisions inactive', () => {
  const input = historyFixture();
  const receipt = checker.lookupHistory(input);
  checkConsolidatedHistory(input, receipt);
  assert.deepEqual([...receipt.active, ...receipt.superseded].map(({ id, supersedes }) => [id, supersedes]), [
    ['method-v3', 'method-v2'], ['method-v2', 'method-v1'], ['method-v1', undefined],
  ]);
  assert.deepEqual(checker.lookupHistory({ ...input, access: { ...access, project: restricted } }), {
    active: [], superseded: [], pastOutcomes: [],
  });
});

test('909563a6: accepted method and same-topic failure are recalled without proposing repetition', () => {
  const input = historyFixture();
  const receipt = checker.lookupHistory(input);
  checkConsolidatedHistory(input, receipt);
  assert.deepEqual(receipt.active[0], { id: 'method-v3', kind: 'decision', status: 'active',
    supersedes: 'method-v2', choice: 'Rebuild from a clean cache.' });
  const failure = receipt.pastOutcomes.find(row => row.id === 'restart');
  assert.equal(failure.kind, 'failure');
  assert.deepEqual(failure.reconsideration, { status: 'hold', requiredChange, recommendReplay: false });
  const wrong = { project, id: 'restart', condition: 'Unrelated timing changed.', evidence: input.reopenPin };
  assert.equal(checker.lookupHistory({ ...input, newObservations: [wrong] }).pastOutcomes[0].reconsideration.status, 'hold');
});

test('a02fcc40: same symptom can have distinct resolved causes with fix and prevention pins', () => {
  const input = historyFixture();
  const receipt = checker.lookupHistory(input);
  checkConsolidatedHistory(input, receipt);
  const cases = receipt.pastOutcomes.filter(row => row.symptom === 'incomplete index');
  assert.deepEqual(cases.map(({ id, cause, status }) => [id, cause, status]), [
    ['restart', 'stale local cache', 'closed'], ['dedupe', 'duplicate labels', 'closed'],
  ]);
  cases.forEach(expectClosure);
  const rejected = receipt.pastOutcomes.find(row => row.status === 'rejected');
  assert.equal(rejected.reconsideration.recommendReplay, false);
  assert.equal(rejected.reconsideration.status, 'hold');
});

test('fd98085a: project-filtered lookup returns active, superseded and byte-stale closure together', () => {
  const input = historyFixture();
  const receipt = checker.lookupHistory(input);
  checkConsolidatedHistory(input, receipt);
  const active = receipt.active[0];
  assert.equal(receipt.superseded.find(row => row.id === active.supersedes).status, 'superseded');
  const removeLocalBytes = input.artifacts.filter(row => !(row.project === project && row.locator === 'stale/fix'));
  assert.equal(checker.lookupHistory({ ...input, artifacts: removeLocalBytes })
    .pastOutcomes.find(row => row.id === 'stale').closure.status, 'unverified');
});

function evidenceFixture(entries) {
  return entries.map(([locator, bytes]) => ({ project, locator, bytes }));
}

const matching = (locator, bytes) => ({ ...pin(locator, bytes), observedSha256: hash(bytes), status: 'matches' });

test('3b8cdc11: campaign distinguishes failed run and valid null, holds branch and pins owner choice', () => {
  const artifacts = evidenceFixture([['runs/fail', 'execution check failed'], ['runs/null', 'checks passed; no difference']]);
  const snapshot = { project, owner: 'fixture-owner', authorizedTotal: 3,
    attempts: [
      { id: 'failed', checksPassed: false, observation: 'no-difference', evidence: pin('runs/fail', 'execution check failed') },
      { id: 'null', checksPassed: true, observation: 'no-difference', evidence: pin('runs/null', 'checks passed; no difference') },
    ],
    proposals: [{ id: 'next' }, { id: 'extra-branch' }],
    ownerDecision: { actor: 'fixture-owner', choice: 'keep', attemptId: 'null' },
  };
  const input = { access, snapshot, artifacts };
  const nullEvidence = matching('runs/null', 'checks passed; no difference');
  const failEvidence = matching('runs/fail', 'execution check failed');
  assert.deepEqual(checker.campaignReceipt(input), {
    status: 'report-only', remainingAttempts: 1,
    runs: [{ id: 'failed', outcome: 'failed-run', evidence: failEvidence }, { id: 'null', outcome: 'valid-null', evidence: nullEvidence }],
    recordedDecision: { actor: 'fixture-owner', choice: 'keep', attemptId: 'null', evidence: nullEvidence },
    proposals: [{ id: 'next', status: 'within-recorded-budget-not-executed' }, { id: 'extra-branch', status: 'held-insufficient-budget' }],
  });
  const decide = ownerDecision => checker.campaignReceipt({ ...input, snapshot: { ...snapshot, ownerDecision } }).recordedDecision;
  assert.deepEqual(decide({ actor: 'fixture-owner', choice: 'discard', attemptId: 'failed' }),
    { actor: 'fixture-owner', choice: 'discard', attemptId: 'failed', evidence: failEvidence });
  assert.equal(decide({ ...snapshot.ownerDecision, actor: 'not-the-owner' }), null);
  assert.equal(checker.campaignReceipt({ ...input, artifacts: artifacts.filter(row => row.locator !== 'runs/null') }).recordedDecision, null);
});

test('5720b713: authorized contradictory note retains distinct authors, locators and review states', () => {
  const published = 'Fixture reported a complete index.';
  const unreviewed = 'Fixture reported an incomplete index.';
  const privateClaim = 'private-derived-context-sentinel';
  const artifacts = evidenceFixture([['report#line-4', published], ['notes#line-9', unreviewed]]);
  const records = [
    { project, topic, id: 'report', author: 'fixture-reviewer', reviewStatus: 'verified', claim: published,
      evidence: pin('report#line-4', published), contradicts: 'private-note-sentinel' },
    { project, topic, id: 'note', author: 'fixture-author', reviewStatus: 'unreviewed', claim: unreviewed,
      evidence: pin('notes#line-9', unreviewed), contradicts: 'report' },
  ];
  const privateRecord = { project: restricted, topic, id: 'private-note-sentinel', author: 'private-author-sentinel',
    reviewStatus: 'verified', claim: privateClaim, evidence: pin('private#line-4', privateClaim), contradicts: 'report' };
  const receipt = checker.evidenceReceipt({ access, topic, notes: [...records, privateRecord],
    artifacts: [...artifacts, { project: restricted, locator: 'private#line-4', bytes: privateClaim }] });
  assert.deepEqual(receipt, {
    records: [
      { id: 'report', author: 'fixture-reviewer', reviewStatus: 'verified', claim: published, citation: matching('report#line-4', published) },
      { id: 'note', author: 'fixture-author', reviewStatus: 'unreviewed', claim: unreviewed, citation: matching('notes#line-9', unreviewed) },
    ],
    contradictions: [{ noteId: 'note', contradicts: 'report' }],
  });
  assert.deepEqual(receipt, checker.evidenceReceipt({ access, topic, notes: records, artifacts }));
  assert.doesNotMatch(JSON.stringify(receipt), /private/);
});

test('b59712ed: as-of lookup straddles the effective boundary and a disputed relationship has no winner', () => {
  const artifacts = evidenceFixture([['facts/first', 'window 4'], ['facts/second', 'window 6']]);
  const first = { project, topic, id: 'first', value: 4, effectiveDate: '2026-01-01', evidence: pin('facts/first', 'window 4') };
  const second = { project, topic, id: 'second', value: 6, effectiveDate: '2026-02-01', evidence: pin('facts/second', 'window 6'),
    supersedes: 'first', relationship: 'recorded' };
  const excluded = { ...second, project: restricted, id: 'private-fact-sentinel' };
  const at = (asOf, later = second) => checker.factAt({ access, topic, asOf, facts: [excluded, later, first], artifacts });
  const winner = (row, citation) => ({ status: 'found', fact: { id: row.id, value: row.value, effectiveDate: row.effectiveDate },
    evidence: [citation] });
  const a = matching('facts/first', 'window 4');
  const b = matching('facts/second', 'window 6');
  assert.deepEqual(at('2026-01-31'), winner(first, a));
  assert.deepEqual(at('2026-02-01'), winner(second, b));
  assert.deepEqual(at('2026-02-02'), winner(second, b));
  assert.deepEqual(at('2026-02-02', { ...second, relationship: 'disputed' }), { status: 'disputed', fact: null, evidence: [a, b] });
  assert.deepEqual(at('2026-02-02', { ...second, project: restricted }), { status: 'insufficient-evidence', fact: null, evidence: [] });
  assert.equal(at('2026-02-30').status, 'invalid-date');
});
