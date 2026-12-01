import assert from 'node:assert/strict';
import { test } from 'node:test';
import { consultation, contributionLedger, designReview, digest, forecastLog, handoff, issueIntake,
  observationRegister, pivotReview } from '../../../skills/research-decision-memory/scripts/check-byte-pinned-decision-stewardship.mjs';

const artifacts = [];
const pin = (locator, bytes = locator) => {
  artifacts.push({ locator, bytes });
  return { locator, sha256: digest(bytes) };
};

test('contribution ledger: distinguish declared origins, but never certify authorship', () => {
  const draft = pin('label-draft@1', 'First label');
  const edit = pin('label-edit@2', 'Revised label; change note at line 1');
  const unknown = pin('label-origin@1', 'Two conflicting origin notes');
  const rows = contributionLedger([
    { id: 'draft', revision: '1', kind: 'tool-draft', disputed: false, evidence: draft },
    { id: 'edit', revision: '2', kind: 'human-revision', disputed: false, evidence: edit },
    { id: 'origin', revision: '1', kind: 'human-revision', disputed: true, evidence: unknown },
    { id: 'stale', revision: '1', kind: 'tool-draft', disputed: false, evidence: { ...draft, sha256: edit.sha256 } },
  ], artifacts);
  assert.deepEqual(rows.map(row => [row.attribution, row.evidenceStatus, row.authorshipCertified]), [
    ['tool-draft', 'fixture-pin-matched', false], ['human-revision', 'fixture-pin-matched', false],
    ['unknown', 'fixture-pin-matched', false], ['unknown', 'unverified', false],
  ]);
  assert.deepEqual(rows.map(row => row.evidence).slice(0, 3), [draft, edit, unknown]);
});

test('observation register: deferred lesson deduplicates across sessions and conflicting notes stay unverified', () => {
  const context = { scope: 'toy-index', taskType: 'label review', artifacts };
  const lesson = { scope: context.scope, taskType: context.taskType, subject: 'label order', fixtureConsent: true,
    statement: 'Defer sorting until after the lookup.' };
  const a = { ...lesson, evidence: pin('review-session-a@1#lesson') };
  const b = { ...lesson, evidence: pin('review-session-b@1#lesson') };
  const conflict = { ...lesson, statement: 'Sort before the lookup.', evidence: { locator: 'unavailable@1' } };
  const [one, two] = observationRegister({ ...context, submissions: [a, b, a, conflict,
    { ...lesson, taskType: 'entry review', statement: 'Other task' }, { ...lesson, fixtureConsent: false, statement: 'Ignore' }] });
  assert.equal(one.id, observationRegister({ ...context, submissions: [b] })[0].id);
  assert.equal(one.statement, lesson.statement);
  assert.deepEqual(one.pointers, [{ ...a.evidence, status: 'fixture-pin-matched' }, { ...b.evidence, status: 'fixture-pin-matched' }]);
  assert.deepEqual(two.pointers, [{ ...conflict.evidence, status: 'unverified' }]);
  assert.deepEqual([one.conflicts, two.conflicts], [[two.id], [one.id]]);
  assert.deepEqual([one, two].map(row => [row.status, row.policy]), [['observation', false], ['observation', false]]);
});

test('consultation: retain three linked replies, a contradiction, and a critical gap; no default approver', () => {
  const revision = 'metadata@1';
  const roles = [{ id: 'owner', role: 'owner' }, { id: 'committee', role: 'approver' },
    { id: 'steward', role: 'steward' }, { id: 'driver', role: 'driver' }, { id: 'contrib', role: 'contributor', critical: true }];
  const reviewPoint = { revision, state: 'fixture-agreed', point: 'Before naming labels', evidence: pin('point@1') };
  const replies = ['steward', 'driver', 'owner'].map((roleId, i) => ({ id: `reply-${i}`, revision, roleId,
    position: i === 0 ? 'contradicts' : 'supports', evidence: pin(`reply-${i}@1`) }));
  const result = consultation({ revision, roles, replies, reviewPoint, artifacts });
  assert.deepEqual(result.roles, roles);
  assert.deepEqual(result.replies, replies.map(reply => ({ ...reply, linked: true })));
  assert.deepEqual(result.missing, ['contrib']);
  assert.deepEqual(result.conflicts, ['reply-0']);
  assert.equal(result.consultation, 'incomplete');
  assert.equal(result.approver, 'committee');
  assert.equal(result.approval, null);
  assert.deepEqual(result.reviewPoint, reviewPoint);
  const missingApprover = consultation({ revision, roles: roles.filter(row => row.id !== 'committee'), replies, reviewPoint, artifacts });
  assert.deepEqual(result.consultationByRole.find(role => role.id === 'steward'), { id: 'steward', status: 'contradicts' });
  assert.equal(missingApprover.approver, null);
  assert.deepEqual(missingApprover.roleGaps, ['missing-approver']);
  assert.equal(missingApprover.readyForReview, false);
  assert.equal(consultation({ revision, roles, replies: [], reviewPoint, artifacts }).missing.includes('steward'), true);
});

test('handoff: exact two-sided receipt, stale acknowledgement, and no decision are distinct', () => {
  const one = pin('output@1');
  const two = pin('output@2');
  const note = { id: 'n1', output: 'o', revision: 'v1', kind: 'note', actor: 'owner', text: 'Toy label', pin: one };
  const offer = { id: 'o1', output: 'o', revision: 'v1', kind: 'offer', actor: 'owner', to: 'receiver', pin: one };
  const ack = { id: 'a1', offerId: 'o1', kind: 'ack', actor: 'receiver', decision: 'fixture-accept', pin: one };
  const paired = handoff([note, offer, ack], artifacts);
  assert.deepEqual(paired.dispositions, [{ id: 'o1', status: 'proposed', pin: one },
    { id: 'a1', offerId: 'o1', status: 'acknowledged', pin: one }]);
  assert.equal(paired.current[0].owner, 'receiver');
  const stale = handoff([note, offer, { ...note, id: 'n2', revision: 'v2', pin: two },
    { ...note, id: 'r1', kind: 'reply', actor: 'reviewer' }, ack], artifacts);
  assert.deepEqual(stale.acknowledgments, [{ id: 'a1', offerId: 'o1', status: 'stale', owner: 'owner' }]);
  assert.deepEqual(stale.replies.map(({ revision, parentId, approval }) => [revision, parentId, approval]), [['v1', 'n1', null]]);
  for (const blocked of [{ ...ack, decision: undefined }, { ...ack, pin: two }]) {
    const incomplete = handoff([note, offer, blocked], artifacts);
    assert.equal(incomplete.current[0].owner, 'owner');
    assert.equal(incomplete.dispositions.at(-1).status, 'unverified-receipt');
  }
  assert.equal(stale.authorization, null);
});

test('design decision and note conversion: preserve consequences, exact scope, old rationale, and reopen on failure', () => {
  const alternatives = [
    { id: 'flat', tradeoff: 'Readable diff; slower lookup.', consequence: 'Scan each list.', evidence: pin('flat@1') },
    { id: 'indexed', tradeoff: 'Fast lookup; opaque diff.', consequence: 'Rebuild the index.', evidence: pin('indexed@1') },
  ];
  const legacyNote = { scope: 'Shelf B only (trial)', rejected: { id: 'indexed', tradeoff: 'Fast lookup; opaque diff.' }, evidence: pin('legacy@1') };
  const input = { scope: 'Shelf A', alternatives, selected: 'flat', prior: 'shelf-design@1', rationale: 'Prefer readable diffs.',
    legacyNote, reopenRule: 'toy result rebuild', check: { rule: 'toy result rebuild', result: 'fail', evidence: pin('rebuild@1') } };
  const review = designReview(input, artifacts);
  assert.deepEqual(review.alternatives, alternatives.map(option => ({ ...option, evidenceMatched: true,
    disposition: option.id === 'flat' ? 'selected' : 'rejected' })));
  assert.equal(review.supersedes, input.prior);
  assert.equal(review.rationale, input.rationale);
  assert.equal(review.reopenRule, input.reopenRule);
  assert.equal(review.status, 'review-needed');
  assert.equal(review.approval, null);
  assert.deepEqual(review.conversion, { ...legacyNote, status: 'recorded', approval: null });
  assert.notEqual(designReview({ ...input, check: { ...input.check, rule: 'other-check' } }, artifacts).status, 'review-needed');
});

test('pivot: expired fixture access preserves the objective and parked test; only the designated evidence reopens review', () => {
  const prior = { id: 'access', revision: '1', scope: 'archive labels', subject: 'archive', choice: 'read toy catalog',
    status: 'approved', expiresOn: '2026-02-01', objective: 'Compare label lookup strategies' };
  const alternative = { scope: 'replica labels', rationale: 'Replicas permit the same lookup comparison without original labels.', successCriterion: 'Resolve all five replica codes.' };
  const parked = { test: 'Four of five archive codes resolve using only the prefix.', requiredCondition: 'catalog reopened',
    accessScope: prior.scope, expectedEvidenceLocator: 'archive-access@2' };
  const change = { condition: parked.requiredCondition, scope: prior.scope, state: 'fixture-authorized', evidence: pin('archive-access@2') };
  const input = { scope: prior.scope, asOf: '2026-03-01', prior, alternative, parked, artifacts };
  const held = pivotReview(input);
  assert.equal(held.prior.reviewState, 'expired');
  assert.equal(held.objective, prior.objective);
  assert.equal(held.originalScope, prior.scope);
  assert.deepEqual(held.alternative, alternative);
  assert.deepEqual(held.parked, parked);
  assert.equal(held.changedScope, true);
  assert.equal(held.pivot, 'proposed');
  for (const invalid of [undefined, { ...change, state: 'reported' }, { ...change, scope: 'other' },
    { ...change, evidence: pin('different-access@2') }]) assert.equal(pivotReview({ ...input, change: invalid }).revisit, 'parked');
  const reopened = pivotReview({ ...input, change });
  assert.equal(reopened.revisit, 'review-needed');
  assert.equal(reopened.authorization, null);
});

test('forecast: prospective original only, compare rates, list exclusions and use eligible denominator', () => {
  const registeredAt = '2026-01-01T00:00:00Z';
  const denominator = 'eligible toy lookup attempts';
  const forecast = { id: 'f1', registeredAt, predicted: 'fewer-errors', denominator, baseline: { errors: 3, attempts: 10 },
    outcome: { at: '2026-01-03T00:00:00Z', denominator, errors: 2, attempts: 5 } };
  const result = forecastLog([forecast, { ...forecast, id: 'f2', outcome: null },
    { ...forecast, id: 'f3', editedAt: '2026-01-04T00:00:00Z' }]);
  assert.deepEqual(result.scored, [{ id: 'f1', predicted: 'fewer-errors', baseline: forecast.baseline,
    observed: { errors: 2, attempts: 5 }, correct: false, reconsideration: 'review-needed' }]);
  assert.deepEqual(result.exclusions, [{ id: 'f2', reason: 'unresolved' }, { id: 'f3', reason: 'edited-after-outcome' }]);
  assert.equal(result.denominator, 1);
  assert.equal(result.approval, null);
  assert.deepEqual(forecastLog([{ ...forecast, denominator: 'all lookups' }]).exclusions,
    [{ id: 'f1', reason: 'unmatched-denominator' }]);
  assert.equal(forecastLog([{ ...forecast, outcome: { ...forecast.outcome, errors: 0 } }]).correct, 1);
});

test('issue intake: exact duplicate reproducer, scope exclusion, and unverified link stay pending', () => {
  const scope = 'label display';
  const reproducer = pin('alphabetical-display@1', 'Toy output sorts C before A');
  const reports = [{ id: 'first', scope, reproducer }, { id: 'repeat', scope, reproducer },
    { id: 'unrelated', scope: 'box colors', reproducer }, { id: 'drift', scope, reproducer: { ...reproducer, sha256: digest('other') } }];
  const result = issueIntake({ scope, reports, artifacts });
  assert.deepEqual(result.map(({ proposal, duplicateOf, status }) => [proposal, duplicateOf, status]), [
    ['investigate', null, 'pending-owner-confirmation'], ['duplicate', 'first', 'pending-owner-confirmation'],
    ['out-of-scope', null, 'pending-owner-confirmation'], ['needs-evidence', null, 'pending-owner-confirmation'],
  ]);
  assert.deepEqual(result.slice(0, 2).map(row => row.reproducer), [reproducer, reproducer]);
});
