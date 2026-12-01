import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkProspectiveAblation } from '../../../skills/research-study-design/scripts/check-prospective-ablation-eligibility.mjs';

const asset = new URL('../../../skills/research-study-design/assets/prospective-ablation-eligibility.md', import.meta.url);
const bytes = readFileSync(asset);
// Reviewed fixture bytes, not a digest regenerated from the candidate at verification time.
const reviewed = '08dd6c75db2f7e2e70a37d9ae920d72b0fc6fc9ce78f98eed645a667dccca2ac';
const receipt = () => checkProspectiveAblation(bytes, reviewed);
const row = (result, id) => result.rows.find(run => run.id === id);
const sha = candidate => createHash('sha256').update(candidate).digest('hex');

// Signed variants are separate synthetic branch tests and never update the fixture pin.
const withVariant = candidate => checkProspectiveAblation(candidate, sha(candidate));
function variant(edit) {
  return Buffer.from(bytes.toString('utf8').replace(/(^```json prospective-ablation-v1\n)([\s\S]*?)(\n```$)/m, (_, open, body, close) => {
    const plan = JSON.parse(body);
    edit(plan);
    return open + JSON.stringify(plan, null, 2) + close;
  }));
}

test('freezes the baseline and disjoint tuning/held-out split with an independent pin', () => {
  const result = receipt();
  assert.equal(result.sha256, reviewed);
  assert.deepEqual(result.baseline, { revision: 'dispatch-r1', routing: 'priority', batchWindow: 2 });
  assert.deepEqual(result.split, {
    revision: 'dispatch-split-r1', seed: 17,
    tuning: ['synthetic-01', 'synthetic-02'], holdout: ['synthetic-03', 'synthetic-04'],
  });
  assert.throws(() => checkProspectiveAblation(variant(p => { p.baseline.revision = 'dispatch-r2'; }), reviewed), /digest mismatch/);
  assert.throws(() => checkProspectiveAblation(variant(p => { p.split.seed = 18; }), reviewed), /digest mismatch/);
  assert.throws(() => withVariant(variant(p => { p.split.holdout[0] = p.split.tuning[0]; })), /non-overlapping/);
  assert.throws(() => withVariant(variant(p => { p.runs[0].batchWindow++; })), /match the frozen main/);
});

test('ranks two distinct single-change diagnostics with operational claim and rival criteria', () => {
  const result = receipt();
  assert.deepEqual(result.rows.filter(run => run.role === 'ablation' && run.decision === 'within-cap')
    .map(({ id, rank, changed }) => ({ id, rank, changed })), [
    { id: 'remove-routing', rank: 1, changed: ['routing'] },
    { id: 'widen-window', rank: 2, changed: ['batchWindow'] },
  ]);
  assert.deepEqual(result.criteria, {
    metric: 'late-request-rate', signalPoints: 5, quietPoints: 2,
    contrast: 'arm-minus-frozen-main-percentage-points',
    supportsRoutingIf: { routingRemovalIncreaseAtLeast: 5, absoluteWideningAtMost: 2 },
    supportsRivalIf: { wideningIncreaseAtLeast: 5, absoluteRoutingRemovalAtMost: 2 },
    otherwise: 'unresolved',
  });
});

test('withholds a confounded removal and a no-op before they consume budget', () => {
  const result = receipt();
  for (const [id, changed, reason] of [
    ['change-both', ['routing', 'batchWindow'], 'confounded'], ['keep-both', [], 'no-op'],
  ]) {
    assert.deepEqual(row(result, id).changed, changed);
    assert.equal(row(result, id).decision, 'withheld');
    assert.deepEqual(row(result, id).reasons, [reason]);
  }
  assert.deepEqual(result.reserved, { attempts: 3, cost: 30 });
});

test('excludes the unavailable comparator before pricing and preserves the reason', () => {
  const result = receipt();
  assert.deepEqual(result.comparator, {
    id: 'legacy-dispatch', availability: 'unavailable', decision: 'excluded',
    reason: 'No implementation is available at the frozen revision.',
  });
  assert.equal(row(result, result.comparator.id), undefined);
  assert.throws(() => withVariant(variant(p => { p.runs[0].id = p.comparator.id; })), /cannot enter the run list/);
  assert.throws(() => withVariant(variant(p => { p.comparator.reason = ' '; })), /exclusion reason/);
});

test('prices the main and ablations, preserves the over-budget repeat, and withholds its unsupported claim', () => {
  const result = receipt();
  assert.equal(result.pilotEstimate, 'mock-pilot-r1');
  assert.deepEqual(result.cap, { attempts: 4, cost: 40 });
  assert.deepEqual(result.rows.filter(run => run.decision === 'within-cap').map(run => [run.id, run.cost]), [
    ['main', 10], ['remove-routing', 12], ['widen-window', 8],
  ]);
  assert.deepEqual(row(result, 'remove-routing-repeat'), {
    id: 'remove-routing-repeat', rank: 3, role: 'repeat', routing: 'fifo', batchWindow: 2, cost: 18,
    changed: ['routing'], decision: 'skipped', reasons: ['cost-cap'],
  });
  assert.deepEqual(result.reserved, { attempts: 3, cost: 30 });
  assert.equal(result.mechanismClaim, 'withheld-no-held-out-evidence');
});

test('enforces the attempt cap independently and allocates by rank, not input order', () => {
  const result = withVariant(variant(p => {
    p.cap = { attempts: 2, cost: 60 };
    p.runs.reverse();
  }));
  assert.deepEqual(result.rows.filter(run => run.decision === 'within-cap').map(run => run.id), ['main', 'remove-routing']);
  assert.deepEqual(row(result, 'widen-window').reasons, ['attempt-cap']);
  assert.deepEqual(row(result, 'remove-routing-repeat').reasons, ['attempt-cap']);
  assert.deepEqual(result.reserved, { attempts: 2, cost: 22 });
});

test('requires separate tuning, confirmation and implementation reviews under the pilot-only scope', () => {
  const result = receipt();
  assert.deepEqual(result.permissions, {
    scope: 'pilot-only', tuning: 'pending', confirmation: 'pending', implementation: 'pending',
  });
  const pending = {
    tuning: 'pending-separate-review', confirmation: 'pending-separate-review', implementation: 'pending-separate-review',
  };
  assert.deepEqual(result.gates, pending);
  assert.equal(result.fullRun, 'blocked-pilot-only');
  for (const stage of Object.keys(pending)) {
    const oneReview = withVariant(variant(p => { p.permissions[stage] = 'recorded'; }));
    assert.deepEqual(oneReview.gates, { ...pending, [stage]: 'blocked-pilot-only' });
    assert.equal(oneReview.fullRun, 'blocked-pilot-only');
    assert.equal(oneReview.mechanismClaim, 'withheld-no-held-out-evidence');
  }
});

test('leaves the unrun display cell pending without accepting a planted value', () => {
  assert.deepEqual(receipt().cell, {
    id: 'planned-figure-A1', run: 'remove-routing', status: 'pending-unrun', value: null,
  });
  assert.throws(() => withVariant(variant(p => { p.cell.value = 7; })), /Invalid cell fields/);
  assert.throws(() => withVariant(variant(p => { p.cell.run = 'legacy-dispatch'; })), /reference a planned ablation/);
});

test('rejects oversized, malformed and ambiguous decision input before returning a receipt', () => {
  assert.throws(() => checkProspectiveAblation(Buffer.alloc(8193), reviewed), /1–8192 bytes/);
  assert.throws(() => checkProspectiveAblation(bytes), /Expected reviewed SHA-256/);
  assert.throws(() => withVariant(Buffer.from([0xff])), TypeError);
  const block = bytes.toString('utf8').match(/^```json prospective-ablation-v1\n[\s\S]*?\n```$/m)[0];
  assert.throws(() => withVariant(Buffer.from(`${block}\n${block}`)), /exactly one prospective decision block/);
  const duplicated = Buffer.from(bytes.toString('utf8').replace('    "seed": 17,', '    "seed": 18,\n    "seed": 17,'));
  assert.throws(() => withVariant(duplicated), /canonical decision JSON/);
});
