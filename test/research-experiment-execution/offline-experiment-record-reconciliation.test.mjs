import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { inspectBatch, inspectReturn, reviewRecovery, reviewAnalysis, reviewAmendment,
  reconcileCost, coverGrid, inspectStatus } from '../../skills/research-experiment-execution/scripts/check-offline-experiment-record-reconciliation.mjs';
import { reconcileReturn } from '../../skills/research-experiment-execution/scripts/check-declared-job-return-and-failure-mitigation.mjs';

const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');

test('batch replay retains a completed seed, lost capacity, an unknown attempt and a held wave', () => {
  const batch = { cap: 3,
    conditions: [{ id: 'sort', wave: 1, seeds: [1, 2, 3], needs: [] },
      { id: 'summary', wave: 2, seeds: [1], needs: ['sort'] }],
    attempts: [
      { id: 'a1', condition: 'sort', seed: 1, state: 'completed', outcome: 'null', ref: 'log/a1' },
      { id: 'a2', condition: 'sort', seed: 2, state: 'resource-failed', ref: 'log/a2' },
      { id: 'a3', condition: 'sort', seed: 3, state: 'unconfirmed', ref: 'log/a3' },
    ],
    intents: [{ id: 'retry-a3', condition: 'sort', seed: 3 }, { id: 'retry-a2', condition: 'sort', seed: 2 }] };
  const receipt = inspectBatch(batch);
  assert.deepEqual(receipt.attempts, batch.attempts);
  assert.deepEqual(receipt.conditions[0].seeds.map(x => x.state), ['completed', 'resource-failed', 'unconfirmed']);
  assert.deepEqual(receipt.resourceFailures, ['a2']);
  assert.deepEqual(receipt.unconfirmed, ['a3']);
  assert.deepEqual([receipt.charged, receipt.reserved, receipt.remaining], [2, 1, 0]);
  assert.deepEqual(receipt.conditions[1].blockedBy, ['sort']);
  assert.equal(receipt.conditions[1].seeds[0].state, 'blocked');
  assert.deepEqual(receipt.retryIntents.map(x => x.disposition), ['ambiguous/in-flight', 'ambiguous/in-flight']);
  assert.deepEqual(receipt.proposedActions, []);
  assert.deepEqual(inspectBatch(JSON.parse(JSON.stringify(batch))), receipt);
  assert.throws(() => inspectBatch({ ...batch, attempts: [...batch.attempts,
    { ...batch.attempts[2], id: 'duplicate', retryOf: 'a3' }] }), /overlaps/);
  const resolved = inspectBatch({ ...batch, observations: [{ id: 'o3', attempt: 'a3', condition: 'sort', seed: 3,
    state: 'completed', outcome: 'other', ref: 'log/a3-closure' }] });
  assert.deepEqual(resolved.attempts, batch.attempts);
  assert.deepEqual(resolved.retryIntents.map(x => x.disposition), ['already-completed', 'held-for-review']);
  assert.deepEqual(resolved.proposedActions, []);
});

test('external output closure binds status and output job IDs as well as image and bytes', () => {
  const plan = { jobId: 'job-a', imageDigest: sha('pinned image'), resources: { slots: 1, memoryUnits: 2 }, outputs: ['summary'] };
  const output = { id: 'summary', jobId: 'job-a', content: 'two tiles' };
  const complete = { jobId: plan.jobId, imageDigest: plan.imageDigest, resources: plan.resources,
    status: 'completed', outputDigests: { summary: sha(output.content) } };
  const bound = inspectReturn(plan, [complete], [output]);
  assert.equal(bound.closure, 'reviewable');
  assert.deepEqual(bound.discrepancies, []);
  const absent = inspectReturn(plan, [complete], []);
  assert.equal(absent.reportedStatus, 'completed');
  assert.equal(absent.closure, 'discrepant');
  assert.ok(absent.discrepancies.includes('output:summary:absent'));
  const wrongOutput = inspectReturn(plan, [complete], [{ ...output, jobId: 'job-b' }]);
  assert.equal(wrongOutput.closure, 'discrepant');
  assert.ok(wrongOutput.discrepancies.includes('output:summary:job-id'));
  assert.equal(inspectReturn(plan, [{ ...complete, jobId: 'job-b' }], [output]).closure, 'discrepant');

  const local = new Map([[output.id, output.content]]);
  assert.equal(reconcileReturn(plan, [complete], local).closure, 'reviewable');
  const priorAbsent = reconcileReturn(plan, [complete], new Map());
  assert.equal(priorAbsent.reportedStatus, 'completed');
  assert.equal(priorAbsent.closure, 'discrepant');
  assert.ok(priorAbsent.discrepancies.includes('output:summary:absent'));
  for (const [record, discrepancy] of [
    [{ ...complete, imageDigest: sha('different image') }, 'image-digest'],
    [{ ...complete, outputDigests: {} }, 'output:summary:missing-or-invalid-digest'],
  ]) {
    const priorBehavior = reconcileReturn(plan, [record], local);
    assert.equal(priorBehavior.closure, 'discrepant');
    assert.ok(priorBehavior.discrepancies.includes(discrepancy));
    assert.equal(priorBehavior.deployment, 'not-established');
  }
});

test('a corrected export restores only temporary service, not consumers or prevention', () => {
  const passed = (revision, ref) => ({ revision, ref, status: 'passed' });
  const record = { revision: 'export-v2', asOfDay: 12,
    recovery: { owner: 'desk-a', incidentRef: 'log/disruption', check: passed('export-v2', 'log/temporary') },
    consumers: [{ id: 'table', exportRevision: 'export-v1' },
      { id: 'summary', exportRevision: 'export-v1', rebuild: passed('export-v1', 'log/prior-review') }],
    prevention: { id: 'input-pin', owner: 'desk-b', check: 'reject-old-export', dueDay: 10, implementedRevision: 'export-v2',
      verification: { ...passed('export-v1', 'log/old-test'), check: 'reject-old-export' } } };
  const held = reviewRecovery(record);
  assert.equal(held.service, 'temporarily-restored-in-fixture');
  assert.deepEqual(held.downstream.map(x => x.status), ['held', 'held']);
  assert.equal(held.prevention.status, 'open-overdue');
  const rebuilt = reviewRecovery({ ...record, consumers: record.consumers.map(row =>
    ({ ...row, exportRevision: 'export-v2', rebuild: passed('export-v2', `log/${row.id}`) })) });
  assert.deepEqual(rebuilt.downstream.map(x => x.status), ['rebuilt-in-fixture', 'rebuilt-in-fixture']);
  assert.equal(rebuilt.prevention.status, 'open-overdue');
  assert.equal(reviewRecovery({ ...record, prevention: { ...record.prevention,
    verification: { ...passed('export-v2', 'log/new-test'), check: 'reject-old-export' } } }).prevention.status, 'verified-in-fixture');
});

test('plan-to-result review distinguishes omission, nonexecution and exploration, and locates figure conflicts', () => {
  const spec = { metric: 'tiles', exclusions: [], terms: ['group'], covariates: [] };
  const planned = id => ({ id, ...spec, seeds: ['1'], locator: `plan/${id}` });
  const run = (id, value, outcome) => ({ id, ...spec, seed: 1, locator: `result/${id}`, execution: 'completed', value, outcome,
    reference: { kind: 'direct', locator: `reference/${id}` }, check: { status: 'passed', independent: true, locator: `check/${id}` },
    independentN: 4, unit: 'box', adjustedP: 0.08 });
  const claim = ({ id, locator, metric, value, outcome }) => ({ id: `claim-${id}`, test: id, output: locator, metric, value, outcome });
  const runs = [run('omitted', 0, 'null'), run('exploratory', 1, 'positive'), run('figure-conflict', 2, 'positive'), run('supported', 3, 'positive')];
  const input = { revision: 'draft-v2', plan: ['omitted', 'unrun', 'figure-conflict', 'supported'].map(planned),
    runs, claims: runs.slice(1).map(claim),
    reruns: [{ id: 'repeat', test: 'exploratory', output: 'result/exploratory', value: 1.001, tolerance: 0.01,
      ref: 'rerun/repeat', interpretationRevision: 'draft-v1' }],
    figures: [{ id: 'tile-figure', test: 'figure-conflict', displayN: 12, unit: 'tile', nRef: 'draft/figure-1#n',
      p: 0.02, pKind: 'unadjusted', pRef: 'draft/figure-1#legend-p' }] };
  const report = reviewAnalysis(input);
  assert.deepEqual(report.rows.slice(0, 2).map(r => [r.status, r.outcome, r.omitted]), [['planned', 'null', true], ['unrun', null, false]]);
  assert.equal(report.rows.find(r => r.id === 'exploratory').status, 'unplanned');
  assert.equal(report.rows.find(r => r.id === 'exploratory').outcome, 'positive');
  assert.ok(report.reproductions[0].withinTolerance && report.reproductions[0].stale);
  assert.deepEqual(report.figures[0].blockers, [
    { code: 'independent-n-mismatch', locator: 'draft/figure-1#n' },
    { code: 'adjusted-p-mismatch', locator: 'draft/figure-1#legend-p' },
  ]);
  assert.deepEqual(report.claims.map(x => x.status), ['descriptive-only', 'descriptive-only', 'confirmed-in-fixture']);
  assert.equal(reviewAnalysis({ ...input, figures: [{ ...input.figures[0], displayN: 4, unit: 'box',
    p: 0.08, pKind: 'adjusted' }] }).claims[1].status, 'confirmed-in-fixture');
});

test('amendment and ablation must be tied to the same proposal and recorded in order', () => {
  const heldOut = { locator: 'log/held-out', comparison: 'sort-order', expected: 'sorted',
    observed: 'unsorted', state: 'technical-failure' };
  const revision = { id: 'v2', proposal: 'merge-layout', changeOrder: 2,
    scope: { revision: 'v2', locator: 'log/scope', decision: 'architecture-in-scope' },
    design: { revision: 'v2', proposal: 'merge-layout', locator: 'log/amendment', review: 'reviewed', approval: 'declared-approved', order: 1 },
    ablation: { revision: 'v2', proposal: 'merge-layout', locator: 'log/ablation', comparison: 'sort-order',
      checks: ['order-check'], outcomeRef: 'log/reviewed-ablation', review: 'checked', order: 3 } };
  const review = rev => reviewAmendment({ heldOut, reproduction: { ...heldOut, locator: 'log/reproduction' }, revision: rev });
  for (const candidate of [{ ...revision, design: undefined }, { ...revision, ablation: undefined },
    { ...revision, design: { ...revision.design, order: 3 } },
    { ...revision, ablation: { ...revision.ablation, revision: 'v1' } }]) {
    assert.equal(review(candidate).architecture, 'pending');
    assert.equal(review(candidate).nextDecision, null);
  }
  const receipt = review(revision);
  assert.deepEqual(receipt.pending, []);
  assert.deepEqual(receipt.nextDecision, { disposition: 'review-continue-or-exit', revision: 'v2', proposal: 'merge-layout',
    design: 'log/amendment', outcome: 'log/reviewed-ablation' });
  assert.equal(receipt.action, 'none');
});

test('billing closes to allocated plus untagged amounts and uses only usable outputs', () => {
  const unit = 'toy-credit';
  const manifests = [{ id: 'run-a', usableOutputs: 2 }, { id: 'run-b', usableOutputs: 1 }];
  const charges = [{ id: 'direct', amount: 8, unit, run: 'run-a' }, { id: 'shared', amount: 6, unit,
    split: [{ id: 'run-a', amount: 2 }, { id: 'run-b', amount: 4 }] }, { id: 'untagged', amount: 5, unit }];
  const report = reconcileCost({ unit, manifests, charges });
  assert.deepEqual([report.observed, report.allocated, report.unallocatedTotal], [19, 14, 5]);
  assert.deepEqual(report.unallocated, [{ id: 'untagged', amount: 5, reason: 'untagged' }]);
  assert.deepEqual(report.allocations[1].parts, [{ run: 'run-a', amount: 2 }, { run: 'run-b', amount: 4 }]);
  assert.deepEqual(report.runs.map(x => [x.allocated, x.costPerUsableOutput, x.rateUnit]),
    [[10, 5, 'toy-credit/usable-output'], [4, 4, 'toy-credit/usable-output']]);
  assert.throws(() => reconcileCost({ unit, manifests, charges: [{ ...charges[1], amount: 7 }] }), /conserve/);
});

test('the entire declared grid remains visible without treating missing as null', () => {
  const grid = coverGrid({ exposures: ['paper', 'card'], outcomes: ['count', 'order'], receipts: [
    { exposure: 'paper', outcome: 'count', state: 'pass', finding: 'null', ref: 'slot/pc' },
    { exposure: 'paper', outcome: 'order', state: 'blocked', ref: 'slot/po' },
    { exposure: 'card', outcome: 'count', state: 'failed', ref: 'slot/cc' },
  ] });
  assert.deepEqual(grid.map(r => [r.exposure, r.outcome, r.state, r.finding]), [
    ['paper', 'count', 'pass', 'null'], ['paper', 'order', 'blocked', 'not-assessed'],
    ['card', 'count', 'failed', 'not-assessed'], ['card', 'order', 'missing', 'not-assessed'],
  ]);
  assert.equal(grid[3].ref, null);
});

test('snapshot withholds deltas on missing, mismatched, or unreadable latest evidence', () => {
  const plan = { jobId: 'latest-job', baselineJobId: 'baseline-job', metric: 'tiles', comparison: 'same-layout', observationCap: 3 };
  const result = (jobId, value, step, ref) => {
    const pin = { jobId, value, step, metric: plan.metric, comparison: plan.comparison };
    const content = JSON.stringify(pin);
    return { ...pin, content, digest: sha(content), ref };
  };
  const baseline = result('baseline-job', 1, 2, 'log/baseline');
  const captured = result(plan.jobId, 3, 2, 'log/current');
  const obs = (id, status, result) => ({ id, jobId: plan.jobId, status, result });
  const a = obs('a', 'running', captured), b = obs('b', 'running', captured);
  const inspect = observations => inspectStatus({ plan, baseline, observations });
  const missing = inspect([a, obs('c', 'completed')]);
  assert.equal(missing.reportedStatus, 'completed');
  assert.equal(missing.disposition, 'unreconciled');
  assert.equal(missing.verifiedCompletion, false);
  assert.equal(missing.delta, null);
  const wrongDigest = inspect([a, obs('c', 'running', { ...captured, digest: sha('other bytes') })]);
  assert.equal(wrongDigest.disposition, 'unreconciled');
  assert.equal(wrongDigest.delta, null);
  assert.deepEqual(wrongDigest.matched.map(r => r.id), ['a']);
  assert.equal(inspect([a, b]).disposition, 'stalled');
  const unknown = inspect([a, b, obs('c', 'unreadable')]);
  assert.equal(unknown.disposition, 'unknown');
  assert.equal(unknown.continuation, 'blocked-at-cap');
  assert.equal(unknown.delta, null);
  assert.equal(unknown.verifiedCompletion, false);
  const completed = inspect([a, obs('c', 'completed', captured)]);
  assert.equal(completed.verifiedCompletion, true);
  assert.equal(completed.delta, 2);
  assert.equal(inspect([obs('c', 'completed', result(plan.jobId, 3, 3, 'log/step3'))]).delta, null);
  assert.equal(inspect([obs('c', 'completed', { ...captured, value: 99 })]).verifiedCompletion, false);
});
