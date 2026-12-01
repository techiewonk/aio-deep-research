import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-study-design/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-pilot-scope-and-outcome-plan.mjs', skill));
const fixture = readFileSync(new URL('assets/pilot-scope-and-outcome-plan.md', skill));
const reviewedPin = '5bb7447ddcab9f13831d6b84f0680a437770bc7dce39d1ee370ebbe9b6027ad0';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const text = fixture.toString('utf8');
const block = /(?<=^```pilot-scope-and-outcome-plan-v1\n)[\s\S]*?(?=\n```$)/m;

function check(bytes = fixture, pin = reviewedPin) {
  const result = spawnSync(process.execPath, [checker, pin], { input: bytes, encoding: 'utf8', timeout: 5000 });
  if (result.error) throw result.error;
  return result;
}

function accept({ status, stdout, stderr }) {
  assert.equal(status, 0, stderr);
  assert.equal(stderr, '');
  return JSON.parse(stdout);
}

function reject({ status, stdout, stderr }, reason) {
  assert.equal(status, 1, stderr);
  assert.equal(stdout, '');
  assert.match(stderr, reason);
}

function probe(change) {
  const plan = JSON.parse(text.match(block)[0]);
  change(plan);
  const bytes = Buffer.from(text.replace(block, () => JSON.stringify(plan)));
  // Deliberately pin the generated semantic probe so it reaches validation rather than failing the digest gate.
  return check(bytes, digest(bytes));
}

const decisions = ['refute', 'refute', 'inconclusive', 'inconclusive', 'support', 'support'];

test('original: frozen definition, required output and independently pinned toy calculation', () => {
  const receipt = accept(check());
  assert.equal(receipt.planSha256, reviewedPin);
  assert.equal(receipt.outcome.success, 'scheduled-appointment-completed-on-time');
  assert.equal(receipt.outcome.denominator, 'all-scheduled-appointments');
  assert.equal(receipt.outcome.plannedN, 5);
  assert.equal(receipt.outcome.requiredOutput, 'pilot-outcome-summary.json');
  assert.ok(receipt.outcome.plannedOutputs.includes('pilot-outcome-summary.json'));
  assert.deepEqual(receipt.syntheticKnownAnswer, { numerator: 3, denominator: 5, rate: 0.6, decision: 'inconclusive' });
  reject(probe(({ outcome }) => { outcome.expected.numerator = 4; }), /synthetic known-answer mismatch/);
  // A wrong expectation would fail if the toy calculation were inspected first.
  reject(probe(({ outcome }) => {
    outcome.expected.numerator = 4;
    outcome.denominator = 'completed-appointments';
  }), /changed frozen denominator/);
  reject(probe(({ outcome }) => { outcome.plannedN = 4; }), /changed frozen denominator/);
  reject(probe(({ outcome }) => {
    outcome.expected.numerator = 4;
    outcome.plannedOutputs = ['pilot-measurement-notes.md'];
  }), /missing or changed required planned output/);
});

test('original: baseline candidates retain paper and code revisions; owner and matrix reviews independently gate implementation', () => {
  const receipt = accept(check());
  assert.deepEqual(receipt.baselines.map(row => [row.paperRevision, row.codeRevision]), [
    ['desk-paper-r2', 'desk-code-r2'], ['calendar-paper-r1', 'calendar-code-r1'],
  ]);
  assert.equal(receipt.baselines[0].reason, 'Referenced revision is absent from the toy inventory.');
  assert.equal(receipt.implementation, 'pilot-ready-in-fixture');
  assert.deepEqual(receipt.implementationBlocks, []);
  for (const [change, expected] of [
    [r => { r.matrixReview = null; }, ['matrix-review-not-approved-before-implementation']],
    [r => { r.ownerReview = null; }, ['owner-handoff-not-approved-in-sequence']],
    [r => { r.owner = null; }, ['owner-not-assigned', 'owner-handoff-not-approved-in-sequence']],
    [r => { r.matrixReview.step = r.implementationStep; }, ['matrix-review-not-approved-before-implementation']],
    [r => { r.ownerReview.step = r.implementationStep; }, ['owner-handoff-not-approved-in-sequence']],
    [r => { r.ownerReview.step = r.matrixReview.step; }, ['owner-handoff-not-approved-in-sequence']],
    [r => { r.matrixReview.decision = 'pending'; }, ['matrix-review-not-approved-before-implementation']],
    [r => { r.ownerReview.revision = 'desk-handoff-stale'; }, ['owner-handoff-not-approved-in-sequence']],
    [r => { r.ownerReview.owner = 'wrong-owner'; }, ['owner-handoff-not-approved-in-sequence']],
  ]) {
    const blocked = accept(probe(({ review }) => change(review)));
    assert.equal(blocked.implementation, 'blocked');
    assert.deepEqual(blocked.implementationBlocks, expected);
    assert.equal(blocked.pilotRun, 'blocked-by-review');
    assert.equal(blocked.fullRun, 'blocked-by-pilot-only-permission');
  }
});

test('original: unavailable code is excluded before handoff; an evidenced alternative and supplementary metric remain', () => {
  const receipt = accept(check());
  assert.deepEqual(receipt.baselines.map(({ id, codeStatus, included, evidence, reason }) => [id, codeStatus, included, evidence, reason]), [
    ['paper-only', 'unavailable', false, 'synthetic-code-inventory-r1', 'Referenced revision is absent from the toy inventory.'],
    ['calendar-rule', 'available', true, 'synthetic-calendar-smoke-record-r1', 'Runnable comparison using the same appointment unit.'],
  ]);
  assert.deepEqual(receipt.secondaryMetric, {
    id: 'late-start-minutes', role: 'supplementary-only', evidence: 'synthetic-timestamp-dictionary-r1',
    reason: 'Diagnoses timing delays without replacing the primary completion measure.',
  });
  reject(probe(({ baselines }) => { baselines[0].included = true; }), /unavailable baseline must remain excluded/);
  reject(probe(({ baselines }) => { baselines[0].reason = ''; }), /baseline revisions, evidence and reasons required/);
  reject(probe(({ baselines }) => { baselines[1].evidence = ''; }), /baseline revisions, evidence and reasons required/);
  reject(probe(({ secondaryMetric }) => { secondaryMetric.evidence = ''; }), /secondary metric must remain supplementary with evidence/);
  reject(probe(({ secondaryMetric }) => { secondaryMetric.role = 'primary'; }), /secondary metric must remain supplementary/);
});

test('original: pilot-only scope and all three prospective decisions survive approved review', () => {
  const receipt = accept(check());
  assert.equal(receipt.permission, 'pilot-only');
  assert.equal(receipt.pilotRun, 'in-scope-in-fixture');
  assert.equal(receipt.fullRun, 'blocked-by-pilot-only-permission');
  assert.deepEqual(receipt.outcome.rules, { supportAtLeast: 4, refuteAtMost: 1, otherwise: 'inconclusive' });
  assert.deepEqual(receipt.prospectiveDecisions, decisions);
  reject(probe(plan => { plan.permission = 'full'; }), /unsupported permission scope/);
  reject(probe(({ outcome }) => { outcome.rules.supportAtLeast = 3; }), /changed prospective rules/);
});

test('original: reject the cheap cross-sectional substitute and carry the durability aim forward', () => {
  const { durability } = accept(check());
  assert.equal(durability.gap, 'persistence-across-weeks-unknown');
  assert.equal(durability.requiredWaves, 2);
  assert.equal(durability.fallback.waves, 1);
  assert.equal(durability.fallback.costUnits, 1);
  assert.equal(durability.followUpAvailable, false);
  assert.equal(durability.fallbackDecision, 'reject-no-follow-up');
  assert.equal(durability.unresolvedAim, 'measure-persistence-across-weeks');
  reject(probe(plan => { plan.durability.aim = 'point-in-time-completion'; }), /explicit unresolved aim/);
});

test('original: compare two designs by independent desks, not raw rows, and retain both rationales', () => {
  const { independence } = accept(check());
  assert.equal(independence.unit, 'desk');
  assert.equal(independence.minIndependentUnits, 4);
  assert.deepEqual(independence.eligibleDesigns, ['more-desks']);
  assert.deepEqual(independence.options.map(row => [row.rawN, row.independentUnits, row.eligible, row.reason]), [
    [80, 2, false, 'Repeated appointments come from only two desks.'],
    [12, 6, true, 'Appointments cover six independently assigned desks in this fixture.'],
  ]);
  const { independence: contrast } = accept(probe(({ independence }) => {
    independence.options[0].rawN = 800;
    independence.options[1].independentUnits = 3;
    independence.options[1].reason = 'Only three desks remain in the sensitivity scenario.';
  }));
  assert.deepEqual(contrast.eligibleDesigns, []);
});

test('shared consolidated case: full run stays blocked with baseline exclusion, reason and prospective criteria in the same receipt', () => {
  const receipt = accept(check());
  assert.equal(receipt.pilotRun, 'in-scope-in-fixture');
  assert.equal(receipt.fullRun, 'blocked-by-pilot-only-permission');
  assert.deepEqual(receipt.baselines.find(row => row.id === 'paper-only'), {
    id: 'paper-only', paperRevision: 'desk-paper-r2', codeRevision: 'desk-code-r2', codeStatus: 'unavailable',
    included: false, evidence: 'synthetic-code-inventory-r1', reason: 'Referenced revision is absent from the toy inventory.',
  });
  assert.deepEqual(receipt.outcome.rules, { supportAtLeast: 4, refuteAtMost: 1, otherwise: 'inconclusive' });
  assert.deepEqual(receipt.prospectiveDecisions, decisions);
});

test('input boundary: reject changed bytes with the original pin, duplicate blocks, injected outcome data and oversized input', () => {
  const appended = Buffer.concat([fixture, Buffer.from('\nchanged\n')]);
  reject(check(appended), /review digest mismatch/);
  const duplicated = Buffer.concat([fixture, fixture]);
  reject(check(duplicated, digest(duplicated)), /exactly one plan block/);
  reject(probe(plan => { plan.actualOutcomes = ['on-time']; }), /unexpected plan fields/);
  const oversized = Buffer.alloc(16 * 1024 + 1, 32);
  reject(check(oversized, digest(oversized)), /exceeds 16 KiB/);
});
