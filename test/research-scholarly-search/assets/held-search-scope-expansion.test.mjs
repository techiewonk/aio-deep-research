import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parsePinnedRecord } from '../../../skills/research-task-contracts/scripts/check-revision-bound-slice-evidence.mjs';

const asset = new URL('../../../skills/research-scholarly-search/assets/held-search-scope-expansion.md', import.meta.url);
const document = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(asset));
function block(label) {
  const matches = [...document.matchAll(new RegExp(`^\\x60{3}json ${label}\\r?\\n([^\\r\\n]+)\\r?\\n\\x60{3}$`, 'gm'))];
  assert.equal(matches.length, 1, `expected one compact fixture block for ${label}`);
  return Buffer.from(matches[0][1]);
}

// The fixture pins are stored outside the Markdown asset and are never derived from
// its bytes during a positive replay. The synthetic approval has its own pin.
const heldPin = 'd1bb9f25060f30345b88522cd319a301bb0575f4fb354a4c44d533c2a1fdd0e1';
const stagePin = 'cde8a1ec29d0b3e8d8ea66828d96c666011bf63f3b6c3d6023b5c81ad8fe62e5';
const approvalPin = 'cd0ea6de858b3b0d9ca6fd15345a2760e646f00a39f387f6dbf405a5f41557a2';
const held = { bytes: block('held-scope'), pin: heldPin };
const stage = { bytes: block('staged-metadata'), pin: stagePin };
const approval = {
  bytes: Buffer.from(`{"schemaVersion":1,"decision":"approve","from":"held-only","to":"held-plus-staged","source":"staged-index","heldSha256":"${heldPin}","stagedSha256":"${stagePin}"}`),
  pin: approvalPin,
};
const parse = ({ bytes, pin }) => parsePinnedRecord(bytes, pin);
const identity = ({ id, revision }) => JSON.stringify([id, revision]);
const facts = ({ title, scenario, layer }) => JSON.stringify([title, scenario, layer]);
const token = value => typeof value === 'string' && value.length > 0 && value.length <= 32 && !/[^a-z0-9-]/u.test(value);
const layerName = value => ['physical', 'link'].includes(value);

function shape(row, ...keys) {
  assert.ok(row && typeof row === 'object' && !Array.isArray(row) &&
    Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key)), 'unexpected or missing fields');
}

function bounded(rows) {
  assert.ok(Array.isArray(rows) && rows.length <= 16, 'expected at most 16 rows');
  return rows;
}

// Reference replay for the worked example only. All inputs are already-held bytes;
// no fetch callback, provider, path or URL is accepted by this function.
function replay(heldInput, stageInput, authorization) {
  const plan = parse(heldInput);
  const staged = parse(stageInput);
  shape(plan, 'schemaVersion', 'scope', 'scenarios', 'studies');
  shape(staged, 'schemaVersion', 'source', 'studies');
  assert.ok(plan.schemaVersion === 1 && plan.scope === 'held-only' && staged.schemaVersion === 1 && token(staged.source),
    'invalid scope or stage');

  let scope = plan.scope;
  if (authorization !== undefined) {
    const record = parse(authorization);
    shape(record, 'schemaVersion', 'decision', 'from', 'to', 'source', 'heldSha256', 'stagedSha256');
    assert.ok(record.schemaVersion === 1 && record.decision === 'approve' && record.from === plan.scope &&
      record.to === 'held-plus-staged' && record.source === staged.source &&
      record.heldSha256 === heldInput.pin && record.stagedSha256 === stageInput.pin, 'approval does not match exact scope change');
    scope = record.to;
  }

  const scenarios = new Map();
  for (const row of bounded(plan.scenarios)) {
    shape(row, 'id', 'layer');
    assert.ok(token(row.id) && layerName(row.layer) && !scenarios.has(row.id), 'invalid or duplicate scenario');
    scenarios.set(row.id, row.layer);
  }

  const active = new Map(), stagedOnly = [];
  for (const [tier, studies] of [['held', plan.studies], ['staged', staged.studies]]) {
    const seen = new Set();
    for (const row of bounded(studies)) {
      shape(row, 'id', 'revision', 'title', 'scenario', 'layer', 'origin');
      const { origin, ...study } = row;
      const key = identity(study);
      assert.ok(token(study.id) && token(study.revision) && token(origin) &&
        typeof study.title === 'string' && study.title.length > 0 && study.title.length <= 80 && !/[^ -~]/u.test(study.title) &&
        scenarios.has(study.scenario) && scenarios.get(study.scenario) === study.layer && !seen.has(key) &&
        (tier === 'staged' ? origin === staged.source : origin !== staged.source), 'invalid or duplicate study row');
      seen.add(key);
      const existing = active.get(key);
      if (existing) {
        assert.equal(facts(existing), facts(study), 'conflicting metadata for exact revision');
        existing.origins.push({ tier, origin });
      } else if (tier === 'held' || scope === 'held-plus-staged') {
        active.set(key, { ...study, origins: [{ tier, origin }] });
      } else {
        stagedOnly.push({ ...study, origin });
      }
    }
  }

  const studies = [...active.values()];
  const covered = new Set(studies.map(row => row.scenario));
  const uncovered = [...scenarios].filter(([id]) => !covered.has(id)).map(([id, layer]) => ({ id, layer }));
  return { scope, studies, stagedOnly, uncovered };
}

const repin = bytes => ({ bytes, pin: createHash('sha256').update(bytes).digest('hex') });
const edit = (input, change) => repin(Buffer.from(JSON.stringify(change(parse(input)))));
const gap = [{ id: 'failover', layer: 'link' }];

test('held-only coverage keeps both exact origins, two layers, and one uncovered scenario', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('must not fetch'));
  const report = replay(held, stage);
  assert.equal(report.scope, 'held-only');
  assert.deepEqual(report.studies.map(({ id, revision, layer, scenario, origins }) => [id, revision, layer, scenario, origins]), [
    ['toy-a', 'v1', 'physical', 'steady-link', [{ tier: 'held', origin: 'held-notes' }, { tier: 'staged', origin: 'staged-index' }]],
    ['toy-b', 'v1', 'link', 'shared-channel', [{ tier: 'held', origin: 'held-export' }]],
  ]);
  assert.deepEqual(report.uncovered, gap);
  assert.deepEqual(report.stagedOnly.map(row => row.id), ['toy-c']);
  assert.equal(fetch.mock.callCount(), 0);
});

test('separately pinned exact approval admits only staged metadata without fetching or changing the baseline', t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('must not fetch'));
  const baseline = replay(held, stage);
  const snapshot = structuredClone(baseline);
  const widened = replay(held, stage, approval);
  assert.equal(widened.scope, 'held-plus-staged');
  assert.deepEqual(widened.studies, [...snapshot.studies, {
    id: 'toy-c', revision: 'v1', title: 'Toy failover study', scenario: 'failover', layer: 'link',
    origins: [{ tier: 'staged', origin: 'staged-index' }],
  }]);
  assert.deepEqual(widened.stagedOnly, []);
  assert.deepEqual(widened.uncovered, []);
  assert.deepEqual(baseline, snapshot);
  assert.deepEqual(replay(held, stage), snapshot);
  assert.equal(fetch.mock.callCount(), 0);
});

test('approval cannot be implicit, transferred, broadened, or modified under its previous pin', () => {
  const wrong = { decision: 'deny', from: 'anything', to: 'all', source: 'other-index', heldSha256: stagePin, stagedSha256: heldPin };
  for (const [key, value] of Object.entries(wrong)) {
    assert.throws(() => replay(held, stage, edit(approval, row => ({ ...row, [key]: value }))), /approval does not match/);
  }
  assert.throws(() => replay(held, stage, edit(approval, row => ({ ...row, allowFetch: true }))), /unexpected or missing/);
  const edited = edit(approval, row => ({ ...row, decision: 'deny' }));
  assert.throws(() => replay(held, stage, { ...edited, pin: approvalPin }), /pin mismatch/);
  assert.throws(() => replay(held, edit(stage, row => ({ ...row, studies: row.studies.slice(0, 1) })), approval), /approval does not match/);
  assert.throws(() => replay(held, stage, { bytes: approval.bytes }), /pin mismatch/);
  assert.deepEqual(replay(held, stage).uncovered, gap);
});

test('same study ID at another revision is not an exact duplicate and conflicts fail closed', () => {
  const stageWith = fields => edit(stage, row => ({ ...row, studies: [{ ...row.studies[0], ...fields }, row.studies[1]] }));
  const report = replay(held, stageWith({ revision: 'v2' }));
  assert.deepEqual(report.studies[0].origins, [{ tier: 'held', origin: 'held-notes' }]);
  assert.deepEqual(report.stagedOnly.map(({ id, revision }) => [id, revision]), [['toy-a', 'v2'], ['toy-c', 'v1']]);
  assert.deepEqual(report.uncovered, gap);
  assert.throws(() => replay(held, stageWith({ title: 'Conflicting title' })), /conflicting metadata/);
});

test('pins and strict parsing reject ambiguous, wrong, oversized or malformed inputs', () => {
  assert.throws(() => replay({ ...held, pin: stagePin }, stage), /pin mismatch/);
  for (const bytes of [Buffer.from('{"schemaVersion":1,"schemaVersion":1}'), Buffer.from([0xff]),
    Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), held.bytes])]) {
    assert.throws(() => replay(repin(bytes), stage), /compact UTF-8 JSON/);
  }
  assert.throws(() => replay(held, repin(Buffer.alloc(16 * 1024 + 1))), /at most 16 KiB/);
  assert.throws(() => replay(edit(held, row => ({ ...row, scope: 'held-plus-staged' })), stage), /invalid scope/);
  assert.throws(() => replay(held, edit(stage, row => ({ ...row, studies: Array(17).fill(row.studies[0]) }))), /at most 16 rows/);
});
