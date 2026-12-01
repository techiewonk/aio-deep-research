import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { evaluateGate } from '../../skills/research-pilot-readiness/scripts/check-evidence-linked-pilot-transition.mjs';
import { reviewExclusion, reviewPolicy, rateDimensions, prioritizeIssues } from '../../skills/research-pilot-readiness/scripts/check-pinned-readiness-review.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const pin = record => {
  const json = JSON.stringify(record);
  return Object.freeze({ json, sha256: sha256(json) });
};

// One fictional reading-room pilot, no runtime access to a catalog or a study.
const table = pin({ revision: 'inventory-v1', rows: [{ id: 'sheet-a', included: true }, { id: 'sheet-b', included: true }] });
const notes = pin({ revision: 'notes-v1', tableRevision: 'inventory-v1', rows: [
  { id: 'note-a', recordId: 'sheet-a', exclude: false, reason: 'First edition is in scope.' },
  { id: 'note-b', recordId: 'sheet-b', exclude: true, reason: 'Second edition is outside the fixture scope.' },
] });
const criteria = pin({ revision: 'rules-v2', effectMin: 5, errorMax: 2, maxIntervalWidth: 10 });
const gain = { id: 'gain', unit: 'percentage-point', value: 8, interval: [-4, 20] };
const error = { id: 'error', unit: 'percent', value: 3 };
const policy = (metrics, overrides = {}) => pin({ revision: 'result-v3', criteriaRevision: 'rules-v2',
  criteriaSha256: criteria.sha256, metrics, ...overrides });
const rubric = pin({ revision: 'anchors-v1', dimensions: [
  { id: 'access', anchors: ['Revisioned access record for the toy cabinet', 'Recorded successful fixture read'] },
  { id: 'coverage', anchors: ['Held inventory manifest', 'Every fixture item is listed', 'Every entry has a location'] },
] });
const issueRecord = {
  revision: 'task-replay-v1', task: 'Find where to leave a reading kit after hours.',
  observations: [
    { id: 'obs-overview', step: 'overview', detail: 'The toy trace reopens the overview once, then continues.', recoverable: true },
    { id: 'obs-location', step: 'location', detail: 'The toy trace ends without the after-hours return location.', recoverable: false },
  ],
  retest: { observationId: 'obs-location', change: 'Label the return location by its opening hours.',
    expected: 'Find the correct location unaided with the same goal; report any help or abandonment separately.' },
};

test('preview cites contradictory source, accepts only a supported detached correction and preserves exact bytes on rejection', () => {
  const request = { baseSha256: table.sha256, proposed: { recordId: 'sheet-a', noteId: 'note-a' },
    correction: { recordId: 'sheet-b', noteId: 'note-b' } };
  const result = reviewExclusion(table, notes, request);
  assert.deepEqual(result.suggestion, { recordId: 'sheet-a', before: true, after: false,
    tableLocator: 'inventory-v1#/rows/0/included', source: { locator: 'notes-v1#/rows/0', sha256: notes.sha256,
      supportsExclusion: false, reason: 'First edition is in scope.' } });
  assert.equal(result.preview.diff.source.locator, 'notes-v1#/rows/1');
  assert.deepEqual(JSON.parse(result.preview.json).rows, [{ id: 'sheet-a', included: true }, { id: 'sheet-b', included: false }]);
  assert.equal(result.preview.sha256, sha256(result.preview.json));
  assert.notEqual(result.preview.sha256, table.sha256);
  assert.deepEqual(result.rejection, { json: table.json, sha256: table.sha256, retainedPreview: null });
  assert.equal(sha256(table.json), table.sha256);
  assert.equal(reviewExclusion(table, notes, { ...request, correction: null }).preview, null);
  assert.throws(() => reviewExclusion(table, notes, { ...request, correction: request.proposed }), /correction lacks/);
  assert.throws(() => reviewExclusion(table, notes, { ...request, proposed: { recordId: 'sheet-a', noteId: 'note-b' } }), /different/);
  assert.throws(() => reviewExclusion(table, notes, { ...request, baseSha256: notes.sha256 }), /stale/);
});

test('revisioned policy preserves a passing effect and wide uncertainty on veto, and cannot pass a missing metric', () => {
  const source = policy([gain, error]);
  const veto = reviewPolicy(criteria, source);
  assert.equal(veto.status, 'not-ready');
  assert.equal(veto.decision, 'no-adopt');
  assert.deepEqual(veto.reasons, ['hard-quality-constraint-failed', 'wide-uncertainty']);
  assert.deepEqual(veto.gain, { ...gain, status: 'pass', locator: 'result-v3#/metrics/0' });
  assert.deepEqual(veto.quality, { ...error, status: 'fail', locator: 'result-v3#/metrics/1' });
  assert.equal(veto.intervalWidth, 24);
  assert.deepEqual([veto.criteriaSha256, veto.policySha256], [criteria.sha256, source.sha256]);
  const preciseGain = { ...gain, interval: [6, 10] };
  const missing = reviewPolicy(criteria, policy([preciseGain]));
  assert.equal(missing.status, 'indeterminate');
  assert.deepEqual(missing.quality, { id: 'error', status: 'missing', locator: null });
  assert.equal(reviewPolicy(criteria, policy([preciseGain, { ...error, value: 2 }])).status, 'fixture-ready');
  assert.throws(() => reviewPolicy(criteria, policy([gain], { criteriaRevision: 'rules-v1' })), /stale/);
  assert.throws(() => reviewPolicy(criteria, { ...source, sha256: criteria.sha256 }), /pin/);
  assert.throws(() => reviewPolicy(criteria, policy([gain, gain])), /repeated/);
});

test('unknown access stays unrated; later coverage anchors do not bypass missing earlier anchors', () => {
  const record = pin({ revision: 'coverage-v1', rubricSha256: rubric.sha256, dimensions: [{ id: 'coverage', met: [true, false, true] }] });
  assert.deepEqual(rateDimensions(rubric, record), [
    { id: 'access', rating: 'unknown', locator: null,
      unmet: ['Revisioned access record for the toy cabinet', 'Recorded successful fixture read'],
      reassessWhen: 'Supply evidence for: Revisioned access record for the toy cabinet' },
    { id: 'coverage', rating: 1, locator: 'coverage-v1#/dimensions/0',
      unmet: ['Every fixture item is listed', 'Every entry has a location'], reassessWhen: 'Supply evidence for: Every fixture item is listed' },
  ]);
});

test('reuse the stage gate for its four dispositions and cumulative allowance', () => {
  const doc = readFileSync(new URL('../../skills/research-pilot-readiness/assets/pilot-gate-triage-lookup-and-usability-exercises.md', import.meta.url), 'utf8');
  const records = new Map([...doc.matchAll(/^```json\r?\n([^\r\n]+)\r?\n```$/gm)].map(([, json]) => [JSON.parse(json).id, json]));
  const plan = JSON.parse(records.get('toy:gate-plan@1'));
  const runs = ['floor', 'repair', 'missing', 'edge', 'spent'].map(id => evaluateGate(plan, records.get(`toy:${id}@1`), 1));
  assert.deepEqual(runs.map(run => [run.status, run.advancementAllowed]), [
    ['disqualified', false], ['repairable', false], ['insufficient', false], ['pass', true], ['disqualified', false],
  ]);
  assert.equal(new Set(runs.slice(0, 4).map(run => run.nextAction)).size, 4);
  assert.ok(runs.every(run => !run.liveWorkAuthorized));
  assert.deepEqual(runs[4].blockers, ['compute']);
  assert.equal(runs[4].checks.find(check => check.id === 'compute').compared, 13);
});

test('the two fictional issues retain distinct observation IDs and the blocker drives an unperformed retest', () => {
  const report = prioritizeIssues(pin(issueRecord));
  assert.deepEqual(report.issues.map(issue => [issue.id, issue.step, issue.locator]), [
    ['obs-location', 'location', 'task-replay-v1#/observations/1'],
    ['obs-overview', 'overview', 'task-replay-v1#/observations/0'],
  ]);
  assert.equal(report.priority, 'obs-location');
  assert.deepEqual(report.retest, { ...issueRecord.retest, task: issueRecord.task, state: 'not-run' });
  assert.throws(() => prioritizeIssues(pin({ ...issueRecord, retest: { ...issueRecord.retest, observationId: 'obs-overview' } })), /blocking/);
});
