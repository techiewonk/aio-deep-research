import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-revision-verification/scripts/check-review-context-and-delivery.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const v1 = 'Two entries were counted.\n';
const v2 = 'One entry was counted.\n';
const pins = (candidate = v2) => ({ runId: 'count-review', candidateSha256: sha(candidate) });
const request = (id, reviewerLabel, claimIds, candidate) => ({ id, reviewerLabel, claimIds, ...pins(candidate), response: null });
const response = (row, observations, state = 'responded', recordedOn = '2026-01-02') => ({
  runId: row.runId, candidateSha256: row.candidateSha256, requestId: row.id,
  reviewerLabel: row.reviewerLabel, state, recordedOn, observations,
});
const observation = (row, claimId, verdict = 'accepted') => ({ claimId, verdict, evidence: {
  runId: row.runId, candidateSha256: row.candidateSha256, claimId, reviewerLabel: row.reviewerLabel,
  sha256: sha(`${row.id}/${row.candidateSha256}/${claimId}/${verdict}`),
} });
const fixture = (...requests) => ({ kind: 'review-context-and-delivery', schemaVersion: 1, runId: pins().runId,
  priorSha256: sha(v1), currentSha256: sha(v2), requests, producerCheck: null, handback: null });
const claimStates = result => Object.fromEntries(result.claims.map(row => [row.claimId, row.status]));
const restart = (row, claimId, reason) => ({ ...pins(), requestId: row.id, reviewerLabel: row.reviewerLabel, claimId, reason });

function run(t, input, current = v2) {
  const dir = mkdtempSync(join(tmpdir(), 'review-context-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = ['v1.txt', 'v2.txt', 'record.json'].map(name => join(dir, name));
  const content = [v1, current, typeof input === 'string' ? input : JSON.stringify(input)];
  paths.forEach((path, i) => writeFileSync(path, content[i]));
  const result = spawnSync(process.execPath, [script, ...paths], { encoding: 'utf8' });
  assert.ifError(result.error);
  assert.deepEqual(paths.map(path => readFileSync(path, 'utf8')), content);
  return result;
}

function check(t, input) {
  const result = run(t, input);
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output.recordSha256, sha(JSON.stringify(input)));
  assert.equal(output.priorSha256, sha(v1));
  assert.equal(output.currentSha256, sha(v2));
  assert.match(output.limits, /authenticate reviewer labels or independence/);
  return output;
}

test('late v1 completion leaves v2 queued even under the same reviewer label', t => {
  const prior = request('prior-a', 'context-a', ['count'], v1);
  const current = request('current-a', 'context-a', ['count']);
  const queued = check(t, fixture(prior, current));
  assert.deepEqual(queued.requests.map(row => row.status), ['queued', 'queued']);
  prior.response = response(prior, [observation(prior, 'count')]);
  const result = check(t, fixture(prior, current));
  assert.deepEqual(result.requests.map(row => [row.request.candidateSha256, row.status, claimStates(row)]), [
    [sha(v1), 'responded', { count: 'accepted' }], [sha(v2), 'queued', { count: 'unanswered' }],
  ]);
  assert.equal(result.requests[0].request.response.candidateSha256, sha(v1));
  assert.deepEqual(result.restartPoints, [restart(current, 'count', 'unanswered')]);
});

test('partial response and unavailable context preserve their distinct per-claim coverage', t => {
  const a = request('counts', 'context-a', ['count', 'denominator']);
  const b = request('units', 'context-b', ['unit']);
  a.response = response(a, [observation(a, 'count')]);
  b.response = response(b, [], 'unavailable');
  const result = check(t, fixture(a, b));
  assert.deepEqual(result.requests.map(row => [row.status, claimStates(row)]), [
    ['partial', { count: 'accepted', denominator: 'unanswered' }], ['unavailable', { unit: 'unavailable' }],
  ]);
  assert.deepEqual(result.restartPoints, [restart(a, 'denominator', 'unanswered'), restart(b, 'unit', 'unavailable')]);
});

test('queued v1 task, passed v2 producer check and failed v2 handback remain separate', t => {
  const prior = request('prior-a', 'context-a', ['count'], v1);
  const input = fixture(prior);
  input.producerCheck = { ...pins(), state: 'passed', evidenceSha256: sha('local producer check') };
  const proposal = { ...pins(), id: 'return-v2', destinationLabel: 'origin' };
  input.handback = { proposal, attempt: null };
  assert.deepEqual(check(t, input).handback, { ...input.handback, status: 'proposed' });
  input.handback.attempt = { ...pins(), proposalId: proposal.id, destinationLabel: proposal.destinationLabel,
    state: 'failed', receiptSha256: null, failureCode: 'origin-unavailable' };
  const result = check(t, input);
  assert.deepEqual(result.requests, [{ request: prior, status: 'queued', claims: [{ claimId: 'count', status: 'unanswered' }] }]);
  assert.deepEqual(result.producerCheck, input.producerCheck);
  assert.deepEqual(result.handback, { ...input.handback, status: 'failed' });
  assert.equal(result.producerCheck.candidateSha256, result.handback.attempt.candidateSha256);
  assert.match(result.limits, /close findings, perform transfers, prove delivery/);
});

test('only v1 evidence under label A and a current B rejection leave the same v2 claim open', t => {
  const prior = request('prior-a', 'context-a', ['count'], v1);
  const a = request('current-a', 'context-a', ['count']);
  const b = request('current-b', 'context-b', ['count']);
  const oldEvidence = observation(prior, 'count');
  prior.response = response(prior, [oldEvidence], 'responded', '2026-01-01');
  a.response = response(a, [oldEvidence]);
  b.response = response(b, [observation(b, 'count', 'rejected')]);
  const result = check(t, fixture(prior, a, b));
  assert.deepEqual(result.requests.map(row => [row.status, claimStates(row)]), [
    ['responded', { count: 'accepted' }], ['partial', { count: 'stale-evidence' }], ['responded', { count: 'rejected' }],
  ]);
  assert.deepEqual(result.requests[1].request.response.observations, [oldEvidence]);
  assert.deepEqual(result.restartPoints, [restart(a, 'count', 'stale-evidence'), restart(b, 'count', 'rejected')]);
});

test('freshly dated response with stale v1 evidence and unavailable B cannot verify v2', t => {
  const prior = request('prior-a', 'context-a', ['count'], v1);
  const a = request('current-a', 'context-a', ['count']);
  const b = request('current-b', 'context-b', ['count']);
  const oldEvidence = observation(prior, 'count');
  prior.response = response(prior, [oldEvidence], 'responded', '2026-01-01');
  a.response = response(a, [oldEvidence], 'responded', '2026-01-03');
  b.response = response(b, [], 'unavailable', '2026-01-03');
  const result = check(t, fixture(prior, a, b));
  assert.equal(result.requests[1].request.response.recordedOn, '2026-01-03');
  assert.deepEqual(result.requests.slice(1).map(row => [row.status, claimStates(row)]), [
    ['partial', { count: 'stale-evidence' }], ['unavailable', { count: 'unavailable' }],
  ]);
  assert.deepEqual(result.restartPoints, [restart(a, 'count', 'stale-evidence'), restart(b, 'count', 'unavailable')]);
});

test('same-digest response for a different request and receipt for a different proposal pin do not complete either', t => {
  const current = request('current-a', 'context-a', ['count']);
  current.response = { ...response(current, [observation(current, 'count')]), requestId: 'different-request' };
  const input = fixture(current);
  input.handback = { proposal: { ...pins(), id: 'return-v2', destinationLabel: 'origin' },
    attempt: { ...pins(v1), proposalId: 'return-v2', destinationLabel: 'origin', state: 'receipt-recorded', receiptSha256: sha('fixture receipt') } };
  const result = check(t, input);
  assert.equal(result.requests[0].status, 'stale-response');
  assert.deepEqual(result.restartPoints, [restart(current, 'count', 'stale-response')]);
  assert.equal(result.handback.status, 'stale-attempt');
  input.handback.attempt.candidateSha256 = sha(v2);
  assert.equal(check(t, input).handback.status, 'receipt-recorded');
});

test('rejects response scope expansion, duplicate JSON keys and changed current bytes', t => {
  const current = request('current-a', 'context-a', ['count']);
  current.response = response(current, [observation(current, 'other-claim')]);
  for (const [input, candidate, message] of [
    [fixture(current), v2, /out-of-scope claim observation/],
    [JSON.stringify(fixture()).replace('"requests":[]', '"requests":[],"reque\\u0073ts":[]'), v2, /Duplicate JSON object key/],
    [fixture(), `${v2}changed\n`, /revision pins do not match/],
  ]) {
    const result = run(t, input, candidate);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, message);
  }
});
