import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  mapResearchFlow, prepareIncidentHandoff, preparePrivacyHandoff, readBundledGovernanceCase, reviewAgreementPackage,
} from '../../skills/research-ethics-and-data-governance/scripts/check-research-flow-and-governance-handoffs.mjs';
import { replayAgreementRevisionSharingHold } from '../../skills/research-ethics-and-data-governance/scripts/check-agreement-revision-sharing-hold.mjs';

const fixture = readBundledGovernanceCase();

test('maps both study destinations, blocking only the edge without control evidence and owner', () => {
  const result = mapResearchFlow(fixture.flow);
  assert.deepEqual(result.nodes.map(({ id, kind }) => [id, kind]), [
    ['importer', 'importer'], ['raw-hold', 'raw'], ['redacted-desk', 'redacted'],
  ]);
  assert.equal(result.nodes.find(node => node.id === 'redacted-desk').anchor.locator, 'demo/importer#route-redacted');
  assert.deepEqual(result.edges.map(({ from, to, crossesBoundary, status }) => [from, to, crossesBoundary, status]), [
    ['importer', 'raw-hold', false, 'documented-not-authorized'], ['importer', 'redacted-desk', true, 'blocked'],
  ]);
  assert.deepEqual(result.edges[1].blockers, ['missing-owner', 'missing-control-evidence']);
  assert.equal(result.exportPerformed, false);

  const changed = structuredClone(fixture.flow);
  changed.edges[1].owner = 'syn-export-steward';
  changed.edges[1].control = { source: 'syn-checkout', revision: 'syn-map-r2', locator: 'demo/controls#old-export' };
  assert.deepEqual(mapResearchFlow(changed).edges[1].blockers, ['stale-control-evidence']);
  changed.edges[1].to = 'unknown-output';
  assert.throws(() => mapResearchFlow(changed), /declared output/);
});

test('vendor incident handoff preserves two timestamped facts, custody and unresolved exposure', () => {
  const result = prepareIncidentHandoff(fixture.incident);
  assert.equal(result.exportId, 'syn-workshop-export');
  assert.deepEqual(result.timeline, [fixture.incident.timeline[1], fixture.incident.timeline[0]]);
  assert.deepEqual(result.timeline.map(event => event.at), ['2031-02-01T09:00:00Z', '2031-02-01T09:25:00Z']);
  assert.deepEqual(result.custody, fixture.incident.custody);
  assert.equal(result.custody[0].holder, 'syn-workshop-vendor');
  assert.deepEqual(result.unknowns.map(({ id, state }) => [id, state]), [
    ['download-status', 'unknown'], ['exposure-scope', 'unknown'],
  ]);
  assert.equal(result.escalationOwner, 'training-records-steward');
  assert.deepEqual(result.notification, { owner: null, ownerGap: true, decision: 'pending', sent: false });
  assert.deepEqual(result.disposition, { authority: 'institutional-privacy-office', status: 'required' });
  const assigned = prepareIncidentHandoff({ ...fixture.incident, notificationOwner: 'syn-duty-steward' });
  assert.deepEqual(assigned.notification, { owner: 'syn-duty-steward', ownerGap: false, decision: 'pending', sent: false });
});

test('privacy handoffs link open requests, missing transfer terms and residual risks to rules and owners', () => {
  const [deletion, transfer, linkage] = fixture.privacy.map(preparePrivacyHandoff);
  for (const review of [deletion, transfer, linkage]) {
    assert.equal(review.review, 'open');
    assert.equal(review.authority, 'institutional-privacy-office');
    assert.equal(review.complianceDetermined, false);
    assert.equal(review.deletionPerformed, false);
    assert.equal(review.transferPerformed, false);
  }
  assert.equal(deletion.processor, 'syn-workshop-vendor');
  assert.equal(deletion.owner, 'rights-coordinator');
  assert.equal(deletion.dueAt, '2031-02-10T17:00:00Z');
  assert.deepEqual(deletion.openItems, ['verification', 'exception', 'exhibit']);
  assert.deepEqual(deletion.findings.map(({ state, owner, dueAt, rules }) => [state, owner, dueAt, rules.map(rule => rule.id)]), [
    ['open', 'rights-coordinator', '2031-02-04T17:00:00Z', ['rights-rule']],
    ['uncertain', 'retention-steward', '2031-02-08T17:00:00Z', ['rights-rule', 'processor-rule']],
    ['missing', 'vendor-liaison', '2031-02-06T17:00:00Z', ['processor-rule']],
  ]);
  assert.equal(deletion.findings[1].evidence.locator, 'exception-question');
  assert.deepEqual(deletion.findings[2].rules[0].evidence, { source: 'syn-workshop-policy', revision: 'r4', locator: 'section-4' });

  assert.deepEqual(transfer.openItems, ['terms']);
  assert.deepEqual(transfer.findings.map(({ state, owner, evidence }) => [state, owner, evidence.locator]), [
    ['current', 'transfer-steward', 'reviewed-summary'], ['missing', 'vendor-liaison', 'terms-not-listed'],
  ]);

  assert.equal(linkage.findings[0].state, 'mitigated');
  assert.equal(linkage.findings[0].evidence.locator, 'review-5#access-control');
  assert.deepEqual(linkage.openItems, ['residual']);
  assert.deepEqual(linkage.escalation, [{ itemId: 'residual', authority: 'institutional-privacy-office', owner: 'privacy-liaison',
    dueAt: '2031-02-10T17:00:00Z', evidence: { source: 'syn-linkage-controls', revision: 'r2', locator: 'review-5#residual-control-gap' } }]);

  const changed = structuredClone(fixture.privacy[0]);
  changed.items[0].ruleIds = ['unsupplied-rule'];
  assert.throws(() => preparePrivacyHandoff(changed), /Unknown supplied rule/);
});

test('agreement review cites revision-bound findings and keeps stale annotations out of adjudication', () => {
  const result = reviewAgreementPackage(fixture.agreement);
  const { prior, current } = result.clauseChanges[0];
  assert.deepEqual([prior.revision, current.revision, current.locator], ['r1', 'r2', 'section-3(b)']);
  assert.equal(current.text, 'Workshop summaries may be passed to suitable groups as described in Exhibit W.');
  const findings = new Map(result.followup.map(item => [item.kind, item]));
  assert.deepEqual(findings.get('ambiguous-clause').clause, current);
  assert.equal(findings.get('clause-not-found').clauseId, 'retention');
  assert.equal(findings.get('clause-not-found').revision, 'r2');
  assert.equal(findings.get('missing-exhibit').exhibit, 'exhibit-w');
  assert.deepEqual(findings.get('missing-exhibit').clause, current);
  const exception = findings.get('paraphrase-loses-exception');
  assert.deepEqual(exception.omittedExceptions, ['guest-cohort']);
  assert.equal(exception.clause.locator, 'section-2(a)');
  assert.match(exception.clause.text, /except those for the guest cohort/);
  assert.ok(result.followup.every(item => item.reviewer === 'institutional-agreement-reviewer' && item.status === 'pending'));
  assert.deepEqual(result.reviews.map(({ id, status, carriesForward }) => [id, status, carriesForward]), [
    ['historic-note', 'stale', false], ['current-note-a', 'current', true], ['current-note-b', 'current', true],
  ]);
  assert.deepEqual(result.adjudication, [{ clause: current, annotationIds: ['current-note-a', 'current-note-b'],
    status: 'unresolved', owner: 'institutional-agreement-reviewer' }]);
  assert.deepEqual(result.transfer, { status: 'hold', review: 'pending', reviewer: 'institutional-agreement-reviewer', authorized: false, performed: false });

  const changed = structuredClone(fixture.agreement);
  changed.suppliedExhibits.push('exhibit-w');
  changed.paraphrases[0].exceptions.push('guest-cohort');
  changed.paraphrases[0].text = 'The training team can reuse summaries internally, excluding the guest cohort.';
  changed.annotations[2].position = changed.annotations[1].position;
  const updated = reviewAgreementPackage(changed);
  assert.deepEqual(updated.followup.map(item => item.kind), ['clause-not-found', 'ambiguous-clause']);
  assert.deepEqual(updated.adjudication, []);
  assert.equal(updated.transfer.authorized, false);
});

test('existing revision-sharing replay links an absent transfer exhibit to the cited clause and holds transfer', () => {
  const doc = readFileSync(new URL('../../skills/research-ethics-and-data-governance/assets/agreement-revision-sharing-hold.md', import.meta.url), 'utf8');
  const fixtureText = /```json\n([\s\S]*?)```/.exec(doc.replace(/\r\n/g, '\n'))[1];
  const { revisionReview } = replayAgreementRevisionSharingHold(Buffer.from(fixtureText, 'utf8'));
  const { sharingChange, priorReview, transfer } = revisionReview;
  assert.equal(sharingChange.revised.id, '4(b)');
  assert.notEqual(sharingChange.prior.text, sharingChange.revised.text);
  assert.equal(transfer.blockers[0].revision, sharingChange.revised.revision);
  assert.equal(transfer.blockers[0].id, 'Exhibit C');
  assert.ok(sharingChange.revised.text.includes(transfer.blockers[0].id));
  assert.equal(transfer.blockers[0].status, 'missing');
  assert.equal(priorReview.status, 'stale');
  assert.equal(transfer.blockers[1].type, 'qualified-review');
  assert.equal(transfer.blockers[1].status, 'pending');
  assert.equal(transfer.status, 'hold');
  assert.equal(transfer.authorized, false);
  assert.equal(transfer.performed, false);
});
