import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkGovernanceFixture } from '../../skills/research-ethics-and-data-governance/scripts/check-study-governance-metadata.mjs';
import { checkHeldDatasetUse } from '../../skills/research-ethics-and-data-governance/scripts/check-held-dataset-use-authorization.mjs';

const assets = new URL('../../skills/research-ethics-and-data-governance/assets/', import.meta.url);
const fixture = readFileSync(new URL('study-governance-metadata.md', assets));
const receipt = checkGovernanceFixture(fixture);

// S-affa63a346cd7b73: all four AI criteria, with shared provisions but no shared operator evidence.
test('AI triage preserves supplied dates and separates deployment roles and evidence', () => {
  const [prototype, district, library, unassigned] = receipt.ai;
  assert.equal(prototype.mode, 'research-only');
  for (const row of [district, library, unassigned]) {
    assert.equal(row.mode, 'deployment');
    assert.equal(row.model, prototype.model);
    assert.equal(row.obligationsDisposition, 'unresolved');
    assert.equal(row.reviewOwner, 'counsel');
    assert.deepEqual(row.suppliedProvisions, [{ id: 'training-policy-7',
      source: 'fictional training policy §7 rev. 2', date: '2026-04-10',
      obligation: 'Document who operates the proposed classroom service and who would use it.' }]);
  }
  assert.deepEqual([district.operator, district.evidence, district.missingFacts],
    ['district-office', ['district-plan-v2'], ['actorRole', 'users']]);
  assert.deepEqual([library.operator, library.evidence, library.missingFacts],
    ['library-office', ['library-plan-v1'], []]);
  assert.deepEqual(unassigned.missingFacts, ['operator', 'actorRole']);
  assert.equal(unassigned.actorRole, null);
  assert.deepEqual(prototype.evidence, ['prototype-notes-v1']);
  assert.equal(prototype.reviewOwner, 'counsel');
  assert.deepEqual(prototype.suppliedProvisions, district.suppliedProvisions);
});

// S-b079dae4f1be0d88
test('frozen observations preserve filters, obscuration and licenses without exposing restricted media', () => {
  const result = receipt.observations;
  assert.equal(result.export, 'toy-observation-export-v2');
  assert.deepEqual(result.filters, { region: 'practice-grid', start: '2026-04-01',
    end: '2026-04-30', quality: 'research-grade' });
  assert.deepEqual(result.records, [
    { id: 'card-a', quality: 'research-grade', license: 'toy-open-record', selected: true,
      location: { visibility: 'obscured', region: 'practice-grid' },
      photo: { disposition: 'omitted', license: 'toy-no-redistribution' } },
    { id: 'card-b', quality: 'casual', license: 'toy-open-record', selected: false,
      location: { visibility: 'open', region: 'practice-grid' }, photo: null },
  ]);
  assert.doesNotMatch(JSON.stringify(receipt), /restricted-photo-a|coordinates/);
  assert.match(result.reportingEffort, /Incomplete voluntary reporting/);
  assert.equal(result.speciesAbsence, 'not-inferred');
});

// S-99ced378eb7f13f3
test('administrative welfare review flags both missing items and issues no approval', () => {
  assert.deepEqual(receipt.welfare.findings, [{ field: 'alternativesRationale', status: 'open' },
    { field: 'welfareReviewer', status: 'open' }]);
  assert.equal(receipt.welfare.approval, 'not-issued');
  assert.equal(receipt.authority, 'none-conferred');
});

// S-e9cf8deae37553c8: new cross-project register plus the existing revocation replay.
test('shared dataset resolves one owner but keeps project-specific control dispositions', () => {
  const [finding] = receipt.datasetImpact.findings;
  assert.deepEqual([finding.datasetId, finding.revision, finding.owner, finding.severity, finding.status],
    ['toy-lesson-index', 'v2', 'curriculum-steward', 'high', 'open']);
  assert.deepEqual(finding.dependentRuns, [
    { id: 'exercise-a-plan', project: 'exercise-a', disposition: 'blocked' },
    { id: 'exercise-b-plan', project: 'exercise-b', disposition: 'control-evidence-recorded' },
  ]);
  assert.deepEqual(receipt.datasetImpact.runs.map(run => run.inputs[0].controlIds),
    [['index-scope-a'], ['index-scope-b']]);
});

test('existing revocation replay blocks only the affected run and its claims', () => {
  const held = readFileSync(new URL('held-dataset-use-authorization.md', assets));
  const baseline = checkHeldDatasetUse(held, 'cleared');
  const revoked = checkHeldDatasetUse(held, 'revoked');
  const [solo, combined] = revoked.runs;
  assert.equal(baseline.status, 'declared-scope-match');
  assert.equal(revoked.status, 'blocked');
  assert.deepEqual(solo, baseline.runs[0]);
  assert.deepEqual(revoked.verifiedDatasets, baseline.verifiedDatasets);
  assert.equal(combined.runId, 'combined-plan');
  assert.equal(combined.status, 'blocked');
  assert.equal(combined.blockers.length, 1);
  assert.equal(combined.blockers[0].ownerId, 'owner-slate');
  assert.equal(combined.blockers[0].reason, 'license-revoked');
  assert.deepEqual(combined.claims, [{ claimId: 'combined-claim-a', status: 'blocked' },
    { claimId: 'combined-claim-b', status: 'blocked' }]);
});

// S-ee4b23c1c26671b6
test('failed and inconclusive tests retain rule evidence and open residual risk', () => {
  const [access, pilot] = receipt.risks;
  assert.equal(access.recipientListDisposition, 'approved-in-fixture');
  assert.equal(access.rule, 'training-access-rule-v1#independent-review');
  assert.deepEqual(access.test, { evidence: 'toy-access-review-v2', result: 'failed' });
  assert.equal(access.reviewOwner, 'access-steward');
  assert.deepEqual(pilot.test, { evidence: 'toy-pilot-notes-v1', result: 'inconclusive' });
  assert.equal(pilot.reviewOwner, 'exercise-coordinator');
  assert.equal(pilot.retestTrigger, 'Repeat pilot when the rubric revision is frozen');
  for (const row of [access, pilot]) {
    assert.equal(row.residualRisk, 'open');
    assert.equal(row.mitigation, 'not-disposed');
  }
});

test('fixture pin rejects changed review evidence', () => {
  const changed = Buffer.from(fixture.toString('utf8').replace('district-plan-v2', 'district-plan-v3'));
  assert.throws(() => checkGovernanceFixture(changed), /Fixture SHA-256 mismatch/);
});
