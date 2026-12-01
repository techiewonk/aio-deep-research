import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { reviewReportingDeadline, reviewAccessBoundary } from '../../../skills/research-ethics-and-data-governance/scripts/check-held-governance-evidence.mjs';

const prior = Object.freeze({ revision: 'syn-r1', text: 'Synthetic policy\nSubmit the incident report within 30 days.\n' });
const revised = Object.freeze({ revision: 'syn-r2', text: 'Synthetic policy\nSubmit the incident report within 7 days.\n' });
const control = Object.freeze({ id: 'syn-control', mappedTo: Object.freeze({ revision: 'syn-r1', start: 17, end: 59 }) });

test('deadline review: flag the old control and trace the replacement and action to exact text', () => {
  const { replacement, staleMappings, actions } = reviewReportingDeadline(prior, revised, control);
  assert.equal(staleMappings.length, 1);
  assert.equal(staleMappings[0].controlId, 'syn-control');
  assert.equal(staleMappings[0].status, 'stale');
  assert.equal(staleMappings[0].mappedTo.revision, prior.revision);
  assert.equal(staleMappings[0].mappedTo.text, prior.text.slice(control.mappedTo.start, control.mappedTo.end));
  assert.equal(replacement.deadlineDays, 7);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].status, 'open');
  assert.deepEqual(actions[0].requirement, replacement.span);
  assert.equal(revised.text.slice(replacement.span.start, replacement.span.end), replacement.span.text);
});

test('deadline receipt: both exact revision spans and one open, uncertified action', () => {
  const r = reviewReportingDeadline(prior, revised, control);
  const oldSpan = { revision: 'syn-r1', start: 17, end: 59, text: 'Submit the incident report within 30 days.' };
  const newSpan = { revision: 'syn-r2', start: 17, end: 58, text: 'Submit the incident report within 7 days.' };
  assert.deepEqual(r, {
    superseded: { deadlineDays: 30, span: oldSpan }, replacement: { deadlineDays: 7, span: newSpan },
    staleMappings: [{ controlId: 'syn-control', status: 'stale', mappedTo: oldSpan }],
    actions: [{ controlId: 'syn-control', status: 'open', type: 'review-control-mapping', requirement: newSpan }],
    complianceCertified: false,
  });
});

test('deadline review rejects no deadline change, same revision, extra edits and an unrelated mapping', () => {
  assert.throws(() => reviewReportingDeadline(prior, { ...revised, text: prior.text }, control), /No reporting deadline change/);
  assert.throws(() => reviewReportingDeadline(prior, { ...revised, revision: prior.revision }, control), /distinct policy revisions/);
  assert.throws(() => reviewReportingDeadline(prior, { ...revised, text: `${revised.text}Extra clause.\n` }, control), /one synthetic reporting clause/);
  assert.throws(() => reviewReportingDeadline(prior, { ...revised, text: revised.text.replace('incident', 'progress') }, control), /one synthetic reporting clause/);
  assert.throws(() => reviewReportingDeadline(prior, { ...revised, text: revised.text.trimEnd() }, control), /only the reporting deadline/);
  assert.throws(() => reviewReportingDeadline(prior, { ...revised, revision: 'live-revision' }, control), /Invalid synthetic policy revision/);
  for (const mappedTo of [{ ...control.mappedTo, revision: 'syn-r2' }, { ...control.mappedTo, end: 58 }]) {
    assert.throws(() => reviewReportingDeadline(prior, revised, { ...control, mappedTo }), /exact superseded clause/);
  }
});

const encode = value => Buffer.from(`${JSON.stringify(value)}\n`);
const policy = {
  version: 1, exportId: 'syn-export', datasetId: 'syn-set', classification: 'restricted',
  grants: [{ grantId: 'syn-public-storage', kind: 'direct', principal: 'public' },
    { grantId: 'syn-inherited-storage', kind: 'inherited', parentId: 'syn-parent' }],
};
const exportBytes = encode(policy);
const fixtureApproval = Object.freeze({
  exportId: 'syn-export', sha256: 'ddc5a1e9dca126293ef738bf12ab03ee1b5cb2725533128af405062854236310',
});
const pin = bytes => ({ ...fixtureApproval, sha256: createHash('sha256').update(bytes).digest('hex') });

test('access review: pinned synthetic storage findings stay separate without credentials or remote requests', () => {
  const r = reviewAccessBoundary(exportBytes, fixtureApproval);
  assert.equal(r.exportSha256, fixtureApproval.sha256);
  assert.deepEqual(r.findings.map(({ grantId, status }) => [grantId, status]), [
    ['syn-public-storage', 'exposed'], ['syn-inherited-storage', 'unknown'],
  ]);
  assert.equal(r.credentialsUsed, false);
  assert.equal(r.networkAccessed, false);
});

test('access receipt: the restricted dataset receipt cites explicit public and missing-parent evidence, no policy change', () => {
  const bytes = Buffer.from(exportBytes);
  assert.deepEqual(reviewAccessBoundary(bytes, fixtureApproval), {
    evidenceScope: 'synthetic-export-only', exportId: 'syn-export', exportSha256: fixtureApproval.sha256,
    datasetId: 'syn-set', classification: 'restricted',
    findings: [
      { grantId: 'syn-public-storage', status: 'exposed', reason: 'explicit-public-grant' },
      { grantId: 'syn-inherited-storage', status: 'unknown', reason: 'parent-policy-not-exported', parentId: 'syn-parent' },
    ],
    credentialsUsed: false, networkAccessed: false, policyChanged: false, liveStateVerified: false,
  });
  assert.deepEqual(bytes, exportBytes);
});

test('access review rejects missing, tampered and misbound fixture approvals', () => {
  assert.throws(() => reviewAccessBoundary(exportBytes), /pinned synthetic export/);
  assert.throws(() => reviewAccessBoundary(exportBytes.subarray(0, -1), fixtureApproval), /pinned synthetic export/);
  assert.throws(() => reviewAccessBoundary(exportBytes, { ...fixtureApproval, exportId: 'syn-other' }), /invalid synthetic restricted export/i);
});

test('access review rejects ambiguous and out-of-scope rows even when pinned', () => {
  const [direct, inherited] = policy.grants;
  for (const grants of [[{ ...direct, principal: 'someone' }], [{ ...inherited, principal: 'public' }], [direct, direct]]) {
    const bytes = encode({ ...policy, grants });
    assert.throws(() => reviewAccessBoundary(bytes, pin(bytes)), /invalid synthetic grant row/i);
  }
  const extraField = encode({ ...policy, credentials: 'syn-not-a-credential' });
  const duplicateKey = Buffer.from(exportBytes.toString().replace('"version":1', '"version":1,"version":1'));
  for (const bytes of [extraField, duplicateKey]) {
    assert.throws(() => reviewAccessBoundary(bytes, pin(bytes)), /invalid synthetic restricted export/i);
  }
});

test('access review rejects pinned data outside the v1 restricted export and byte bounds', () => {
  for (const value of [
    { ...policy, version: 2 },
    { ...policy, classification: 'public' },
    { ...policy, parents: [] },
    { ...policy, grants: [] },
    { ...policy, grants: Array(17).fill(policy.grants[0]) },
  ]) {
    const bytes = encode(value);
    assert.throws(() => reviewAccessBoundary(bytes, pin(bytes)), /Invalid synthetic restricted export/);
  }
  for (const bytes of [Buffer.alloc(0), Buffer.alloc(8193)]) {
    assert.throws(() => reviewAccessBoundary(bytes, pin(bytes)), /Expected pinned synthetic export bytes/);
  }
});
