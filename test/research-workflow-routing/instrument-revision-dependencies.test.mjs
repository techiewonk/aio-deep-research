import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const checkpoint = 'memory/checkpoint.mjs';
const selector = 'skills/research-workflow-routing/scripts/select-ready-unit.mjs';
const feasibility = 'skills/research-topic-feasibility/scripts/check-handoff.mjs';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => `${JSON.stringify(value, null, 2)}\n`;

// Original fabricated public-aggregate stand-ins, not observations or validated measures.
// Pins are declared separately; fixture changes must not silently re-pin approved evidence.
const proxy = [
  { bytes: 'area,clinic_walk_yes\nfiction-a,2\nfiction-b,3\n', sha256: '66481d6e996e442f4c04f8ce0e8165ebd2addf5bfc2deb20af89e9666488fe3d' },
  { bytes: 'area,clinic_bus_yes\nfiction-a,1\nfiction-b,4\n', sha256: '78eb74c20fa526bcd52791c53ecfa4955cbea4ab1f70bd9303cbd2c1e803a695' },
];
const artifacts = {
  'proxy.csv': proxy[0],
  'collection.txt': { bytes: 'Synthetic acquisition receipt: two aggregate rows from the walking proxy.\n', sha256: '0ddac9954431364a93432936f5c94ec9a6488fa98b0dac3ff83fb41eb4287d5a' },
  'analysis.txt': { bytes: 'Synthetic analysis receipt: schema check only; no health inference.\n', sha256: '5b4ba158b1e0bd93a647a78301275c6bc356111a8068ced1e856bb3be6b73696' },
  'appraisal.txt': { bytes: 'Independent appraisal receipt: fictional source limitations noted.\n', sha256: 'fb305080194325c24090cb17fdcb30bf25264771c03032b10bca1d47daeda6d6' },
};
const files = Object.entries(artifacts).map(([name, { sha256 }]) => ({ name, sha256 }));
const workflowRevision = 'synthetic-survey-1';
const revision = { collect: 'collect-1', analyze: 'analyze-1', appraisal: 'appraisal-1' };
const gateRevision = index => `proxy-${proxy[index].sha256}`;
const approvalFor = (index, decision) => ({ workflowRevision, unitRevision: gateRevision(index), decision });

function worklist(gate, { index = 0, recorded = true, appraisalComplete = recorded, approval = null } = {}) {
  const ids = [gate, 'collect', 'analyze', 'appraisal'];
  const deps = [[], [gate], ['collect'], []];
  const revisions = [gateRevision(index), revision.collect, revision.analyze, revision.appraisal];
  const completed = [recorded, recorded, recorded, appraisalComplete];
  return { schemaVersion: 1, kind: 'unit-worklist', workflowRevision, units: ids.map((id, i) => ({
    id, revision: revisions[i], dependsOn: deps[i], state: completed[i] ? 'complete' : 'pending',
    requiresApproval: i === 0, ...(i === 0 && approval !== null ? { approval } : {}),
    ...(completed[i] ? { completion: { workflowRevision,
      unitRevision: i === 0 ? gateRevision(0) : revisions[i], status: 'checks-recorded', receiptSha256: files[i].sha256,
      dependencies: deps[i].map(dep => {
        const j = ids.indexOf(dep);
        return { id: dep, revision: j === 0 ? gateRevision(0) : revisions[j], receiptSha256: files[j].sha256 };
      }),
    } } : {}),
  })) };
}

function invoke(cli, args, input) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(cli, root)), ...args], { encoding: 'utf8', input });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

function report(result, status = 0) {
  assert.equal(result.status, status, result.stderr || result.stdout);
  assert.equal(result.stderr, '');
  return JSON.parse(result.stdout);
}

function rejected(result, message) {
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

async function workspace(t) {
  const dir = await mkdtemp(join(tmpdir(), 'aio-instrument-revision-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = name => join(dir, name);
  const put = (name, bytes) => writeFile(path(name), bytes);
  for (const [name, { bytes, sha256 }] of Object.entries(artifacts)) {
    assert.equal(sha(bytes), sha256, name);
    await put(name, bytes);
  }
  assert.equal(sha(proxy[1].bytes), proxy[1].sha256);
  async function select(list) {
    const bytes = json(list);
    await put('unit-worklist.json', bytes);
    const out = report(invoke(selector, [path('unit-worklist.json')]));
    assert.equal(out.inputSha256, sha(bytes));
    assert.match(out.scope, /no unit execution, receipt authentication, or authorization/);
    return out;
  }
  return { dir, path, put, select };
}

function assertStates(output, expected, selectedUnit = null) {
  assert.deepEqual(output.units, expected.map(([id, state, waitingOn = []]) => ({ id, state, waitingOn })));
  assert.equal(output.selectedUnit, selectedUnit);
}

function assertRecorded(out, gate) {
  assertStates(out, [[gate, 'complete'], ['collect', 'complete'], ['analyze', 'complete'], ['appraisal', 'complete']]);
}

function assertStale(out, gate, gateState) {
  assertStates(out, [[gate, gateState], ['collect', 'stale-completion', [gate]],
    ['analyze', 'stale-completion', ['collect']], ['appraisal', 'complete']]);
}

test('replacing an approved instrument invalidates collection and preserves independent appraisal', async t => {
  const { select, put } = await workspace(t);
  const v1 = worklist('instrument', { approval: approvalFor(0, 'approved') });
  assertRecorded(await select(v1), 'instrument');
  await put('proxy.csv', proxy[1].bytes);
  const v2 = structuredClone(v1);
  v2.units[0].revision = gateRevision(1);
  assertStale(await select(v2), 'instrument', 'stale-completion');
  // Re-queue, do not rewrite the old approval or dependent receipts.
  v2.units[0].state = 'pending';
  delete v2.units[0].completion;
  assertStale(await select(v2), 'instrument', 'approval-required');
});

function declaration(index, access) {
  return json({ kind: 'r03-feasibility-declaration', schemaVersion: 1,
    shortlistRevision: gateRevision(index), decisionOwner: 'fictional-reviewer',
    criteria: 'Synthetic access screen only; proxy validity unknown.',
    limits: { days: 1, budgetUnits: 0, availableSkills: [] },
    options: [{ id: 'aggregate-survey', revision: gateRevision(index), rank: 1, rankRationale: 'Sole synthetic option.',
      days: 1, budgetUnits: 0, requiredSkills: [], requirements: [{ id: 'aggregate-access', access,
        reason: 'Confirm the pretend public aggregate is usable for the dry run.',
        declaredEvidence: access === 'granted' ? { source: 'synthetic-access-note', revision: gateRevision(index) } : null }],
      r04Review: 'Review intended use; do not infer validity from access.' }],
  });
}
const feasibilityPins = {
  pendingV1: '885b3729ce3f38785e3020d31c7c1d90a00c4f5ff260901c29bac6bdc6a582e2',
  screenedV1: 'cc3dc179885556e6648497e9739b86f3c6c8bc5eada6c9145bf217661e83a17b',
  pendingV2: '50182828a27ed2d17cbe02cfd62a35841cf5bfab2019b35a87aed7ab691c5a0f',
};

test('unreviewed feasibility holds analysis, and a revised proxy cannot inherit the v1 review', async t => {
  const { select, put } = await workspace(t);
  const gate = 'feasibility';
  const pendingV1 = declaration(0, 'unknown');
  const screenedV1 = declaration(0, 'granted');
  const pendingV2 = declaration(1, 'unknown');
  function screen(bytes, pin, index, ready) {
    const out = report(invoke(feasibility, [pin], bytes));
    assert.equal(out.inputSha256, pin);
    assert.equal(out.shortlistRevision, gateRevision(index));
    assert.equal(out.status, ready ? 'preferred-proposed' : 'no-eligible-option');
    assert.deepEqual(out.selected, ready ? { id: 'aggregate-survey', revision: gateRevision(index), rank: 1 } : null);
    assert.equal(out.nextReview.status, ready ? 'proposed' : 'held');
    assert.equal(out.authorization, 'not-verified-or-granted');
    assert.equal(out.scientificRelevance, 'not-evaluated');
    return out;
  }
  screen(pendingV1, feasibilityPins.pendingV1, 0, false);
  const notReviewed = worklist(gate, { recorded: false, approval: approvalFor(0, 'pending') });
  const held = [[gate, 'approval-required'], ['collect', 'waiting-for-dependency', [gate]],
    ['analyze', 'waiting-for-dependency', ['collect']], ['appraisal', 'eligible']];
  assertStates(await select(notReviewed), held, 'appraisal');
  const screened = screen(screenedV1, feasibilityPins.screenedV1, 0, true);
  // A proposed handoff alone does not change readiness; seed a separate mock reviewer decision.
  assertStates(await select(notReviewed), held, 'appraisal');
  const review = { kind: 'synthetic-feasibility-review', workflowRevision: 'synthetic-survey-1',
    unitRevision: 'proxy-66481d6e996e442f4c04f8ce0e8165ebd2addf5bfc2deb20af89e9666488fe3d',
    declarationSha256: 'cc3dc179885556e6648497e9739b86f3c6c8bc5eada6c9145bf217661e83a17b', decision: 'approved' };
  const reviewPin = 'ea0d93770a1021b615e57579677ff8a3ff1ab1bd840fc2fc50792c9bf838d820';
  assert.equal(sha(json(review)), reviewPin);
  assert.equal(review.declarationSha256, screened.inputSha256);
  const { workflowRevision, unitRevision, decision } = review;
  const v1 = worklist(gate, { approval: { workflowRevision, unitRevision, decision } });
  v1.units[0].completion.receiptSha256 = reviewPin;
  v1.units[1].completion.dependencies[0].receiptSha256 = reviewPin;
  assertRecorded(await select(v1), gate);
  await put('proxy.csv', proxy[1].bytes);
  screen(pendingV2, feasibilityPins.pendingV2, 1, false);
  rejected(invoke(feasibility, [feasibilityPins.pendingV2], screenedV1), /SHA-256 does not match/);
  const v2 = structuredClone(v1);
  v2.units[0].revision = gateRevision(1);
  assertStale(await select(v2), gate, 'stale-completion');
  v2.units[0].state = 'pending';
  delete v2.units[0].completion;
  assertStale(await select(v2), gate, 'approval-required');
  v2.units[0].approval = approvalFor(1, 'pending');
  assertStale(await select(v2), gate, 'approval-required');
});

test('exact checkpoint replay preserves only the independent completion after a proxy byte change', async t => {
  const { dir, path, put } = await workspace(t);
  const receipt = { schemaVersion: 1, kind: 'artifact-checkpoint', files };
  const expected = json(receipt);
  const recorded = invoke(checkpoint, ['record', dir, ...files.map(file => file.name)]);
  assert.deepEqual(report(recorded), receipt);
  await put('checkpoint.json', expected);
  const plan = { schemaVersion: 1, kind: 'research-resume-worklist', checkpointSha256: sha(expected), tasks: [
    { id: 'collect', phase: 'R22', owner: 'fixture', deliverable: 'collection', state: 'completed', dependencies: files.slice(0, 2) },
    { id: 'analyze', phase: 'R25', owner: 'fixture', deliverable: 'analysis', state: 'completed', dependencies: files.slice(0, 3) },
    { id: 'appraisal', phase: 'R09', owner: 'fixture', deliverable: 'appraisal', state: 'completed', dependencies: files.slice(3) },
  ] };
  const args = ['resume', dir, path('checkpoint.json'), path('resume.json')];
  const bytes = json(plan);
  await put('resume.json', bytes);
  const unchanged = report(invoke(checkpoint, args));
  assert.equal(unchanged.status, 'resume-worklist-checked');
  assert.deepEqual(unchanged.tasks.map(row => row.status), Array(3).fill('recorded-completion-unchanged'));
  await put('proxy.csv', proxy[1].bytes);
  const stale = report(invoke(checkpoint, args), 1);
  assert.equal(stale.status, 'revalidation-required');
  assert.equal(stale.checkpointSha256, plan.checkpointSha256);
  assert.equal(stale.worklistSha256, sha(bytes));
  assert.equal(stale.next, null);
  const changed = [{ name: 'proxy.csv', reason: 'changed' }];
  assert.deepEqual(stale.tasks.map(({ id, status, blockers }) => [id, status, blockers]), [
    ['collect', 'revalidate', changed], ['analyze', 'revalidate', changed], ['appraisal', 'recorded-completion-unchanged', []],
  ]);
  await put('checkpoint.json', ` ${expected}`);
  rejected(invoke(checkpoint, args), /bound to the exact checkpoint bytes/);
  await put('checkpoint.json', expected);
  await put('resume.json', bytes.replace('"owner": "fixture"', String.raw`"owner": "other", "owner": "fixture"`));
  rejected(invoke(checkpoint, args), /Duplicate JSON object key/);
  await put('resume.json', Buffer.from([0xff]));
  rejected(invoke(checkpoint, args), /UTF-8/i);
});

test('feasibility parsing rejects malformed or ambiguous input even with a matching byte pin', () => {
  const valid = declaration(1, 'unknown');
  for (const [bytes, message] of [
    [valid.replace('"access": "unknown"', String.raw`"access": "granted", "access": "unknown"`), /Duplicate JSON object key/],
    [valid.replace('"rank": 1', '"rank": 1e0'), /exact nonnegative integer tokens/],
    [valid.replace('"access": "unknown"', '"access": "pending"'), /Invalid access state/],
    [valid.replace('"access": "unknown"', '"access": "unknown", "approved": true'), /unexpected fields/],
    [`﻿${valid}`, /without a BOM/],
    [Buffer.from([0xff]), /valid|UTF-8/],
    [' '.repeat(32 * 1024 + 1), /exceeds 32 KiB/],
  ]) {
    rejected(invoke(feasibility, [sha(bytes)], bytes), message);
  }
});
