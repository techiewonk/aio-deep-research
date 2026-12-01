import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import {
  bindProtocol, cleanReplay, compareImplementationReceipts, reviewReproductionTarget,
} from '../../../skills/research-result-reproduction/scripts/check-clean-replay-and-reproduction-target.mjs';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = record => hash(JSON.stringify(record));

test('clean replay blocks stale kernels and missing offline dependencies without consuming cached output', () => {
  const lock = { schemaVersion: 1, kernel: 'fictional-kernel-v2',
    dependencies: [{ id: 'toy-math', sha256: hash('toy-math-v1') }], seeds: { split: 0, initializer: 17, sampler: 29 } };
  const priorBytes = Buffer.from('an old notebook output; not a reference');
  const before = Buffer.from(priorBytes);
  const freshSession = { kernel: lock.kernel, lockSha256: digest(lock), clean: true, seeds: { ...lock.seeds } };
  const stale = { ...freshSession, kernel: 'fictional-kernel-v1' };
  const run = (session, offlineCache) => cleanReplay({ lock, session, offlineCache, priorBytes });
  const blocked = run(stale, []);
  assert.equal(blocked.status, 'blocked');
  assert.deepEqual(blocked.issues, ['kernel-conflicts-with-lock', 'offline-dependency-unavailable:toy-math']);
  assert.equal(blocked.fresh, null);
  assert.equal(blocked.comparison, null);
  assert.deepEqual(run(stale, lock.dependencies).issues, ['kernel-conflicts-with-lock']);
  assert.deepEqual(run(freshSession, [{ id: 'toy-math', sha256: hash('wrong bytes') }]).issues,
    ['offline-dependency-unavailable:toy-math']);
  assert.deepEqual(run({ ...freshSession, seeds: { split: 0, initializer: 17 } }, lock.dependencies).issues,
    ['seed-conflicts-with-lock']);
  assert.deepEqual(priorBytes, before);

  const corrected = run(freshSession, lock.dependencies);
  assert.equal(corrected.status, 'local-toy-replayed');
  assert.deepEqual(corrected.issues, []);
  assert.equal(corrected.lockSha256, digest(lock));
  assert.equal(corrected.comparison.status, 'exact-local-toy');
  assert.deepEqual(corrected.fresh.seeds, lock.seeds);
  assert.equal(corrected.comparison.freshOutputSha256, corrected.fresh.outputSha256);
  assert.equal(corrected.comparison.referenceOutputSha256, corrected.fresh.outputSha256);
  assert.notEqual(corrected.fresh.outputSha256, hash(before));
  assert.equal(corrected.priorOutputSha256, blocked.priorOutputSha256);
  assert.deepEqual(priorBytes, before);
});

test('reproduction intake retains both exact preprocessing records and rejects unrelated authorization', () => {
  const paper = { revision: 'fictional-paper-v3', locator: 'Methods paragraph 2, sentence 1',
    preprocessing: 'Retain zero-length labels.' };
  const revision = 'fictional-repository-v5';
  const startup = { revision, locator: 'README#start', purpose: 'startup' };
  const evaluation = { revision, locator: 'config/evaluate.json#filter', purpose: 'evaluation', metric: 'count', scope: 1,
    preprocessing: 'Drop zero-length labels.' };
  const request = { paper, repository: { revision, candidates: [startup, evaluation], expectedMetric: 'count' } };
  assert.equal(reviewReproductionTarget({ ...request, repository: { ...request.repository, candidates: [startup] } }).review, null);
  const pending = reviewReproductionTarget(request);
  assert.deepEqual(pending.inventory.map(row => row.role), ['startup-only', 'result-candidate']);
  assert.equal(pending.review.locator, evaluation.locator);
  assert.equal(pending.status, 'open-preprocessing-conflict');
  assert.deepEqual(pending.conflict, { paper, repository: { revision, locator: evaluation.locator,
    preprocessing: evaluation.preprocessing }, metric: 'count' });
  const decision = { conflictSha256: pending.conflictSha256, choice: 'repository', reason: 'Compare the documented alternate filter.' };
  const grant = { kind: 'fictional-owner-grant', id: 'mock-grant-1', decisionSha256: digest(decision) };
  assert.equal(reviewReproductionTarget({ ...request, substitution: { ...decision, approved: true } }).status, pending.status);
  assert.equal(reviewReproductionTarget(request, grant).status, pending.status);
  assert.equal(reviewReproductionTarget({ ...request, substitution: { ...decision, reason: 'Changed reason' } }, grant).status, pending.status);
  assert.equal(reviewReproductionTarget({ ...request, paper: { ...paper, revision: 'fictional-paper-v4' }, substitution: decision }, grant).status,
    pending.status);
  const resolved = reviewReproductionTarget({ ...request, substitution: decision }, grant);
  assert.equal(resolved.status, 'modeled-authorized-substitution');
  assert.deepEqual(resolved.substitution, { ...decision, modeledGrantId: grant.id });
  assert.deepEqual(resolved.conflict, pending.conflict);
});

test('conceptual, statistical, and exact targets bind different criteria before outcome review', () => {
  const identities = Object.fromEntries(['code', 'inputs', 'procedure', 'environment', 'evaluation'].map(name => [name, hash(name)]));
  const reference = { identities, measurement: { id: 'label-count', definitionRevision: 'labels-v1', unit: 'labels' } };
  const common = { claim: 'The revised sorting rule increases retained items.', reference };
  const conceptual = { ...common, mode: 'conceptual',
    intended: { measurement: { id: 'tile-count', definitionRevision: 'tiles-v2', unit: 'tiles' } },
    criterion: { kind: 'direction-on-substitute-measure', direction: 'increase' },
    controls: { sampleRule: 'Retain every toy tile', measurementRationale: 'Tile inventory replaces label inventory', contrast: 'new minus old rule' } };
  const concept = bindProtocol(conceptual);
  assert.equal(concept.status, 'protocol-bound');
  assert.deepEqual(concept.protocol, conceptual);
  assert.notEqual(concept.protocolSha256, bindProtocol({ ...conceptual, criterion: { ...conceptual.criterion, direction: 'decrease' } }).protocolSha256);
  const exact = { ...common, mode: 'exact', intended: reference, criterion: { kind: 'absolute-delta', tolerance: 0 },
    controls: { sampleRule: 'Retain every toy label', seed: 0 } };
  const missing = bindProtocol({ ...exact, intended: { ...reference, identities: { ...identities, environment: null } } });
  assert.equal(missing.status, 'open-protocol');
  assert.deepEqual(missing.issues, ['unknown-identity:environment']);
  assert.equal(missing.protocol, null);
  assert.equal(missing.protocolSha256, null);
  assert.equal(bindProtocol(exact).status, 'protocol-bound');
  assert.equal(bindProtocol({ ...exact, criterion: conceptual.criterion }).status, 'open-protocol');
  const statistical = { ...common, mode: 'statistical', intended: reference,
    criterion: { kind: 'interval-contained-in-margin', margin: 2, level: 0.95 },
    controls: { sampleRule: 'Retain every toy label', intervalMethod: 'paired t interval', seeds: [0, 1, 2] } };
  assert.equal(bindProtocol(statistical).status, 'protocol-bound');
  assert.equal(bindProtocol({ ...statistical, controls: { ...statistical.controls, seeds: [0, 0] } }).status, 'open-protocol');
});

test('cross-implementation records distinguish sample drift from numeric tolerance', () => {
  const metric = { id: 'mean-size', definitionRevision: 'mean-v1', unit: 'tiles' };
  const rule = { ...metric, tolerance: 0.125 };
  const reference = { implementation: 'fictional-A', revision: 'a1', ids: ['a', 'b', 'c'], metric, value: 8 };
  const alternate = { ...reference, implementation: 'fictional-B', revision: 'b1', ids: ['c', 'a', 'b'] };
  const compare = candidate => compareImplementationReceipts(rule, reference, candidate);
  const reordered = compare(alternate);
  assert.deepEqual(reordered.missingIds, []);
  assert.deepEqual(reordered.addedIds, []);
  assert.equal(reordered.status, 'within-tolerance');
  const dropped = compare({ ...alternate, ids: ['c', 'a'] });
  assert.equal(dropped.status, 'sample-drift');
  assert.deepEqual(dropped.missingIds, ['b']);
  assert.equal(dropped.comparison, null);
  assert.equal(compare({ ...alternate, value: 8.0625 }).status, 'within-tolerance');
  assert.equal(compare({ ...alternate, value: 8.125 }).status, 'within-tolerance');
  assert.equal(compare({ ...alternate, value: 8.25 }).status, 'outside-tolerance');
  assert.equal(compare({ ...alternate, metric: { ...metric, unit: 'labels' } }).status, 'metric-context-mismatch');
  assert.throws(() => compare({ ...alternate, ids: ['c', 'a', 'a'] }), /Invalid implementation receipt/);
});
