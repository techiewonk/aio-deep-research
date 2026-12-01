import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { previewHandoff, readHandoff } from '../../skills/research-checkpoint-resume/scripts/check-pinned-handoff-and-dependency-replay.mjs';
import {
  compareRevisions, reconstructRun, replayToy, resumeReview,
} from '../../skills/research-checkpoint-resume/scripts/check-checkpoint-replay-and-resume-evidence.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const artifact = (id, text) => ({ id, text, sha256: sha(text) });
const tally = artifact('tile-counts', '2,3,4');
const malformed = artifact(tally.id, '2,missing,4');
const graph = [
  { id: 'fit', op: 'fit-total', inputs: [], edges: [{ from: 'read', type: 'numeric-table' }] },
  { id: 'read', op: 'read-table', inputs: [tally.id], edges: [] },
];

function checkReceiptDigest({ receiptSha256, ...record }) {
  assert.equal(receiptSha256, sha(JSON.stringify(record)));
}

test('two pinned blocks record the upstream failure and skipped fit with no passing summary', () => {
  const report = replayToy(graph, [malformed]);
  const [read, fit] = report.rows;
  assert.equal(report.rows.length, 2);
  assert.deepEqual([read.id, read.status, read.reason, read.result], ['read', 'failed', 'invalid-numeric-table', null]);
  assert.deepEqual(read.pins, { catalog: [[tally.id, sha(malformed.text)]], paramsSha256: sha('read-table'),
    environmentSha256: sha('steward-tail-10:bounded-in-memory-operators-v1'), upstream: [] });
  assert.deepEqual([fit.id, fit.status, fit.reason, fit.result, fit.blockedBy], ['fit', 'skipped', 'upstream-incomplete', null, ['read']]);
  assert.deepEqual(fit.pins.upstream, [['read', read.receiptSha256]]);
  report.rows.forEach(checkReceiptDigest);
  assert.equal(report.summary, null);
  assert.throws(() => replayToy(graph, [{ ...malformed, sha256: tally.sha256 }]), /catalog pin/);
});

test('text-summary cannot feed numeric fit; valid replay yields the same exact per-node receipts', () => {
  assert.throws(() => replayToy([graph[0], { ...graph[1], op: 'summarize' }], [tally]), /type-incompatible edge for fit/);
  const first = replayToy(graph, [tally]);
  const second = replayToy(structuredClone(graph), [structuredClone(tally)]);
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(first.rows), JSON.stringify(second.rows));
  const [read, fit] = first.rows;
  assert.deepEqual(first.rows.map(row => [row.id, row.status, row.result]), [
    ['read', 'completed', [2, 3, 4]], ['fit', 'completed', 9],
  ]);
  assert.deepEqual(read.pins.catalog, [[tally.id, tally.sha256]]);
  assert.deepEqual(fit.pins.upstream, [['read', read.receiptSha256]]);
  first.rows.forEach(checkReceiptDigest);
  assert.deepEqual(first.summary, { status: 'fixture-pass' });
  const revised = replayToy(graph, [artifact(tally.id, '2,3,5')]);
  assert.notEqual(revised.rows[0].receiptSha256, read.receiptSha256);
  assert.notEqual(revised.rows[1].receiptSha256, fit.receiptSha256);
});

const inspected = artifact('tile-note', 'Three tiles were labeled.');
const unread = artifact('frame-note', 'Frames were stored separately.');
const question = 'Do the notes account for all frames?';
const oldExport = sha('old tile export');
const stableExport = sha('frame export');
const review = {
  queries: [{ id: 'find-tiles', state: 'completed' }, { id: 'find-frames', state: 'failed' }],
  screening: [{ id: 'screen-tiles', exportId: 'tiles', sha256: oldExport },
    { id: 'screen-frames', exportId: 'frames', sha256: stableExport }],
  exports: new Map([['tiles', sha('new tile export')], ['frames', stableExport]]),
  sources: [inspected, unread], inspections: [{ id: inspected.id, sha256: inspected.sha256, locator: 'tile-note#labels' }],
  question, readBudget: 0,
};

test('resume journal skips inspected and completed work, reopens dependent screening and records a budget stop', () => {
  assert.deepEqual(resumeReview(review), {
    queries: [{ id: 'find-tiles', action: 'skip' }, { id: 'find-frames', action: 'keep-open' }],
    screening: [{ id: 'screen-tiles', action: 'reopen' }, { id: 'screen-frames', action: 'unchanged' }],
    sources: [{ id: inspected.id, sha256: inspected.sha256, action: 'skip-inspected', locator: 'tile-note#labels' },
      { id: unread.id, sha256: unread.sha256, action: 'keep-unread' }],
    question: { text: question, state: 'unanswered' }, stopReason: 'read-budget',
  });
  const planned = resumeReview({ ...review, readBudget: 1 });
  assert.deepEqual(planned.sources.map(row => row.action), ['skip-inspected', 'inspect-next']);
  assert.equal(planned.stopReason, null);
  assert.equal(planned.question.state, 'unanswered');
  const revised = resumeReview({ ...review, sources: [artifact(inspected.id, 'Labels revised.'), unread] });
  assert.deepEqual(revised.sources.map(row => row.action), ['keep-unread', 'keep-unread']);
});

test('hash-valid checkpoint with a generic next step and no rationale locator is not handoff-ready', () => {
  const checkpoint = JSON.stringify({ schemaVersion: 1, kind: 'artifact-checkpoint', files: [
    { name: 'tile-note.md', sha256: inspected.sha256 },
  ] });
  const checkpointSha256 = sha(checkpoint);
  assert.equal(JSON.parse(checkpoint).files[0].sha256, sha(inspected.text));
  const permitted = ['tile-note#labels'];
  const draft = { checkpointSha256, checklist: [], decisions: [], observations: [], inaccessible: [], questions: [], actions: [
    { id: 'check-counts', rank: 1, label: 'Check the tile counts', state: 'completed', locator: permitted[0] },
    { id: 'next', rank: 2, label: 'Continue review', state: 'pending' },
  ] };
  const context = { permitted, checkpointSha256 };
  const brief = previewHandoff(draft, context);
  assert.equal(brief.checkpointSha256, checkpointSha256);
  const held = readHandoff(brief, context);
  assert.deepEqual(held.completed, ['check-counts']);
  assert.deepEqual(held.notRecoverable, ['next']);
  assert.equal(held.next, null);
  assert.equal(held.ready, false);
  const bounded = { ...draft, actions: [draft.actions[0], { ...draft.actions[1], label: 'Compare the frame note', locator: permitted[0] }] };
  assert.equal(readHandoff(previewHandoff(bounded, context), context).ready, true);
});

test('R32 return reconstructs recorded gates but cannot reuse a stale return decision', () => {
  const scope = { revision: 'toy-r2', evidenceSha256: sha('tile evidence r2') };
  const route = { from: 'R32', to: 'evidence-review' };
  const current = { ...scope, ...route, id: 'return-2', kind: 'return', locator: 'route-note#missing-frame' };
  const stale = { ...current, id: 'return-1', revision: 'toy-r1', evidenceSha256: sha('tile evidence r1') };
  const oldEvidence = { ...current, id: 'return-old-evidence', evidenceSha256: stale.evidenceSha256 };
  const events = [
    { ...scope, id: 'e1', kind: 'gate', gate: 'evidence-review', state: 'completed', locator: 'gate-note#evidence' },
    { ...scope, id: 'e2', kind: 'gate', gate: 'optional-layout', state: 'skipped', locator: 'gate-note#layout' },
    { ...scope, id: 'e3', kind: 'gate', gate: 'R32', state: 'completed', locator: 'gate-note#interpretation' },
  ];
  const check = events => reconstructRun({ ...scope, returnRoute: route, events });
  const brief = check([...events, current, stale, oldEvidence]);
  assert.deepEqual(brief.gates, events.map(({ gate, state, locator, id: eventId }) => ({ gate, state, locator, eventId })));
  assert.deepEqual(brief.currentReturn, { id: current.id, ...route, locator: current.locator });
  assert.deepEqual(brief.rejectedReturns, [stale, oldEvidence].map(({ id }) => ({ id, reason: 'stale-binding' })));
  assert.equal(check([...events, stale]).currentReturn, null);
  const replaced = check([...events, current, { ...events[2], id: 'e4' }]);
  assert.equal(replaced.currentReturn, null);
  assert.deepEqual(replaced.rejectedReturns, [{ id: current.id, reason: 'source-gate-not-current' }]);
});

test('two pinned snapshots separate an artifact rename from a changed result without inferring a prior decision', () => {
  const pin = snapshot => {
    const bytes = JSON.stringify(snapshot);
    return { bytes, sha256: sha(bytes) };
  };
  const stable = { id: 'layout', sha256: sha('tile diagram') };
  const before = pin({ revision: 'toy-r1', artifacts: [{ ...stable, name: 'layout.txt' }], result: '8 tiles' });
  const after = pin({ revision: 'toy-r2', artifacts: [{ ...stable, name: 'tile-layout.txt' }], result: '9 tiles' });
  assert.deepEqual(compareRevisions(before, after), {
    before: { revision: 'toy-r1', sha256: before.sha256 }, after: { revision: 'toy-r2', sha256: after.sha256 },
    artifactDeltas: [{ id: 'layout', kind: 'renamed', from: 'layout.txt', to: 'tile-layout.txt' }],
    resultDelta: { kind: 'result-changed', fromSha256: sha('8 tiles'), toSha256: sha('9 tiles') }, priorDecision: 'unknown',
  });
  assert.throws(() => compareRevisions(before, { ...after, bytes: `${after.bytes}\n` }), /Invalid revision pin/);
});
