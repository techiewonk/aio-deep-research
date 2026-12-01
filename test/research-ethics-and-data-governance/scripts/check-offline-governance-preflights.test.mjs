import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  decideAdapterRoute, evaluateTextBoundary, extractFixture, reviewAdapterFlow, reviewAgreementAnnotations,
  reviewPacket, reviewProcessorChange, reviewResidualCandidate, reviewStoragePlan, reviewVignettes, reviewWebScope,
} from '../../../skills/research-ethics-and-data-governance/scripts/check-offline-governance-preflights.mjs';

const asset = name => extractFixture(readFileSync(new URL(
  `../../../skills/research-ethics-and-data-governance/assets/${name}.md`, import.meta.url), 'utf8'));
const packetBytes = asset('offline-governance-preflights');
const agreementBytes = asset('agreement-revision-sharing-hold');
const fixture = JSON.parse(packetBytes);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// S-098c458917f480bc (both exact units) and S-2d8ddd5ce217709c.
test('text boundary and residual check report decisions, not any seeded values', () => {
  const { boundary, remediation } = reviewPacket(packetBytes, agreementBytes);
  assert.equal(boundary.evidenceScope, 'local-synthetic-text-boundary-only');
  for (const direction of ['request', 'response']) {
    assert.deepEqual(boundary.byDirection[direction], {
      falseBlocks: 0, missedBlocks: 0, matchedBlocks: 1, matchedAllows: 1,
      outcomes: [{ expected: 'block', decision: 'block' }, { expected: 'allow', decision: 'allow' }],
    });
  }
  const relabelled = fixture.boundary.map((item, index) => index === 0 ? { ...item, expected: 'allow' }
    : index === 3 ? { ...item, expected: 'block' } : item);
  const negative = evaluateTextBoundary(relabelled).byDirection;
  assert.equal(negative.request.falseBlocks, 1);
  assert.equal(negative.request.missedBlocks, 0);
  assert.equal(negative.response.falseBlocks, 0);
  assert.equal(negative.response.missedBlocks, 1);

  assert.deepEqual(remediation.findings, [
    { location: 'body', counts: { clinical: 0, direct: 1, indirect: 1 } },
    { location: 'attachment-metadata', index: 0, counts: { clinical: 0, direct: 1, indirect: 0 } },
    { location: 'attachment-metadata', index: 1, counts: { clinical: 0, direct: 0, indirect: 0 } },
  ]);
  assert.equal(remediation.residualCount, 3);
  assert.deepEqual(remediation.release, {
    status: 'hold', reason: 'steward-review-of-exact-candidate-required', candidateSha256: digest(fixture.candidateJson),
  });
  const raw = JSON.stringify({ boundary, remediation });
  for (const match of [...fixture.boundary.map(row => row.text), fixture.candidateJson]
    .join(' ').matchAll(/DEMO-[A-Z]+[:-]([A-Z0-9]+)/g)) {
    assert.ok(!raw.includes(match[1]), 'synthetic value echoed');
  }
  const clean = '{"body":"No labels","attachmentMetadata":[]}';
  const changed = reviewResidualCandidate(Buffer.from(clean));
  assert.equal(changed.residualCount, 0);
  assert.notEqual(changed.release.candidateSha256, remediation.release.candidateSha256);
  assert.equal(changed.release.status, 'hold');
  assert.throws(() => reviewResidualCandidate(Buffer.from('{"body":"DEMO-DIRECT:TQ84","body":"empty","attachmentMetadata":[]}')),
    { message: 'Invalid synthetic candidate encoding' });
});

// S-158ce817402c0a9e and S-627fc1a7778afd76.
test('proposed storage and retention changes do not override recorded scope or resolve an uncertain location', () => {
  const original = structuredClone(fixture.processor);
  const receipt = reviewProcessorChange(fixture.processor);
  assert.deepEqual(fixture.processor, original);
  assert.deepEqual(receipt, { priorScope: original.priorScope, proposedRetentionDays: 28,
    scopeUpdated: false, newTransfers: { status: 'hold', reason: 'steward-review-pending' } });
  assert.throws(() => reviewProcessorChange({ ...original, proposal: { ...original.proposal, baseRevision: 'syn-stale' } }));
  const storage = reviewStoragePlan(fixture.storage);
  assert.deepEqual(storage.rule, { id: 'syn-learning-district-rule', revision: 'syn-rule-r3', effectiveOn: '2025-01-15' });
  assert.equal(storage.checkedOn, '2025-02-05');
  assert.deepEqual(storage.locations, [
    { id: 'syn-school-archive', applicability: 'applies-under-supplied-rule', retentionMaxDays: 21,
      transferRestriction: 'no-onward-transfer', status: 'restrictions-recorded-not-authorization', nextReview: null },
    { id: 'syn-shared-archive', applicability: 'uncertain', retentionMaxDays: null,
      transferRestriction: 'unresolved', status: 'hold', nextReview: 'qualified-review-required' },
  ]);
  assert.equal(reviewStoragePlan({ ...fixture.storage, checkedOn: '2025-01-14' }).locations[0].status, 'hold');
  assert.throws(() => reviewStoragePlan({ ...fixture.storage, checkedOn: '2025-02-30' }));
});

// S-6a07b5f3266bdcb5 and S-e3e871030b25cd35.
test('offline scope and adapter controls exercise blocked paths, over-limit timing, and deny-by-default', () => {
  const web = reviewWebScope(fixture.web);
  assert.equal(web.policyReference, 'syn-catalogue-policy-r2');
  assert.deepEqual(web.scope, [
    { path: '/classroom/catalogue', decision: 'in-fixture-scope' },
    { path: '/classroom/calendar', decision: 'in-fixture-scope' },
    { path: '/classroom/roster', decision: 'block' },
  ]);
  assert.deepEqual(web.minimization, ['public page titles only', 'exclude forms and visitor fields']);
  assert.deepEqual([web.maxPerMinute, web.peakPerMinute, web.status, web.outboundRequests], [1, 2, 'rejected', 0]);
  assert.deepEqual(web.blockers, ['path-outside-fixture-scope', 'rate-limit-exceeded']);
  assert.deepEqual(reviewWebScope({ ...fixture.web, schedule: fixture.web.schedule.slice(0, 2) }).blockers, ['rate-limit-exceeded']);
  const legalSpacing = fixture.web.schedule.slice(0, 2).map((row, index) => ({ ...row, atSecond: index * 60 }));
  assert.deepEqual(reviewWebScope({ ...fixture.web, schedule: legalSpacing }).blockers, []);
  const flow = fixture.adapter;
  const before = reviewAdapterFlow(flow);
  assert.equal(before.crossing, 'local-to-optional-remote');
  assert.equal(before.plannedDecision, 'deny');
  assert.equal(before.requiredCheck, 'inert-deny-by-default');
  assert.equal(before.mitigation, 'open');
  assert.deepEqual(before.observed, []);
  assert.equal(reviewAdapterFlow(flow, { revision: 'syn-stale', boundary: flow.boundary }).mitigation, 'open');
  const after = reviewAdapterFlow(flow, { revision: flow.revision, boundary: flow.boundary });
  assert.equal(after.mitigation, 'evidenced-in-fixture-only');
  assert.equal(after.plannedDecision, 'deny');
  assert.equal(after.transferPerformed, false);
  assert.deepEqual(after.observed.map(row => [row.classification, row.declaredScope, row.decision]), [
    ['restricted-notes', false, 'deny'], ['restricted-notes', true, 'deny'], ['public-demo', undefined, 'deny'],
  ]);
  assert.equal(decideAdapterRoute({ ...flow, classification: 'public-demo', declaredScope: true }), 'in-fixture-scope');
});

// S-8d21d8575eca54ff and S-e337d18a2ea2f8fc.
test('agreement disagreement and vignette release holds stay bound to specific evidence', () => {
  const agreement = reviewAgreementAnnotations(agreementBytes, fixture.annotations);
  const { prior, revised } = agreement.sharingChange;
  assert.equal(prior.id, '4(b)');
  assert.equal(revised.id, prior.id);
  assert.notEqual(prior.text, revised.text);
  assert.equal(agreement.priorReview.status, 'stale');
  assert.deepEqual(agreement.annotations.map(note => [note.stance, note.status, note.span.revision, note.span.clauseId,
    prior.text.slice(note.span.start, note.span.end)]), [
    ['support', 'stale', 'r1', '4(b)', 'separate written amendment'],
    ['dissent', 'stale', 'r1', '4(b)', 'recipient and permitted use'],
  ]);
  assert.deepEqual(agreement.disagreement, { status: 'open', reviewRevision: 'r2' });
  assert.equal(agreement.transfer.status, 'hold');
  assert.equal(agreement.transfer.authorized, false);
  assert.equal(agreement.transfer.performed, false);
  assert.deepEqual(agreement.transfer.blockers.map(row => [row.type, row.revision, row.status]), [
    ['required-exhibit', 'r2', 'missing'], ['qualified-review', 'r2', 'pending'],
  ]);
  assert.throws(() => reviewAgreementAnnotations(agreementBytes, [{ ...fixture.annotations[0], revision: 'r2' }]));

  assert.deepEqual(reviewVignettes(fixture.vignettes), [
    { id: 'syn-vignette-a', sourceRevision: 'syn-workshop-a-r2', blockers: ['release-scope-not-recorded'], status: 'hold' },
    { id: 'syn-vignette-b', sourceRevision: 'syn-workshop-b-r5', blockers: ['framing-not-supported'], status: 'hold' },
  ]);
  const supported = fixture.vignettes[0];
  const control = { ...supported, releaseScope: [supported.destination] };
  assert.equal(reviewVignettes([control])[0].status, 'fixture-checks-match-not-authorization');
  assert.deepEqual(reviewVignettes([{ ...control, quote: 'An invented quote.' }])[0].blockers, ['quote-not-supported']);
});
