import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  collectionGate, mappingReceipt, reconcileTelemetry, regionReceipts, stageBatches,
} from '../../../skills/research-study-data-collection/scripts/check-telemetry-intake-and-collection-gates.mjs';

const pinned = { revision: 'event-r2', owner: 'fixture-instrument-steward',
  triggers: { start: 'open-form', complete: 'commit-form' }, obsolete: { begin: 'start' } };
const event = (id, session, key, at) => ({ id, session, key, at, revision: pinned.revision });

test('authorized telemetry: reconcile a biased legacy metric against the fixture cohort and funnel', () => {
  const sessions = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, consentAt: 2 }));
  const events = [
    event('a-complete', 'a', 'complete', 8), // arrives before start, but occurred later
    event('b-premature', 'b', 'complete', 3),
    event('a-start', 'a', 'start', 4),
    event('a-repeat', 'a', 'start', 5),
    event('b-start', 'b', 'start', 7),
    { ...event('discard-this-id', 'c', 'start', 1), payload: 'discard-this-payload' },
    event('d-renamed', 'd', 'begin', 4),
  ];
  // Reconstruct the old starts metric, which grouped by session but failed to gate consent.
  const legacyStarted = new Set(events.filter(row => row.key === 'start').map(row => row.session)).size;
  assert.equal(legacyStarted, 3);
  const result = reconcileTelemetry({ pinned, candidate: pinned, sessions,
    expected: ['a', 'b', 'd', 'e'].map(session => ({ session, key: 'start' })), events });
  assert.deepEqual(result, {
    schemaRevision: 'event-r2', schemaOwner: 'fixture-instrument-steward', triggerDrift: [],
    cohort: 5, started: 2, completed: 1, completionRate: 0.5, eligibleCount: 3,
    exclusions: { authorization: 1, 'obsolete-key': 1, 'completion-without-prior-start': 1, 'repeated-start': 1 },
    emissionGaps: [{ session: 'd', key: 'start', reason: 'obsolete-key' },
      { session: 'e', key: 'start', reason: 'missing-emission' }],
  });
  assert.equal(legacyStarted - result.started, result.exclusions.authorization);
  assert.doesNotMatch(JSON.stringify(result), /discard-this/);
});

test('authorized telemetry: reject an early event without consuming its retry key', () => {
  const good = event('shared-key', 'a', 'start', 5);
  const result = reconcileTelemetry({ pinned, candidate: pinned, sessions: [{ id: 'a', consentAt: 4 }],
    expected: [{ session: 'a', key: 'start' }],
    events: [{ ...good, at: 3, payload: 'never-retain-this' }, good, { ...good }] });
  assert.equal(result.eligibleCount, 1);
  assert.equal(result.started, 1);
  assert.deepEqual(result.exclusions, { authorization: 1, 'duplicate-id': 1 });
  assert.deepEqual(result.emissionGaps, []);
  assert.doesNotMatch(JSON.stringify(result), /never-retain-this|shared-key/);
});

test('authorized telemetry: same-revision trigger drift and duplicate IDs reconcile independently', () => {
  const candidate = { ...pinned, triggers: { ...pinned.triggers, complete: 'preview-form' } };
  const start = event('start-id', 'a', 'start', 3);
  const result = reconcileTelemetry({ pinned, candidate, sessions: [{ id: 'a', consentAt: 2 }],
    expected: [{ session: 'a', key: 'complete' }], events: [start, { ...start }, event('finish-id', 'a', 'complete', 4)] });
  assert.deepEqual(result.triggerDrift, ['complete']);
  assert.deepEqual(result.exclusions, { 'duplicate-id': 1, 'trigger-drift': 1 });
  assert.equal(result.schemaOwner, 'fixture-instrument-steward');
  assert.equal(result.eligibleCount, 1);
  assert.equal(result.completed, 0);
  assert.deepEqual(result.emissionGaps, [{ session: 'a', key: 'complete', reason: 'trigger-drift' }]);
});

test('mapping ledger: isolate term and repeat-grain defects without printing visit values', () => {
  const valid = { id: 'control', form: 'check-in', sourceField: 'toy-response', targetField: 'toy-code',
    sourceGrain: 'visit-repeat', targetGrain: 'visit-repeat',
    sourceTerms: ['blue', 'green'], targetTerms: ['b', 'g'], crosswalk: { blue: 'b', green: 'g' } };
  const ledger = { revision: 'map-r1', entries: [valid,
    { ...valid, id: 'term-gap', crosswalk: { blue: 'b' } },
    { ...valid, id: 'grain-gap', sourceGrain: 'visit', targetGrain: 'visit' }] };
  const visits = [{ form: 'check-in', repeat: 1, response: 'hidden-alpha' },
    { form: 'check-in', repeat: 2, response: 'hidden-beta' }];
  const result = mappingReceipt(ledger, visits);
  assert.deepEqual(result, { revision: 'map-r1', mappings: [
    { mappingId: 'control', status: 'ready-for-local-review', reasons: [] },
    { mappingId: 'term-gap', status: 'blocked', reasons: ['missing-controlled-term-crosswalk'] },
    { mappingId: 'grain-gap', status: 'blocked', reasons: ['repeat-event-grain-mismatch'] },
  ] });
  assert.doesNotMatch(JSON.stringify(result), /hidden-|compliance|conformance/i);
});

test('region measurements: pin the source image revision, plane and scale before computing area', () => {
  const image = { revision: 'image-r2', scale: 2, unit: 'tile',
    planes: { 'plane-0': { width: 3, height: 2, pixels: [1, 0, 1, 0, 1, 0] } } };
  const base = { id: 'region-a', imageRevision: 'image-r2', plane: 'plane-0', scale: 2, unit: 'tile',
    x: 1, y: 0, width: 2, height: 2 };
  const withoutPlane = { ...base, id: 'region-b', plane: undefined };
  assert.deepEqual(regionReceipts(image, [{ ...base, scale: 1 }, withoutPlane]), [
    { regionId: 'region-a', reasons: ['pixel-scale-mismatch'], status: 'blocked' },
    { regionId: 'region-b', reasons: ['missing-source-plane'], status: 'blocked' },
  ]);
  assert.deepEqual(regionReceipts(image, [base, withoutPlane]), [
    { regionId: 'region-a', reasons: [], status: 'measured', imageRevision: 'image-r2',
      plane: 'plane-0', area: 16, unit: 'tile^2' },
    { regionId: 'region-b', reasons: ['missing-source-plane'], status: 'blocked' },
  ]);
});

test('batch intake: resume a verified prefix and quarantine either consent-field or scope drift', () => {
  const contract = { revision: 'survey-r1', scope: 'archive-review', consentField: 'consent' };
  const first = { ...contract, id: 'batch-a', rows: [{ id: 'row-a', score: 8, consent: true }] };
  const second = { ...contract, id: 'batch-b', rows: [{ id: 'row-b', score: 7, consent: true }] };
  const firstReceipt = stageBatches(contract, [first]);
  const sha = record => createHash('sha256').update(JSON.stringify(record)).digest('hex');
  const firstDigest = sha([sha(['survey-r1', 'archive-review', 'consent']), 'batch-a', [['row-a', 8, true]]]);
  assert.deepEqual(firstReceipt, { status: 'staged', acceptedDigest: firstDigest,
    acceptedBatches: 1, acceptedRows: 1, newlyAcceptedBatches: 1, quarantined: [] });
  // Simulated interruption: only the prefix receipt crosses into the next call.
  const checkpoint = { acceptedBatches: firstReceipt.acceptedBatches, acceptedDigest: firstReceipt.acceptedDigest };
  for (const [mutation, reason] of [
    [{ consentField: 'allow', rows: [{ id: 'row-b', score: 7, allow: true }] }, 'consent-field-changed'],
    [{ scope: 'new-wave' }, 'scope-changed'],
    [{ rows: [{ ...first.rows[0] }] }, 'duplicate-row-id'],
  ]) {
    assert.deepEqual(stageBatches(contract, [first, { ...second, ...mutation }], checkpoint), {
      status: 'quarantined', acceptedDigest: firstDigest, acceptedBatches: 1, acceptedRows: 1,
      newlyAcceptedBatches: 0, quarantined: [{ position: 2, reason }],
    });
  }
  const resumed = stageBatches(contract, [first, second], checkpoint);
  assert.equal(resumed.acceptedRows, 2);
  assert.equal(resumed.newlyAcceptedBatches, 1);
  assert.equal(resumed.acceptedDigest, sha([firstDigest, 'batch-b', [['row-b', 7, true]]]));
  assert.deepEqual(stageBatches(contract, [{ ...first, rows: [{ ...first.rows[0], score: 99 }] }, second], checkpoint),
    { status: 'checkpoint-mismatch' });
});

test('collection gate: do not carry first-wave approval forward into a refresh', () => {
  const plan = { revision: 'plan-r1', protocolRevision: 'protocol-r3', instrumentRevision: 'survey-r2',
    firstWave: { operation: 'archive-initial', scope: 'archive-review', approvalRef: 'record-a' },
    refresh: { operation: 'refresh', scope: 'archive-review', approvalRef: 'record-a' } };
  const firstApproval = { id: 'record-a', protocolRevision: 'protocol-r3', instrumentRevision: 'survey-r2',
    operation: 'archive-initial', scope: 'archive-review', decision: 'approved' };
  const result = collectionGate(plan, [firstApproval]);
  assert.deepEqual(result, { planRevision: 'plan-r1', protocolRevision: 'protocol-r3', instrumentRevision: 'survey-r2',
    firstWave: { status: 'fixture-traceable', approvalRef: 'record-a', scope: 'archive-review' },
    refresh: { status: 'blocked', reason: 'no-matching-scope-record' } });
  assert.equal(collectionGate(plan, [{ ...firstApproval, instrumentRevision: 'survey-r1' }]).firstWave.status, 'blocked');
});
