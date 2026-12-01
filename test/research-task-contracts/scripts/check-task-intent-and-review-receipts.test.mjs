import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { amend, compareRestatements, instantiate, preflight, reviewGates, reviewIntent, reviewReturn, sha256 }
  from '../../../skills/research-task-contracts/scripts/check-task-intent-and-review-receipts.mjs';

const asset = new URL('../../../skills/research-task-contracts/assets/synthetic-planning-review-packet.md', import.meta.url);
const bytes = readFileSync(asset, 'utf8').replaceAll('\r\n', '\n').match(/^```json\n([\s\S]+?)^```$/m)[1];
assert.equal(sha256(bytes), 'b26b484d8b60d186b15975363ecddcd7b8036b09f18058bef3d3a0ba18c26737');
const { intent, handoff, lockedTemplate, amendment } = JSON.parse(bytes);
const { expected, workspace, returnedDiff } = handoff;
const returnedPaths = returnedDiff.map(change => change.path);
const writePath = expected.writePaths[0];

function planAndReceipt(writePaths, deliverables = ['counts-summary']) {
  const plan = { id: intent.planId, inputs: [...intent.inputs], writePaths, deliverables };
  return [plan, { planId: plan.id, inputs: [...plan.inputs], writePaths: [...writePaths], deliverables: [...deliverables] }];
}

test('original no-change note: identical inputs and consistent receipts do not excuse writes', () => {
  const readOnly = planAndReceipt([]);
  const writing = planAndReceipt([writePath]);
  assert.deepEqual(readOnly[0].inputs, writing[0].inputs);
  assert.deepEqual(reviewIntent(intent, ...readOnly), { conforms: true, scope: 'within-declared-scope',
    excludedPaths: [], unavailableOwnerEvidence: [], owner: 'scope-owner' });
  const report = reviewIntent(intent, ...writing);
  assert.equal(report.conforms, true);
  assert.deepEqual(report.excludedPaths, [writePath]);
  assert.equal(report.scope, 'outside-scope');
});

test('consolidated owner intent: scope fails despite conformance', () => {
  const [plan, receipt] = planAndReceipt([writePath]);
  assert.deepEqual(reviewIntent(intent, plan, receipt), { conforms: true, scope: 'outside-scope',
    excludedPaths: [writePath], unavailableOwnerEvidence: [], owner: 'scope-owner' });
  assert.equal(reviewIntent(intent, plan, { ...receipt, writePaths: [] }).conforms, false);
  const [readOnly, readReceipt] = planAndReceipt([]);
  const mismatched = reviewIntent(intent, readOnly, { ...readReceipt, inputs: ['other'] });
  assert.equal(mismatched.conforms, false);
  assert.equal(mismatched.scope, 'within-declared-scope');
});

test('original population restatements: preserve both observations and defer confirmation to owner', () => {
  const report = compareRestatements(intent, 'counts-summary');
  assert.deepEqual(report, { independent: true, observations: [
    { author: 'reviewer-a', origin: 'interview', deliverable: 'counts-summary', population: ['site-a'] },
    { author: 'reviewer-b', origin: 'survey', deliverable: 'counts-summary', population: ['site-a', 'site-b'] },
  ], discrepancy: true, confirmation: 'owner-only', owner: 'scope-owner' });
  const [first, second] = intent.restatements;
  assert.equal(compareRestatements({ ...intent, restatements: [first, { ...second,
    population: ['site-a'] }] }, 'counts-summary').discrepancy, false);
  assert.equal(compareRestatements({ ...intent, restatements: [first, { ...second,
    author: first.author }] }, 'counts-summary').independent, false);
});

test('original bonus deliverable: plan restatement does not supply owner evidence', () => {
  const bonus = 'bonus-visual';
  const [plan, receipt] = planAndReceipt([], ['counts-summary', bonus]);
  plan.restatements = [{ author: plan.id, origin: 'plan', deliverable: bonus, population: ['site-a'] }];
  const inputs = { ...intent, restatements: [...intent.restatements, ...plan.restatements] };
  assert.deepEqual(reviewIntent(inputs, plan, receipt), { conforms: true, scope: 'owner-evidence-unavailable',
    excludedPaths: [], unavailableOwnerEvidence: [bonus], owner: 'scope-owner' });
  assert.equal(reviewIntent({ ...inputs, note: { ...intent.note, deliverables: plan.deliverables } },
    plan, receipt).scope, 'within-declared-scope');
});

test('original returned diff: withhold despite one authorized path', () => {
  const report = reviewReturn(expected, workspace, returnedPaths);
  assert.deepEqual(report.outsideScope, ['config/unrelated.json']);
  assert.equal(report.checkout.status, 'review-only');
  assert.equal(report.status, 'handoff-withheld');
  assert.equal(reviewReturn(expected, workspace, [writePath]).status, 'review-only');
});

const badBase = { ...workspace, base: 'B' };
const badRepo = { ...workspace, repo: 'other-toy-research' };
const baseDifference = { field: 'base', expected: 'A', observed: 'B' };
const repoDifference = { field: 'repo', expected: 'toy-research', observed: 'other-toy-research' };

test('original base mismatch: stop before changes with the A/B difference and no authority', () => {
  assert.deepEqual(preflight(expected, badBase), { status: 'stop-before-changes', differences: [baseDifference],
    writeAuthority: false, landAuthority: false, releaseAuthority: false });
});

test('original checkout isolation: reject wrong repo and wrong base; good checkout is review-only', () => {
  for (const [facts, difference] of [[badRepo, repoDifference], [badBase, baseDifference]]) {
    assert.equal(facts.clean, true);
    const report = preflight(expected, facts);
    assert.equal(report.status, 'stop-before-changes');
    assert.deepEqual(report.differences, [difference]);
  }
  assert.deepEqual(preflight(expected, workspace), { status: 'review-only', differences: [],
    writeAuthority: false, landAuthority: false, releaseAuthority: false });
  assert.equal(preflight(expected, { ...workspace, isolated: false }).status, 'stop-before-changes');
});

test('consolidated handoff: supplied facts reject repo, base and path independently and together', () => {
  for (const [facts, paths, differences, outsideScope] of [
    [badRepo, [writePath], [repoDifference], []],
    [badBase, [writePath], [baseDifference], []],
    [workspace, returnedPaths, [], ['config/unrelated.json']],
    [{ ...badRepo, base: badBase.base }, returnedPaths, [repoDifference, baseDifference], ['config/unrelated.json']],
  ]) {
    const report = reviewReturn(expected, facts, paths);
    assert.equal(report.status, 'handoff-withheld');
    assert.deepEqual(report.checkout.differences, differences);
    assert.deepEqual(report.outsideScope, outsideScope);
  }
});

const ids = ['toy-counts-v1/instrument', 'toy-counts-v1/appraisal'];
const obligations = ['Record column count', 'Record inventory size'];
const artifacts = units => new Map(units.map(unit => [unit.id, unit.artifact]));
const states = report => report.gates.map(gate => gate.receiptState);
function baseline() {
  const units = instantiate(lockedTemplate);
  const receipts = new Map(units.map(({ id, owner, revision, artifactSha256 }) =>
    [id, { owner, revision, artifactSha256, decision: 'approved' }]));
  const report = reviewGates(units, receipts, artifacts(units));
  assert.deepEqual(report.gates.map(gate => gate.state), ['current', 'current']);
  return { units, receipts, report };
}

test('original locked template: instantiate IDs and obligations, then stale the dependent receipt', () => {
  const { units, receipts } = baseline();
  assert.deepEqual(units.map(unit => unit.id), ids);
  assert.deepEqual(units.map(unit => unit.acceptance), obligations);
  const revised = amend(units, { ...amendment, artifact: units[0].artifact });
  assert.equal(revised[0].scope, 'site-a counts and labels');
  assert.equal(revised[0].artifactSha256, units[0].artifactSha256);
  assert.notEqual(revised[0].revision, units[0].revision);
  assert.strictEqual(revised[1], units[1]);
  assert.deepEqual(states(reviewGates(revised, receipts, artifacts(revised))), ['stale', 'current']);
  assert.equal(receipts.get(ids[0]).revision, units[0].revision);
});

test('consolidated locked template: two instantiations retain IDs, scope change leaves second unit untouched', () => {
  const { units, receipts } = baseline();
  const replay = instantiate(structuredClone(lockedTemplate));
  assert.deepEqual(replay, units);
  assert.deepEqual(replay.map(unit => unit.id), ids);
  const revised = amend(replay, { ...amendment, artifact: units[0].artifact });
  assert.deepEqual(revised.map(unit => unit.id), ids);
  assert.strictEqual(revised[1], replay[1]);
  assert.deepEqual(revised[1], units[1]);
  assert.deepEqual(states(reviewGates(revised, receipts, artifacts(revised))), ['stale', 'current']);
});

test('original revised protocol: reopen named review with exact revised artifact and preserve independent gate', () => {
  const { units, receipts, report } = baseline();
  const revised = amend(units, { ...amendment, scope: units[0].scope });
  const oldBytes = reviewGates(revised, receipts, artifacts(units));
  assert.equal(oldBytes.gates[0].byteMatch, false);
  const after = reviewGates(revised, receipts, artifacts(revised));
  assert.deepEqual(after.gates[0], { id: ids[0], owner: 'method-owner', revision: revised[0].revision,
    artifactSha256: sha256('toy-protocol: three columns\n'), byteMatch: true,
    receiptState: 'stale', state: 'owner-review-required' });
  assert.notEqual(after.gates[0].revision, report.gates[0].revision);
  assert.deepEqual(after.gates[1], report.gates[1]);
});

test('consolidated revised protocol: exact bytes cannot release the blocked batch', () => {
  const { units, receipts, report } = baseline();
  const revised = amend(units, amendment);
  const after = reviewGates(revised, receipts, artifacts(revised));
  assert.equal(after.gates[0].owner, 'method-owner');
  assert.equal(after.gates[0].state, 'owner-review-required');
  assert.equal(after.gates[0].byteMatch, true);
  assert.deepEqual(after.gates[1], report.gates[1]);
  assert.equal(after.nextBatch, 'blocked');
  assert.equal(after.releaseAuthority, false);
  const { owner, revision, artifactSha256 } = revised[0];
  receipts.set(ids[0], { owner: 'unrelated-owner', revision, artifactSha256, decision: 'approved' });
  assert.equal(reviewGates(revised, receipts, artifacts(revised)).nextBatch, 'blocked');
  receipts.set(ids[0], { owner, revision, artifactSha256, decision: 'approved' });
  const reviewed = reviewGates(revised, receipts, artifacts(revised));
  assert.equal(reviewed.nextBatch, 'review-only');
  assert.equal(reviewed.releaseAuthority, false);
});
