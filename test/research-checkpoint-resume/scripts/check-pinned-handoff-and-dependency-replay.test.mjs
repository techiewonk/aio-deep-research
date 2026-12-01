import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  planReplay, previewHandoff, previewInventory, readHandoff, searchHandoff,
} from '../../../skills/research-checkpoint-resume/scripts/check-pinned-handoff-and-dependency-replay.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const dummyToken = 'FICTIONAL-DO-NOT-COPY-004';
const artifacts = { 'plan-1': 'Fictional layout plan', 'note-2': 'Fictional open gap' };
const permitted = Object.keys(artifacts);
const checkpoint = JSON.stringify({ schemaVersion: 1, kind: 'artifact-checkpoint', files: permitted.map(name => ({ name, sha256: digest(artifacts[name]) })) });
const checkpointSha256 = digest(checkpoint);
const recipient = { permitted, checkpointSha256 };
function draft() {
  return {
    checkpointSha256, checklist: ['map-gap'], privateNote: dummyToken,
    actions: [
      { id: 'file', rank: 3, label: 'File the layout', state: 'pending', locator: 'plan-1' },
      { id: 'check', rank: 1, label: 'Check the layout spelling', state: 'completed', locator: 'plan-1' },
      { id: 'compare', rank: 2, label: `Compare the layout keys ${dummyToken}`, state: 'pending', locator: 'note-2' },
    ],
    decisions: [
      { id: 'use-outline', state: 'current', rationale: 'The layout outline retains stable labels' },
      { id: 'skip-labels', state: 'rejected', rationale: 'Label loss makes the layout hard to check' },
      { id: 'use-sketch', state: 'superseded', rationale: 'The old layout sketch omitted labels' },
    ],
    observations: [
      { id: 'map-gap', kind: 'blocker', pointer: 'plan-1' },
      { id: 'map-gap', kind: 'blocker', pointer: 'note-2' },
      { id: 'map-gap', kind: 'lesson', pointer: 'plan-1' },
      { id: 'private-detail', kind: 'blocker', pointer: 'restricted-record' },
    ],
    inaccessible: [{ id: 'private-layout', reportTo: 'layout-owner' }],
    questions: [{ id: 'choose-order', text: 'What layout order should be recorded?' }],
  };
}

test('local handoff projection, duplicate preview and recall keep authorization and missing knowledge separate', () => {
  const input = draft();
  const before = JSON.stringify(input);
  const options = { permitted, dummyToken };
  const brief = previewHandoff(input, options);
  const restored = JSON.parse(JSON.stringify(brief));
  assert.equal(restored.redactionOccurred, true);
  assert.ok(!JSON.stringify(restored).includes(dummyToken));
  assert.deepEqual(restored.observations, [
    { id: 'map-gap', kind: 'blocker', pointers: ['note-2', 'plan-1'] },
    { id: 'map-gap', kind: 'lesson', pointers: ['plan-1'] },
  ]);
  assert.equal(restored.decisions.find(row => row.state === 'rejected').rationale, 'Label loss makes the layout hard to check');
  const full = readHandoff(restored, recipient);
  assert.equal(full.next.id, 'compare');
  assert.equal(full.next.locator, 'note-2');
  assert.deepEqual(full.restrictions, [{ id: 'private-layout', status: 'inaccessible', reportTo: 'layout-owner' }]);
  assert.deepEqual(full.blockers, [{ id: 'map-gap', status: 'open' }]);
  assert.equal(full.ready, true);
  const missingDraft = { ...input, observations: input.observations.filter(row => row.kind !== 'blocker') };
  const missing = previewHandoff(missingDraft, options);
  assert.equal(missing.checkpointSha256, restored.checkpointSha256);
  const incomplete = readHandoff(missing, recipient);
  assert.deepEqual(incomplete.next, full.next);
  assert.deepEqual(incomplete.blockers, [{ id: 'map-gap', status: 'unknown' }]);
  assert.equal(incomplete.ready, false);
  const hits = searchHandoff(restored, 'layout');
  assert.deepEqual(hits.decisions, [{ id: 'use-outline', state: 'current', rationale: 'The layout outline retains stable labels' }]);
  assert.deepEqual(hits.pendingActions.map(row => row.id), ['compare', 'file']);
  assert.deepEqual(hits.questions.map(row => row.id), ['choose-order']);
  assert.equal(JSON.stringify(input), before);
});

test('exact checkpoint digest does not substitute for a pending rationale locator', () => {
  const input = draft();
  delete input.actions.find(row => row.id === 'compare').locator;
  const brief = previewHandoff(input, { permitted, dummyToken });
  assert.equal(brief.checkpointSha256, digest(checkpoint));
  const report = readHandoff(brief, recipient);
  assert.deepEqual(report.completed, ['check']);
  assert.deepEqual(report.notRecoverable, ['compare']);
  assert.equal(report.next, null);
  assert.equal(report.ready, false);
  const stale = readHandoff(brief, { ...recipient, checkpointSha256: digest(checkpoint + '\n') });
  assert.deepEqual(stale.notRecoverable, ['compare', 'file']);
});

const makeStage = (id, inputs = [], edges = []) => ({
  id, outputType: 'list', paramsSha256: digest('default'), environmentSha256: digest('local'), inputs, edges,
});
const stageA = makeStage('A', ['tile']);
const stageB = makeStage('B', [], [{ from: 'A', type: 'list' }]);
const stageC = makeStage('C', ['frame']);
const stages = [stageB, stageA, stageC];
const catalog = [{ id: 'tile', sha256: digest('square') }, { id: 'frame', sha256: digest('circle') }];
const receipts = rows => rows.map(({ id, inputSha256 }) => ({ id, inputSha256, receiptSha256: digest(`${id}: prior receipt`) }));
const statusById = result => Object.fromEntries(result.rows.map(row => [row.id, row.status]));
const seedReceipts = (graph, sources) => {
  const upstream = graph.filter(row => !row.edges.length);
  const partial = receipts(planReplay(upstream, sources).rows);
  return receipts(planReplay(graph, sources, partial).rows);
};

test('catalog change reopens only the owning branch and preserves the independent receipt', () => {
  const prior = seedReceipts(stages, catalog);
  assert.equal(planReplay(stages, catalog, prior).status, 'reuse-candidates-only');
  const changed = [{ id: 'tile', sha256: digest('triangle') }, catalog[1]];
  const result = planReplay(stages, changed, prior);
  assert.deepEqual(statusById(result), { A: 'reopen', B: 'reopen', C: 'reusable' });
  const retained = result.rows.find(row => row.id === 'C');
  assert.deepEqual(retained.inputs, [['frame', catalog[1].sha256]]);
  assert.strictEqual(retained.priorReceipt, prior.find(row => row.id === 'C'));
  assert.equal(retained.inputSha256, retained.priorReceipt.inputSha256);
});

test('typed dependencies reject mismatches, propagate failure, and reopen only aggregation descendants', () => {
  const imported = makeStage('import', ['tile']);
  const aggregate = makeStage('aggregate', [], [{ from: 'import', type: 'list' }]);
  const report = makeStage('report', [], [{ from: 'aggregate', type: 'list' }]);
  const graph = [report, imported, aggregate];
  const importReceipt = receipts(planReplay([imported], catalog).rows);
  const aggregateReceipt = receipts(planReplay([imported, aggregate], catalog, importReceipt).rows);
  const prior = receipts(planReplay(graph, catalog, aggregateReceipt).rows);
  assert.equal(planReplay(graph, catalog, prior).status, 'reuse-candidates-only');
  const invalid = { ...report, edges: [{ from: 'aggregate', type: 'text' }] };
  assert.throws(() => planReplay([invalid, imported, aggregate], catalog, prior), /type-incompatible edge for report/);
  const failed = planReplay(graph, catalog, prior, ['import']);
  assert.deepEqual(statusById(failed), { import: 'failed', aggregate: 'skipped', report: 'skipped' });
  assert.equal(failed.status, 'incomplete');
  const changed = planReplay([report, imported, { ...aggregate, paramsSha256: digest('new setting') }], catalog, prior);
  assert.deepEqual(statusById(changed), { import: 'reusable', aggregate: 'reopen', report: 'reopen' });
  assert.deepEqual(changed.rows.find(row => row.id === 'import').inputs, [['tile', catalog[0].sha256]]);
  assert.strictEqual(changed.rows.find(row => row.id === 'import').priorReceipt, prior.find(row => row.id === 'import'));
  assert.throws(() => planReplay([{ ...imported, edges: [{ from: 'report', type: 'list' }] }, aggregate, report], catalog), /Cyclic/);
});

test('approved memory inventory preview separates stale, broken and unprocessed and never writes notes', () => {
  const records = [
    { id: 'note-a', identity: 'shape', approved: true, tags: ['new'], links: [{ id: 'tile', sha256: catalog[0].sha256 }] },
    { id: 'note-b', identity: 'shape', approved: true, tags: [], links: [{ id: 'removed', sha256: digest('removed') }] },
    { id: 'note-c', identity: 'draft', approved: false, tags: ['new'], links: [{ id: 'draft-only', sha256: digest('draft before') }] },
  ];
  const sources = [{ id: 'tile', sha256: digest('changed') }, { id: 'draft-only', sha256: digest('draft after') }];
  const captures = [{ id: 'unlinked' }, { id: 'tile' }];
  const originals = [records, sources, captures].map(rows => digest(JSON.stringify(rows)));
  const expected = { mode: 'preview-only', stale: [{ note: 'note-a', source: 'tile' }], dangling: [{ note: 'note-b', source: 'removed' }],
    unprocessed: ['unlinked'], mergeProposals: [{ identity: 'shape', notes: ['note-a', 'note-b'] }], search: ['shape'] };
  const old = [{ ...records[0], tags: ['old'] }, ...records.slice(1)];
  assert.deepEqual(previewInventory(old, sources, captures, 'old').search, ['shape']);
  assert.deepEqual(previewInventory(old, sources, captures, 'new').search, []);
  assert.deepEqual(previewInventory(records, sources, captures, 'old').search, []);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(previewInventory(records, sources, captures, 'new'), expected);
    assert.deepEqual([records, sources, captures].map(rows => digest(JSON.stringify(rows))), originals);
  }
});
