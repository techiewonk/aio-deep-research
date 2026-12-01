import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  reviewSyntheticEnvelope, reviewSensitiveNote, reviewSafetySheets, reviewImpactRegister,
  reviewEthicsPacket, reviewSafetyNarrative, reviewPrivacyHandoffs,
} from '../../../skills/research-ethics-and-data-governance/scripts/check-versioned-governance-receipt-envelope.mjs';

const loc = (document, revision, clause) => ({ document: `syn-${document}`, revision: `syn-${revision}`, clause: `syn-${clause}` });

test('sensitive note: candidate-bound, non-echoing spans distinguish indirect pairs from benign lookalikes', () => {
  const direct = 'reader@example.example';
  const indirect = '09:40 [cohort:map-club]';
  const clean = 'Unrelated 09:41, bad time 29:99 [cohort:history], and reader@example.example.invalid.';
  const input = { candidateId: 'syn-note', revision: 'syn-r2', note: `\u{1F5FA} ${direct} and ${indirect}. ${clean}` };
  const result = reviewSyntheticEnvelope({ version: 1, kind: 'sensitive-note', input });
  const { candidate, findings, release } = result.receipt;
  assert.equal(result.evidenceScope, 'fictional-review-only');
  assert.deepEqual(candidate, { id: input.candidateId, revision: input.revision,
    noteSha256: createHash('sha256').update(Buffer.from(input.note, 'utf16le')).digest('hex') });
  assert.deepEqual(findings.map(({ code, start, end }) => [code, input.note.slice(start, end)]), [
    ['direct-identifier', direct], ['indirect-time-category', indirect],
  ]);
  for (const secret of [direct, indirect, 'map-club']) assert.ok(!JSON.stringify(result).includes(secret));
  assert.equal(release, 'held-for-steward-review');
  const changed = reviewSensitiveNote({ ...input, revision: 'syn-r3', note: clean });
  assert.deepEqual(changed.findings, []);
  assert.notEqual(changed.candidate.noteSha256, candidate.noteSha256);
  assert.equal(changed.release, release);
  assert.throws(() => reviewSensitiveNote({ ...input, decision: 'release' }), /Invalid synthetic/);
});

test('safety inventory: locate missing sheet revision and mismatched labels without directives', () => {
  const inventory = [
    { id: 'syn-item-a', group: 'syn-label-blue', source: loc('inventory', 'r2', 'row-one') },
    { id: 'syn-item-b', group: 'syn-label-green', source: loc('inventory', 'r2', 'row-two') },
  ];
  const sheets = [
    { id: 'syn-item-b', revision: 'syn-r1', group: 'syn-label-green', source: loc('sheet-index', 'r1', 'sheet-b') },
    { id: 'syn-item-a', revision: null, group: 'syn-label-green', source: loc('sheet-index', 'r1', 'sheet-a') },
  ];
  const [item] = inventory;
  const [, sheet] = sheets;
  assert.deepEqual(reviewSafetySheets({ inventory, sheets }), {
    findings: [
      { id: item.id, code: 'missing-sheet-revision', sources: [sheet.source] },
      { id: item.id, code: 'grouping-label-conflict', sources: [item.source, sheet.source] },
    ],
    adjudication: 'authorized-human-review-pending',
  });
});

test('impact register: a new use and population reopen only the affected system at its proposed revision', () => {
  const control = (group, revision) => ({ group, control: 'syn-access-limits', source: loc('register', revision, 'access-limits') });
  const first = { id: 'syn-system-a', owner: 'syn-owner-a', revision: 'syn-r1', reviewedOn: '2030-02-12',
    disposition: 'syn-research-only', decisionSource: loc('decisions', 'r1', 'restriction'),
    assessedScope: { use: 'syn-retrospective', groups: ['syn-archived-classes'], controls: [control('syn-archived-classes', 'r1')] } };
  const second = { ...first, id: 'syn-system-b', owner: 'syn-owner-b', disposition: 'syn-internal-report-only' };
  const proposal = { id: first.id, baseRevision: first.revision, revision: 'syn-r2', proposedScope: {
    use: 'syn-prospective', groups: ['syn-archived-classes', 'syn-new-classes'],
    controls: [control('syn-new-classes', 'r2'), control('syn-archived-classes', 'r1')],
  } };
  const [a, b] = reviewImpactRegister({ systems: [first, second], proposals: [proposal] });
  assert.equal(a.status, 'reopened');
  assert.deepEqual(a.proposal.proposedScope, proposal.proposedScope);
  assert.equal(a.previous.disposition, 'syn-research-only');
  assert.deepEqual(a.previous.assessedScope, first.assessedScope);
  assert.equal(a.previous.reviewedOn, first.reviewedOn);
  assert.deepEqual(a.previous.decisionSource, first.decisionSource);
  assert.deepEqual(a.requiredDecision, { owner: first.owner, revision: proposal.revision, status: 'pending' });
  assert.deepEqual([b.status, b.owner, b.proposal, b.requiredDecision, b.previous.disposition],
    ['unchanged', second.owner, null, null, second.disposition]);
  assert.throws(() => reviewImpactRegister({ systems: [first, second], proposals: [{ ...proposal, baseRevision: 'syn-stale' }] }), /Invalid synthetic/);
  assert.throws(() => reviewImpactRegister({ systems: [first], proposals: [{ ...proposal, proposedScope: {
    ...proposal.proposedScope, controls: first.assessedScope.controls,
  } }] }), /Invalid synthetic/);
});

const chapter = (clause, summary) => ({ source: loc('protocol', 'p2', clause), summary });
const clause = (material, kind, suffix, value) => ({ material, kind, value, source: loc('protocol', 'p2', suffix) });
const study = {
  revision: 'syn-p2',
  sections: {
    dataFlow: chapter('flow', 'Map-club tally sheets are counted once, then summarized by class.'),
    burden: chapter('burden', 'One optional ten-minute practice activity.'),
    analysis: chapter('analysis', 'Compare class-level counts without ranking individual students.'),
  },
  clauses: [
    clause('consent', 'withdrawal', 'withdraw', 'syn-withdraw-before-tally'),
    clause('consent', 'risk', 'embarrassment', 'moderate'),
    clause('consent', 'risk', 'peer-feedback', 'minor'),
    clause('notice', 'processor', 'processor', 'syn-counting-provider'),
    clause('notice', 'retention', 'retention', 30),
    clause('recruitment', 'age', 'age', [18, 22]),
    clause('recruitment', 'benefit', 'benefit', 'none-promised'),
    clause('recruitment', 'recruiter', 'recruiter', 'grader'),
  ],
};
const draft = (kind, form, statements) => ({ kind, form, source: loc(kind, 'd1', 'full'),
  statements: statements.map(([name, value]) => ({ clause: `syn-${name}`, value, source: loc(kind, 'd1', name) })) });
const consent = draft('consent', 'syn-form1', [['embarrassment', 'minor']]);
const recruitment = draft('recruitment', null, [['age', [17, 22]], ['benefit', 'implied'], ['recruiter', 'grader']]);
const notice = draft('notice', null, [['retention', 30]]);
const form = { kind: 'consent', revision: 'syn-form2', source: loc('consent-form', 'form2', 'requirements') };
const retentionRule = { days: 14, source: loc('institutional-retention', 'rule3', 'period') };
const renewal = { dueOn: '2030-02-15', owner: 'syn-renewal-owner', source: loc('renewal-calendar', 'r2', 'study') };
const packet = {
  protocol: study, materials: [consent, recruitment, notice], requiredForms: [form],
  institutional: { retentionRule, review: renewal },
  previousCompleteness: { protocolRevision: 'syn-p1', source: loc('packet-review', 'summary1', 'completeness') },
  approvalStatus: 'absent', checkedOn: '2030-02-12',
};
const find = (receipt, code, kind) => receipt.findings.find(row => row.code === code && (!kind || row.kind === kind));
const assertHeld = (receipt, approvalStatus) => {
  assert.equal(receipt.approvalStatus, approvalStatus);
  assert.equal(receipt.collection, 'blocked-pending-authorized-review');
  assert.equal(receipt.publication, 'internal-only');
  assert.equal(receipt.draft, 'not-ready-unchanged');
};

test('versioned packet: compare multiple material drafts to protocol and institutional sources in one review', () => {
  const r = reviewEthicsPacket(packet);
  assertHeld(r, 'absent');
  assert.equal(r.completeness, 'invalidated');
  assert.deepEqual(find(r, 'stale-form'), { code: 'stale-form', material: 'consent', expected: form.source,
    observed: consent.source, suppliedFormRevision: 'syn-form1' });
  assert.deepEqual(find(r, 'protocol-revision-changed'), { code: 'protocol-revision-changed', previous: packet.previousCompleteness,
    currentRevision: study.revision });
  for (const [kind, i, material] of [['withdrawal', 0, consent], ['risk', 2, consent], ['processor', 3, notice]]) {
    const finding = find(r, 'missing-provision', kind);
    assert.deepEqual(finding.protocol, study.clauses[i].source);
    assert.deepEqual(finding.observed, material.source);
  }
  const softened = find(r, 'provision-mismatch', 'risk');
  assert.deepEqual([softened.requiredValue, softened.observedValue], ['moderate', 'minor']);
  assert.deepEqual(softened.expected, study.clauses[1].source);
  assert.deepEqual(softened.observed, consent.statements[0].source);
  const retention = find(r, 'provision-mismatch', 'retention');
  assert.deepEqual([retention.requiredValue, retention.observedValue], [14, 30]);
  assert.deepEqual(retention.expected, retentionRule.source);
  assert.deepEqual(retention.observed, notice.statements[0].source);
  assert.deepEqual(find(r, 'widened-eligibility').expected, study.clauses[5].source);
  assert.deepEqual(find(r, 'widened-eligibility').observedValue, [17, 22]);
  assert.deepEqual(find(r, 'implied-benefit').observed, recruitment.statements[1].source);
  assert.deepEqual(find(r, 'undue-influence').protocol, study.clauses[7].source);
  assert.deepEqual(find(r, 'review-approaching'), { code: 'review-approaching', ...renewal, status: 'pending-institutional-review' });
  for (const [material, index, statement] of [['consent', 1, consent.statements[0]], ['recruitment', 7, recruitment.statements[2]]]) {
    const link = r.links.find(link => link.material === material && link.observed.clause === statement.source.clause);
    assert.deepEqual(link.protocol, study.clauses[index].source);
    assert.deepEqual(link.observed, statement.source);
  }
});

test('versioned packet: omitted consent attachment and local-rule gap do not change declared authority', () => {
  const r = reviewEthicsPacket({ ...packet, materials: [recruitment, notice], institutional: { ...packet.institutional, retentionRule: null },
    approvalStatus: 'pending' });
  assertHeld(r, 'pending');
  assert.deepEqual(r.draftSections, study.sections);
  assert.deepEqual(find(r, 'missing-attachment'), { code: 'missing-attachment', material: 'consent', expected: form.source });
  assert.deepEqual(find(r, 'local-retention-rule-missing'), { code: 'local-retention-rule-missing', status: 'pending-institutional-review' });
  assert.equal(r.completeness, 'invalidated');
  assert.equal(find(r, 'provision-mismatch', 'retention'), undefined);
  const stillHeld = reviewEthicsPacket({ ...packet, approvalStatus: 'recorded-approved' });
  assertHeld(stillHeld, 'recorded-approved');
  assert.throws(() => reviewEthicsPacket({ ...packet, approvalStatus: 'approved' }), /Invalid synthetic/);
});

test('safety narrative: keep both attributed source claims apart from reported seriousness and unknown onset', () => {
  const attributions = [
    { claim: 'syn-related-to-activity', source: loc('session-log', 'r1', 'note') },
    { claim: 'syn-unrelated-to-activity', source: loc('observer-log', 'r2', 'note') },
  ];
  const source = loc('safety-summary', 'r1', 'classification');
  assert.deepEqual(reviewSafetyNarrative({ caseId: 'syn-mapcase', onset: null,
    seriousness: { classification: 'syn-review-escalated', source }, attributions }), {
    caseId: 'syn-mapcase', onset: { status: 'unknown', source: null },
    seriousness: { reportedClassification: 'syn-review-escalated', source },
    causality: { status: 'conflicting-attributions', reports: attributions }, signOff: 'blocked-pending-qualified-review',
  });
});

test('privacy handoff: route a rights request, proposed high-risk linkage and uncertain processor exception independently', () => {
  const routes = { rights: 'syn-rights-owner', linkage: 'syn-impact-owner', processor: 'syn-contract-owner' };
  const items = [
    { id: 'syn-rights-request', kind: 'rights', state: 'unverified', residualRisk: 'syn-identity-unknown',
      dueOn: '2030-02-12', evidence: [loc('request-queue', 'r1', 'initial')] },
    { id: 'syn-proposed-linkage', kind: 'linkage', state: 'high-risk', residualRisk: 'syn-small-cohort',
      dueOn: '2030-02-14', evidence: [loc('linkage-proposal', 'r4', 'scope')] },
    { id: 'syn-deletion-exception', kind: 'processor', state: 'exception-uncertain', residualRisk: 'syn-unresolved-obligation',
      dueOn: '2030-02-10', evidence: [loc('processing-register', 'r1', 'exception')] },
  ];
  const r = reviewPrivacyHandoffs({ checkedOn: '2030-02-12', routes, items });
  assert.deepEqual(r.handoffs, items.map((row, index) => ({ ...row, owner: routes[row.kind], overdue: index === 2,
    escalation: 'open', decision: 'pending-institutional-review' })));
  assert.equal(r.deletionPerformed, false);
  assert.equal(r.linkagePerformed, false);
  assert.throws(() => reviewPrivacyHandoffs({ checkedOn: '2030-02-12', routes, items: [{ ...items[2], evidence: [] }] }), /Invalid synthetic/);
});
