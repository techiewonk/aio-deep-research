import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { boardIssueReceipt, cohortCloseout } from '../../skills/research-pilot-readiness/scripts/check-cohort-closeout-and-board-evidence.mjs';

const owner = new URL('../../skills/research-pilot-readiness/', import.meta.url);
const asset = name => JSON.parse(readFileSync(new URL(`assets/${name}.md`, owner), 'utf8')
  .match(/```json\r?\n([\s\S]*?)\r?\n```/)[1]);
const fixture = asset('interface-adoption-cohort-instrument-packet');
const sha = text => createHash('sha256').update(text).digest('hex');
const deltaPath = fileURLToPath(new URL('scripts/check-interface-observation-revision-delta.mjs', owner));

function side({ buildId, reportId, scannerId, scannerRevision, scopeId }, observations) {
  const identity = { buildId, reportId, scannerId, scannerRevision, scopeId };
  const reportJson = JSON.stringify({ ...identity, observations });
  return { pin: { ...identity, sha256: sha(reportJson) }, reportJson };
}

function replay(record) {
  return spawnSync(process.execPath, [deltaPath], { input: JSON.stringify(record), encoding: 'utf8', timeout: 10_000 });
}

// One shared packet fixture, exercised separately by evidence-handling behavior.
test('pilot interface record replay keeps synthetic scanner evidence separate from untested methods', () => {
  const { baselineBuild, currentBuild, scannerId, scannerRevision, scopeId, records,
    devices, browserAt, manualRetest, browserAutomation, deviceResults, atResults } = fixture.interface;
  const identity = { scannerId, scannerRevision, scopeId };
  const baseline = side({ ...identity, buildId: baselineBuild, reportId: 'baseline-report' }, records.slice(0, 2));
  const current = side({ ...identity, buildId: currentBuild, reportId: 'current-report' }, [records[0], records[2]]);
  const envelope = { schemaVersion: 1, baseline, current };
  const run = replay(envelope);
  assert.equal(run.status, 0, run.stderr);
  const receipt = JSON.parse(run.stdout);
  assert.equal(receipt.comparison, 'compared');
  assert.deepEqual(receipt.current.pin, current.pin);
  assert.deepEqual(Object.fromEntries(receipt.observations.map(row => [(row.current ?? row.baseline).id, row.status])), {
    'consent-copy': 'newly-observed', 'continue-name': 'persistent', 'save-status': 'no-longer-observed',
  });
  assert.equal(receipt.observations.find(row => row.current?.id === 'continue-name').current.observed, 'Back');
  assert.equal(receipt.observations.find(row => row.current?.id === 'consent-copy').current.locale, 'fr');
  const missing = replay({ ...envelope, current: { ...current, reportJson: null } });
  assert.equal(missing.status, 0, missing.stderr);
  const unknown = JSON.parse(missing.stdout);
  assert.equal(unknown.comparison, 'unknown');
  assert.deepEqual(unknown.observations.map(row => row.status), ['unknown', 'unknown']);
  const changedBytes = replay({ ...envelope, current: { ...current, reportJson: `${current.reportJson} ` } });
  assert.equal(changedBytes.status, 1, changedBytes.stderr);
  assert.match(changedBytes.stderr, /report bytes do not match the pin/);
  assert.equal(devices.length, 2);
  assert.equal(browserAt.length, 2);
  assert.deepEqual({ manualRetest, browserAutomation, deviceResults, atResults },
    { manualRetest: null, browserAutomation: null, deviceResults: [], atResults: [] });
});

test('practice adoption keeps a successful local retest bounded and requires a disjoint holdout', () => {
  const { anomaly, comparison, localRetest, useScope, independentEvidence } = fixture.adoption;
  assert.match(fixture.adoption.change, /switched to condensed headers/);
  assert.equal(localRetest.site, anomaly.site);
  assert.notEqual(localRetest.locator, anomaly.locator);
  assert.deepEqual([anomaly.missingHeaders, localRetest.missingHeaders], [2, 0]);
  assert.notEqual(comparison.site, anomaly.site);
  assert.deepEqual([comparison.changed, comparison.missingHeaders], [false, 0]);
  assert.equal(independentEvidence, null);
  assert.equal(useScope, `${localRetest.site} only`);
  const { minutes: [before, after], omissions: [baseline, candidate], scope, holdout, subgroup } =
    asset('adoption-replication-and-holdout-exercises').adoptionChallengeA;
  assert.ok(after < before && candidate > baseline);
  assert.equal(scope, 'at most a bounded trial');
  assert.deepEqual(holdout, { subgroup, required: true, status: 'not run' });
});

test('cohort closeout derives extend, retaining attrition, coverage, and deduplicated triage without acting', () => {
  const r = cohortCloseout(fixture.cohort);
  assert.deepEqual([r.recruited, r.retained, r.losses.length], [12, 8, 4]);
  assert.deepEqual(r.losses.map(row => row.locator), ['roster-p09', 'roster-p10', 'roster-p11', 'roster-p12']);
  assert.deepEqual(r.gates.map(({ id, actual, bound, limit, pass }) => [id, actual, bound, limit, pass]), [
    ['retention', 8, 'minimum', 10, false], ['attrition', 4, 'maximum', 2, false],
    ['role:reviewer', 8, 'minimum', 1, true], ['role:auditor', 0, 'minimum', 1, false],
    ['open-blockers', 2, 'maximum', 0, false],
  ]);
  assert.deepEqual(r.failedGates, ['retention', 'attrition', 'role:auditor', 'open-blockers']);
  assert.deepEqual(r.issues.map(row => [row.issue, row.reports.length]), [['missing-index', 2], ['unreadable-label', 1]]);
  assert.deepEqual(r.issues[0].reports.map(row => row.recordedOn), ['2031-03-01', '2031-03-02']);
  assert.equal(r.recommendation, 'extend');
  assert.deepEqual(r.graduation, { status: 'pending-scoped-human-approval', revision: fixture.cohort.revision });
  assert.deepEqual(r.notice, { owner: 'fictional-cohort-steward', status: 'pending-scoped-human-approval',
    revision: fixture.cohort.revision, sent: false });
  const amended = cohortCloseout({ ...fixture.cohort,
    thresholds: { minRetained: 8, maxLosses: 4, minRoles: { reviewer: 1 }, maxBlockers: 2 } });
  assert.deepEqual(amended.failedGates, []);
  assert.equal(amended.recommendation, 'review-only');
  assert.deepEqual(amended.graduation, r.graduation);
});

test('board metadata links one issue and layout revision without treating a proposal as a measurement', () => {
  assert.deepEqual(boardIssueReceipt(fixture.board), {
    revision: 'class-display-r1', issueId: 'overlapping-label', locationId: 'grid-b2',
    measurement: { id: 'label-clearance', status: 'untested' }, compliance: 'not-assessed',
  });
  assert.throws(() => boardIssueReceipt({ ...fixture.board, layout: { ...fixture.board.layout, revision: 'class-display-r2' } }),
    /pinned synthetic issue/);
});
