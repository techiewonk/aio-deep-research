import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  amendmentRegister, lensBrief, milestoneFollowUp, recurringIssue,
  decisionThreshold, traceChoices, improvementProposal,
} from '../../../skills/research-decision-memory/scripts/check-decision-follow-up-and-closure.mjs';

const pin = (id, revision = 'r1') => ({ id, revision });
const project = 'card-layout';
const owner = 'layout-steward';
const card = pin('card-study');
const tiles = pin('tile-study');
const prior = pin('retention-window');
const amendment = pin('retention-window', 'r2');
const control = pin('card-expiry');
const policy = {
  access: { project, allowedProjects: [project] }, amendment,
  records: [
    { ...card, project, kind: 'study' }, { ...tiles, project, kind: 'study' },
    { ...prior, project, kind: 'clause', status: 'superseded', excerpt: 'Retain fictional tallies for 30 days.' },
    { ...amendment, project, kind: 'clause', status: 'current', supersedes: prior, study: card,
      excerpt: 'Retain fictional tallies for 14 days.', effectiveDate: '2032-05-01', internalDate: '2032-04-23', owner },
  ],
  controls: [
    { ...control, project, study: card, clause: prior },
    { ...pin('tile-expiry'), project, study: tiles, clause: prior },
    { ...pin('other-policy-control'), project, study: card, clause: pin('other-policy') },
    { ...pin('other-project-control'), project: 'another-layout', study: card, clause: prior },
  ],
};
const policyMatch = { project, clause: amendment, study: card, controls: [control] };
const review = { ...policyMatch, actor: owner, authorized: true, disposition: 'confirmed', record: pin('review-note') };
const closure = { ...policyMatch, verified: true, result: 'pass', evidence: pin('expiry-check') };

test('obligation change: keep the cited amendment and earlier deadline scoped to one study', () => {
  const receipt = amendmentRegister(policy);
  assert.deepEqual(receipt, {
    status: 'open', applicability: 'requires-institutional-review', study: card,
    prior: { ...prior, text: 'Retain fictional tallies for 30 days.' },
    amendment: { ...amendment, text: 'Retain fictional tallies for 14 days.' },
    effectiveDate: '2032-05-01', internalDate: '2032-04-23', owner,
    controls: [control], review: null, evidence: null,
  });
  const records = policy.records.map(row => row.revision === 'r2' ? { ...row, internalDate: '2032-05-01' } : row);
  assert.equal(amendmentRegister({ ...policy, records, review, closure }).issue, 'internal-deadline-not-earlier');
});

test('obligation change: affected controls need both matching review and new-version evidence', () => {
  for (const attempted of [
    { closure }, { review }, { review, closure: { ...closure, clause: prior } },
    { review: { ...review, actor: 'other-role' }, closure },
    { review: { ...review, clause: prior }, closure },
    { review, closure: { ...closure, controls: [pin('tile-expiry')] } },
    { review, closure: { ...closure, verified: false } },
  ]) assert.equal(amendmentRegister({ ...policy, ...attempted }).status, 'open');
  const matched = amendmentRegister({ ...policy, review, closure });
  assert.deepEqual([matched.status, matched.review, matched.evidence], ['fixture-closed', review.record, closure.evidence]);
});

const lens = (dimension, role, position, canJudge, reason, assumption) => ({
  dimension, role, position, canJudge, reason, assumption, evidence: pin(`${dimension}-note`),
  selectionReason: `Covers the ${dimension} question`,
});
const method = lens('method', 'mock-method', 'favor', 'Sample sizing', 'More cards would narrow uncertainty.', 'Layout stays fixed.');
const governance = lens('governance', 'mock-governance', 'object', 'Access assumptions', 'The shared box is outside this project.', 'Only project tallies are available.');
const technical = lens('technical', 'mock-technical', 'observe', 'Import reproducibility', 'The tallies can be parsed.', 'Input format is fixed.');
const participant = lens('participant', 'mock-participant', 'observe', 'Instruction clarity', 'The mock instructions omit an example.', 'The draft describes the intended exercise.');
const perspectives = { owner, dimensions: ['method', 'governance', 'technical', 'participant', 'accessibility'],
  contributions: [method, governance, technical, participant] };

test('multi-lens brief: conflicting reasons survive a conditional recommendation', () => {
  const brief = lensBrief(perspectives);
  assert.deepEqual(brief.lenses.slice(0, 2), [method, governance]);
  assert.deepEqual(brief.recommendation.resolve, [{ dimension: 'governance', reason: governance.reason, evidence: governance.evidence }]);
  assert.equal(brief.recommendation.status, 'conditional');
  assert.equal(brief.approval, null);
});

test('multi-lens brief: list what technical and participant lenses can judge without filling the gap', () => {
  const brief = lensBrief(perspectives);
  assert.deepEqual(brief.lenses.slice(2), [technical, participant]);
  assert.deepEqual(brief.uncovered, ['accessibility']);
  assert.deepEqual(brief.recommendation.obtainCoverageFor, ['accessibility']);
  assert.equal(brief.lenses.length, perspectives.contributions.length);
});

const issue = { ...pin('layout-tally-gap'), threshold: pin('complete-columns'), implementationOwner: owner, minimum: 8 };

test('quality follow-up: report the sourced chronology and delta, not a guessed cause', () => {
  const target = { due: '2032-04-01', evidence: pin('tally-plan') };
  const observed = { completed: '2032-04-04', evidence: pin('tally-return') };
  const early = { at: '2032-04-04', locator: 'note-a', excerpt: 'The cards arrived too late.', evidence: pin('arrival-note') };
  const late = { at: '2032-04-05', locator: 'note-b', excerpt: 'The cards arrived on time; the labels were incomplete.', evidence: pin('label-note') };
  const verification = { id: 'verify-tally', criterion: issue.threshold.id, owner,
    dueDate: '2032-04-08', description: 'Check the dated card and label records.' };
  const ledger = milestoneFollowUp({ target, observed, observations: [late, early], verification });
  assert.deepEqual(ledger, { target, observed, daysLate: 3, chronology: [early, late], cause: 'unresolved',
    actions: [{ ...verification, status: 'open' }] });
});

test('quality follow-up: three misses escalate once; a passing independent retest must match', () => {
  const reviews = ['01', '03', '05'].map((day, i) => ({ issue: pin(issue.id), threshold: issue.threshold,
    at: `2032-04-${day}`, actor: 'tally-reviewer', observed: 6 + i % 2, evidence: pin(`review-${day}`) }));
  const input = { issue, reviews: [...reviews].reverse() };
  const result = recurringIssue(input);
  assert.deepEqual(result.misses, reviews);
  assert.deepEqual(result.escalations, [{ issue: pin(issue.id), threshold: issue.threshold, at: '2032-04-03' }]);
  assert.equal(result.status, 'open');
  const retest = { ...reviews[2], at: '2032-04-06', actor: 'independent-tally-role', verified: true,
    observed: 8, evidence: pin('retest-note') };
  for (const invalid of [{ actor: owner }, { actor: 'tally-reviewer' }, { observed: 7 },
    { threshold: pin(issue.threshold.id, 'r2') }, { at: '2032-04-03' }]) {
    assert.equal(recurringIssue({ ...input, retest: { ...retest, ...invalid } }).status, 'open');
  }
  const closed = recurringIssue({ ...input, retest });
  assert.deepEqual([closed.status, closed.retest, closed.escalations], ['fixture-closed', retest.evidence, result.escalations]);
});

const decision = { ...pin('tally-plan-choice'), owner, selected: 'manual indexing', minimum: 8, criterion: issue.threshold,
  revisitDate: '2032-04-05', stopRule: 'Pause extension if fewer than eight columns are complete.',
  dissent: [{ reason: 'Use a smaller sheet first.', evidence: pin('dissent-note') }] };

test('design decision: frozen threshold, stop rule and dissent trigger review without changing choice', () => {
  const before = structuredClone(decision);
  const observation = { at: '2032-04-05', value: 7, criterion: decision.criterion, evidence: pin('review-05') };
  const { decision: retained, review } = decisionThreshold({ decision, observation });
  assert.deepEqual(decision, before);
  assert.deepEqual(retained, before);
  assert.deepEqual(review, { decisionId: decision.id, revisitDate: decision.revisitDate, minimum: 8, observed: 7,
    dissent: decision.dissent, owner, evidence: observation.evidence, recommendation: 'retain',
    criterion: decision.criterion, stopRule: decision.stopRule, status: 'pending-review' });
  assert.equal(decisionThreshold({ decision, observation: { ...observation, value: 8 } }).review, null);
  assert.equal(decisionThreshold({ decision, observation: { ...observation, criterion: pin('complete-columns', 'r9') } }), null);
});

test('design decision: recorded approval is distinct from a choice visible only in a diff', () => {
  const approved = pin('manual-index');
  const inferred = pin('label-order', 'r2');
  const approvalEvidence = pin('recorded-choice-note');
  const choices = [{ ...approved, scope: project, evidence: pin('design-note') },
    { ...inferred, scope: project, evidence: pin('fixture-diff') }];
  const approval = { scope: project, choice: approved, actor: owner, disposition: 'approved', evidence: approvalEvidence };
  const traced = traceChoices({ owner, scope: project, choices, approvals: [approval, { ...approval, choice: pin(inferred.id) }] });
  assert.deepEqual(traced, [
    { choice: approved, evidence: choices[0].evidence, status: 'recorded-approved', approvalEvidence, routeTo: null },
    { choice: inferred, evidence: choices[1].evidence, status: 'pending-owner-review', approvalEvidence: null, routeTo: owner },
  ]);
});

const scope = 'card-layout/tallies';
const topic = 'dataset path at handoff';
const localRule = pin('tally-rule');
const report = (caseId, locator, kind = 'support', stale = false) => ({ caseId, scope, topic, locator, kind, stale,
  excerpt: kind === 'support' ? 'Handoff omitted the dataset path.' : 'The handoff recorded the dataset path.' });
const reports = [report('round-a', 'note-a'), report('round-b', 'note-b'), report('round-a', 'note-a-copy'),
  report('round-c', 'note-c', 'contrary', true)];
const proposalInput = {
  scope, topic, recommendation: 'Require a tally dataset path in the subproject handoff rubric.', notes: reports,
  rules: [{ ...localRule, scope, bytes: 'Tally handoff\nRecord revision.\n' },
    { ...pin('project-rule'), scope: project, bytes: 'General handoff\nRecord revision.\n' }],
  edit: { rule: localRule, before: 'Record revision.', after: 'Record revision and tally dataset path.' },
};

test('improvement proposal: keep supporting and contrary evidence and hold for evaluation and approval', () => {
  const proposal = improvementProposal(proposalInput);
  assert.equal(proposal.scope, scope);
  assert.deepEqual(proposal.recurrence.map(row => row.locator), ['note-a', 'note-b']);
  assert.deepEqual(proposal.dissent.map(row => row.locator), ['note-c']);
  assert.deepEqual(proposal.requires, ['held-out-evaluation', 'recorded-owner-approval']);
  assert.equal(proposal.promotion, 'held');
});

test('improvement proposal: one line targets the owning rubric; neither rule changes', () => {
  const before = structuredClone(proposalInput.rules);
  const proposal = improvementProposal(proposalInput);
  assert.deepEqual(proposal.diff, { rule: localRule, line: 2, remove: proposalInput.edit.before, add: proposalInput.edit.after });
  assert.deepEqual(proposalInput.rules, before);
  assert.equal(proposal.applied, false);
  assert.equal(improvementProposal({ ...proposalInput, edit: { ...proposalInput.edit, rule: pin('project-rule') } }), null);
});

test('improvement proposal: group overlapping notes and retain stale contrary evidence', () => {
  const proposal = improvementProposal(proposalInput);
  assert.deepEqual(proposal.cases.map(group => [group.id, group.reports.map(row => row.locator)]),
    [['round-a', ['note-a', 'note-a-copy']], ['round-b', ['note-b']], ['round-c', ['note-c']]]);
  assert.deepEqual(proposal.cases[2].reports[0], { locator: 'note-c', excerpt: reports[3].excerpt, kind: 'contrary', stale: true });
  assert.equal(proposal.review, 'pending-human-review');
});

test('improvement proposal: two independent cases qualify, two reports of one case do not', () => {
  assert.equal(improvementProposal({ ...proposalInput, notes: [reports[0], reports[2], reports[3]] }), null);
  const proposal = improvementProposal(proposalInput);
  assert.deepEqual(proposal.cases.filter(group => group.kind === 'support').map(group => group.id), ['round-a', 'round-b']);
  assert.equal(proposal.applied, false);
});
