import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { compareDatedDiscovery } from '../../skills/research-scholarly-search/scripts/check-dated-discovery-delta.mjs';
import { replayResumableDiscovery } from '../../skills/research-scholarly-search/scripts/check-resumable-discovery-replay.mjs';

const encode = data => Buffer.from(JSON.stringify(data) + '\n');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const row = (nativeId, version, day, reason = 'category-match') => ({
  nativeId, version, date: `2026-07-${day}`, title: `Synthetic ${nativeId} v${version}`, reason,
});
const page = (number, hasMore, ...rows) => ({ number, hasMore, rows });
const feed = (id, pages, failure = null) => ({ id, source: 'paper-toy', query: `cubicles:${id}`, pages, failure });
const repeat = row('repeat', 1, '11');
const baseline = {
  capturedOn: '2026-07-13', window: { from: '2026-07-06', through: '2026-07-13' },
  feeds: [feed('tiles', [page(1, false, repeat, row('grid', 1, '09'))])], enrichment: [],
};
const failure = { code: 'timeout', detail: 'Synthetic capture failed before any page.' };
const current = {
  capturedOn: '2026-07-18', window: { from: '2026-07-11', through: '2026-07-17' },
  feeds: [feed('tiles', [page(1, true, repeat, row('outside', 1, '10'))]), feed('mosaics', [], failure)], enrichment: [],
};
// Fixed digests established independently of the replay checker.
const baselinePin = '5a7138e89fd4a1dc5802ecd023f8084535fe5b1800072b55bad174bc83afbe4d';
const currentPin = '8160c4d070d2fc7d8d16dd683d2acdfd33899ebe68e7a5116650dc17a285a978';
const continuation = {
  checkpoint: { currentSha256: currentPin, feed: 'tiles', afterPage: 1, nextCursor: 'tile/a+Q=' },
  heldResponse: { requestedCursor: 'tile/a+Q=', nextCursor: 'tile/b+R=',
    page: page(2, true, row('grid', 2, '15', 'title-match'), row('tray', 1, '17')) },
};
const continuationPin = 'e20203a0651883f9e52999c8c2a3501ca1ef3709ee434cad20217de361912574';
const runPin = '952e66014656c205b6e8590e7368fae8fc9e702af4eb76720c06516d49e188fd';
const abstract = { scope: 'abstract-only', locator: 'synthetic tray abstract, sentence 1', text: 'The example tray holds four square tiles.' };
const assessment = [
  { runSha256: runPin, source: 'paper-toy', nativeId: 'grid', version: 2, score: 60, reason: 'Shows grid alignment.', enrichment: null },
  { runSha256: runPin, source: 'paper-toy', nativeId: 'tray', version: 1, score: 85, reason: 'Direct match for tray layout.', enrichment: abstract },
];
const assessmentPin = 'b92485bccaec63a7f4f83efa1b3e486a1b2719bb1ea01c125c1447493cb7da16';

const inputs = {
  baseline: { bytes: encode(baseline), sha256: baselinePin },
  current: { bytes: encode(current), sha256: currentPin },
  continuation: { bytes: encode(continuation), sha256: continuationPin },
  assessment: { bytes: encode(assessment), sha256: assessmentPin },
};
const replay = () => replayResumableDiscovery(inputs);
const modified = (name, change) => {
  const data = JSON.parse(inputs[name].bytes.toString('utf8'));
  change(data);
  const bytes = encode(data);
  return { ...inputs, [name]: { bytes, sha256: sha(bytes) } };
};

test('four held inputs and the replay run have fixed exact pins', () => {
  for (const [name, { bytes, sha256 }] of Object.entries(inputs)) {
    assert.equal(sha(bytes), sha256);
    const altered = Buffer.concat([bytes, Buffer.from(' ')]);
    assert.throws(() => replayResumableDiscovery({ ...inputs, [name]: { bytes: altered, sha256 } }),
      new RegExp(`${name}: SHA-256 mismatch`));
  }
  assert.equal(replay().runSha256, runPin);
  assert.equal(replay().assessmentSha256, assessmentPin);
});

test('7e12a1632119 original: apply a held response at the saved cursor and leave that feed incomplete', () => {
  const before = compareDatedDiscovery(inputs.baseline.bytes, baselinePin, inputs.current.bytes, currentPin);
  assert.deepEqual([before.new, before.revised], [[], []]);
  assert.deepEqual(before.snapshots[1].feeds[0].pages.map(p => p.number), [1]);
  const report = replay();
  assert.deepEqual(report.replay, {
    continuationSha256: continuationPin, checkpoint: continuation.checkpoint, requestedCursor: 'tile/a+Q=',
    receivedPage: 2, nextCursor: 'tile/b+R=', state: 'incomplete',
  });
  assert.deepEqual(report.snapshots[1].feeds[0].pages, [
    { number: 1, hasMore: true, rowCount: 2 }, { number: 2, hasMore: true, rowCount: 2 },
  ]);
  assert.deepEqual(report.new.map(({ nativeId, version, page }) => [nativeId, version, page]), [['tray', 1, 2]]);
  assert.deepEqual(report.revised.map(({ nativeId, version, page }) => [nativeId, version, page]), [['grid', 2, 2]]);
  assert.deepEqual(report.repeated.map(({ nativeId, version }) => [nativeId, version]), [['repeat', 1]]);
  assert.deepEqual(report.snapshots[1].feeds.filter(f => f.failure).map(f => [f.id, f.state, f.failure]), [['mosaics', 'failed', failure]]);
  assert.match(report.rankBasis, /current-run relevance score descending/);
  assert.deepEqual(inputs.current.bytes, encode(current));
});

test('an entry emitted in the previous digest is suppressed while the resumed feed remains incomplete', () => {
  const earlier = {
    capturedOn: '2026-07-10', window: { from: '2026-07-01', through: '2026-07-10' },
    feeds: [feed('tiles', [page(1, false, row('grid', 1, '09'))])], enrichment: [],
  };
  const previous = compareDatedDiscovery(encode(earlier), '2c444fa6074a92dc0e29159fb0edc5d093e67c6f035dade049e02bf1a982cd51',
    inputs.baseline.bytes, baselinePin);
  const keys = hits => hits.map(({ nativeId, version }) => [nativeId, version]);
  assert.deepEqual(keys(previous.new), [['repeat', 1]]);
  const report = replay();
  assert.equal(previous.snapshots[1].sha256, report.snapshots[0].sha256);
  assert.deepEqual(keys(report.repeated), keys(previous.new));
  assert.deepEqual(keys(report.new), [['tray', 1]]);
  assert.deepEqual(keys(report.revised), [['grid', 2]]);
  assert.ok(report.outOfWindow.some(hit => hit.snapshot === 'current' && hit.nativeId === 'outside'));
  assert.equal(report.replay.state, 'incomplete');
  assert.deepEqual(report.snapshots[1].feeds.map(({ id, state }) => [id, state]), [['tiles', 'incomplete'], ['mosaics', 'failed']]);
  assert.match(report.rankBasis, /current-run relevance score descending/);
});

test('a repinned restart, wrong snapshot, wrong feed, or cursor mismatch cannot pass as continuation', () => {
  for (const [change, error] of [
    [x => { x.checkpoint.currentSha256 = baselinePin; }, /different current snapshot/],
    [x => { x.checkpoint.feed = 'mosaics'; }, /incomplete feed/],
    [x => { x.checkpoint.afterPage = 0; }, /last held page/],
    [x => { x.heldResponse.requestedCursor = 'tile/foreign'; }, /saved cursor/],
    [x => { x.heldResponse.page.number = 1; }, /advance one page/],
    [x => { x.heldResponse.nextCursor = null; }, /inconsistent next cursor/],
    [x => { x.heldResponse.nextCursor = x.checkpoint.nextCursor; }, /inconsistent next cursor/],
  ]) assert.throws(() => replayResumableDiscovery(modified('continuation', change)), error);
});

test('f09bc5fb0d02 original: bind per-revision relevance to this run and mark supplied enrichment abstract-only', () => {
  const report = replay();
  assert.deepEqual(report.new.map(h => [h.nativeId, h.version, h.rank, h.relevance]), [
    ['tray', 1, 1, { runSha256: runPin, score: 85, reason: 'Direct match for tray layout.' }],
  ]);
  assert.deepEqual(report.revised.map(h => [h.nativeId, h.version, h.rank, h.relevance]), [
    ['grid', 2, 2, { runSha256: runPin, score: 60, reason: 'Shows grid alignment.' }],
  ]);
  assert.deepEqual(report.repeated.map(h => h.nativeId), ['repeat']);
  assert.deepEqual(report.snapshots[1].feeds.filter(f => f.failure).map(f => [f.id, f.state, f.failure]), [['mosaics', 'failed', failure]]);
  assert.match(report.rankBasis, /current-run relevance score descending/);
  assert.deepEqual(report.abstractEnrichment, [{ source: 'paper-toy', nativeId: 'tray', version: 1, runSha256: runPin, ...abstract }]);
  assert.deepEqual(report.enrichment, []);

  // The same eligible revision and score from another replay cannot be used in this one.
  const other = modified('continuation', x => { x.heldResponse.nextCursor = 'tile/alternate'; });
  const otherRun = sha(JSON.stringify(['resumable-discovery/v1', baselinePin, currentPin, other.continuation.sha256]));
  const foreign = modified('assessment', x => { x[1].runSha256 = otherRun; });
  assert.throws(() => replayResumableDiscovery(foreign), /relevance entry belongs to a different run/);
  assert.throws(() => replayResumableDiscovery(other), /relevance entry belongs to a different run/);
  const allOther = modified('assessment', x => x.forEach(entry => { entry.runSha256 = otherRun; }));
  assert.deepEqual(replayResumableDiscovery({ ...other, assessment: allOther.assessment }).new.map(h => h.nativeId), ['tray']);
});

test('only a held terminal response makes the resumed feed complete; another feed can still fail', () => {
  const terminal = modified('continuation', x => {
    x.heldResponse.page.hasMore = false;
    x.heldResponse.nextCursor = null;
  });
  const terminalRun = sha(JSON.stringify(['resumable-discovery/v1', baselinePin, currentPin, terminal.continuation.sha256]));
  const bound = modified('assessment', x => x.forEach(entry => { entry.runSha256 = terminalRun; }));
  const report = replayResumableDiscovery({ ...terminal, assessment: bound.assessment });
  assert.deepEqual(report.snapshots[1].feeds.map(f => [f.id, f.state]), [['tiles', 'complete'], ['mosaics', 'failed']]);
  assert.equal(report.replay.state, 'complete');
  assert.equal(report.replay.nextCursor, null);
  assert.equal(report.partialCoverage, true);
});

test('both consolidated cases: report one first-seen and one revised work, suppress repeat, exclude older hit, retain interruption', () => {
  const report = replay();
  const ids = hits => hits.map(({ nativeId, version }) => [nativeId, version]);
  assert.deepEqual(ids(report.new), [['tray', 1]]);
  assert.deepEqual(ids(report.revised), [['grid', 2]]);
  assert.deepEqual(ids(report.repeated), [['repeat', 1]]);
  assert.deepEqual(report.outOfWindow.map(h => [h.nativeId, h.version, h.date, h.snapshot]), [['outside', 1, '2026-07-10', 'current']]);
  assert.equal(report.snapshots[1].feeds[0].state, 'incomplete');
  assert.equal(report.partialCoverage, true);
});

test('rank ties use the dated reason order; reject ineligible revisions and mislabeled enrichment', () => {
  const tied = replayResumableDiscovery(modified('assessment', x => { x[1].score = x[0].score; x.reverse(); }));
  assert.deepEqual([tied.revised[0].rank, tied.new[0].rank], [1, 2]);
  for (const [change, error] of [
    [x => { x[0].version = 1; }, /eligible current revision/],
    [x => { x[0].nativeId = 'repeat'; x[0].version = 1; }, /eligible current revision/],
    [x => { x[0].nativeId = 'outside'; x[0].version = 1; }, /eligible current revision/],
    [x => { x[1] = x[0]; }, /distinct eligible/],
    [x => { x[0].score = 101; }, /invalid relevance score/],
    [x => { x[1].enrichment.scope = 'full-text'; }, /labeled abstract-only/],
    [x => { delete x[1].enrichment.locator; }, /enrichment: unexpected or missing fields/],
  ]) assert.throws(() => replayResumableDiscovery(modified('assessment', change)), error);
});

test('rejects oversized or ambiguous repinned sidecars and delegates bad page metadata to dated validation', () => {
  const assessmentBytes = Buffer.from(inputs.assessment.bytes.toString().replace('"score":60', '"score":99,"score":60'));
  for (const [bytes, error] of [[assessmentBytes, /compact UTF-8 JSON/], [Buffer.alloc(256 * 1024 + 1), /invalid byte length/]]) {
    assert.throws(() => replayResumableDiscovery({ ...inputs, assessment: { bytes, sha256: sha(bytes) } }), error);
  }
  const badPage = modified('continuation', x => { x.heldResponse.page.rows[0].date = '2026-07-32'; });
  assert.throws(() => replayResumableDiscovery(badPage), /invalid metadata row/);
});
