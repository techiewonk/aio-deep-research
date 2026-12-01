import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareDatedDiscovery } from '../../skills/research-scholarly-search/scripts/check-dated-discovery-delta.mjs';

const excerptScript = fileURLToPath(new URL('../../skills/research-evidence-extraction/scripts/excerpt.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = value => Buffer.from(JSON.stringify(value));
const receiptJson = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const source = 'toy-catalog';
const entry = (nativeId, version, day, reason = 'category-match') => ({
  nativeId, version, date: `2026-05-${day}`, title: `Synthetic entry: ${nativeId}`, reason,
});
const repeat = entry('tile-repeat', 1, '08');
const snapshot = (capturedOn, from, through, hasMore, rows, enrichment = []) => ({
  capturedOn, window: { from, through },
  feeds: [{ id: 'tiles', source, query: 'section:tiles', pages: [{ number: 1, hasMore, rows }], failure: null }],
  enrichment,
});
const denial = { source, nativeId: 'tile-denied', version: 1, state: 'denied', detail: 'The held record grants metadata access only.' };
const baseline = json(snapshot('2026-05-09', '2026-05-03', '2026-05-09', false, [entry('tile-revision', 1, '07'), repeat]));
const current = json(snapshot('2026-05-14', '2026-05-08', '2026-05-13', true, [
  repeat, entry('tile-revision', 2, '10'), entry('tile-denied', 1, '13'), entry('tile-approved', 1, '11', 'title-match'),
], [denial]));
const sourceBytes = Buffer.from('\u{1d11e} Synthetic record.\nThe demo tray held two blue tiles.\nEnd of record.\n');

// Fixed pins for independently held inputs, not taken from a replay or a submitted record.
const pins = {
  baseline: '347dba72dd92c35a344e524aaa9c460ae4a0abca22bee8f9871a96f2feadbfa8',
  current: '7d389f64a7e1b27ddc88ce2fc2455b572dbd4e15dcbfa9a67f806246d1d8a3b3',
  source: '4d308e08f29bf6eb01085b63425420d073a3fcd01db2e2dd25f109234e2f98f0',
  receipt: 'fc0e806d398591e4719489c5132e3811a94745a2551ec97c329853ee1fe44e96',
  review: 'fbd464d792b3212abfb027135c787077f1a7552721081ae4ad41ea42c49ad2ec',
};
const expectedReceipt = {
  schemaVersion: 1, sourceId: 'toy-catalog/tile-approved/v1', locator: 'synthetic record, line 2',
  sourceSha256: pins.source, start: 20, end: 54, offsetUnit: 'Unicode code points',
  excerpt: 'The demo tray held two blue tiles.', support: 'not-reviewed',
};
const review = {
  schemaVersion: 1, baselineSha256: pins.baseline, currentSha256: pins.current,
  source, nativeId: 'tile-approved', version: 1, excerptSha256: pins.receipt,
  disposition: 'approved-held-excerpt', review: 'locally-reviewed', line: 'The synthetic tray example records two blue tiles.',
};

const isPin = value => typeof value === 'string' && value.length === 64 && !/[^a-f0-9]/.test(value);
const token = value => typeof value === 'string' && value.length > 0 && value.length <= 64 && !/[^a-z0-9-]/.test(value);
const text = (value, max) => typeof value === 'string' && value.length > 0 && value.length <= max &&
  value === value.trim() && value.isWellFormed() && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value);
const shape = (value, fields) => value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
const key = ({ source, nativeId, version }) => JSON.stringify([source, nativeId, version]);

function parsePinned(bytes, pin, serialize, label) {
  assert.ok(Buffer.isBuffer(bytes) && bytes.length > 0 && bytes.length <= 8192, `${label}: invalid byte length`);
  assert.ok(isPin(pin) && sha(bytes) === pin, `${label}: SHA-256 mismatch`);
  const raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  const data = JSON.parse(raw);
  // Require the exact serialization: rejects duplicate/escaped keys, BOM and noncanonical spellings.
  assert.ok(bytes.equals(serialize(data)), `${label}: unexpected JSON serialization`);
  return data;
}

// Fixture-only digest projection, not a public ingestion API or approval checker.
function compose({ before = baseline, after = current, baselinePin = pins.baseline, currentPin = pins.current,
  declaration = json(review), reviewPin = pins.review, receipt = receiptJson(expectedReceipt), receiptPin = pins.receipt } = {}) {
  const discovery = compareDatedDiscovery(before, baselinePin, after, currentPin);
  const decision = parsePinned(declaration, reviewPin, json, 'review');
  assert.ok(shape(decision, Object.keys(review)) && decision.schemaVersion === 1 &&
    token(decision.source) && token(decision.nativeId) && Number.isSafeInteger(decision.version) && decision.version > 0 &&
    decision.baselineSha256 === baselinePin && decision.currentSha256 === currentPin &&
    decision.disposition === 'approved-held-excerpt' && decision.review === 'locally-reviewed' && text(decision.line, 512),
  'invalid reviewed declaration or snapshot binding');
  const selected = discovery.new.find(hit => key(hit) === key(decision));
  assert.ok(selected, 'approval must target an exact first-seen revision');
  const recorded = new Map(discovery.enrichment.filter(row => row.snapshot === 'current').map(row => [key(row), row]));
  assert.ok(!recorded.has(key(selected)), 'approval conflicts with recorded non-success state');
  const evidence = parsePinned(receipt, receiptPin, receiptJson, 'excerpt receipt');
  assert.ok(decision.excerptSha256 === receiptPin && shape(evidence, Object.keys(expectedReceipt)) &&
    evidence.schemaVersion === 1 && evidence.sourceId === `${selected.source}/${selected.nativeId}/v${selected.version}` &&
    evidence.sourceSha256 === pins.source && text(evidence.locator, 256) &&
    Number.isSafeInteger(evidence.start) && Number.isSafeInteger(evidence.end) && evidence.start >= 0 &&
    evidence.end > evidence.start && evidence.end - evidence.start <= 4000 && text(evidence.excerpt, 8000) &&
    Array.from(evidence.excerpt).length === evidence.end - evidence.start && evidence.offsetUnit === 'Unicode code points' &&
    evidence.support === 'not-reviewed', 'excerpt does not match the reviewed receipt and exact held revision');
  function digestRow(hit) {
    const state = recorded.get(key(hit));
    if (hit === selected) return { ...hit, access: 'approved-held-excerpt', enrichment: { line: decision.line, evidence } };
    return { ...hit, access: state?.state ?? 'not-recorded', ...(state && { accessDetail: state.detail }) };
  }
  return { snapshots: discovery.snapshots, partialCoverage: discovery.partialCoverage,
    missingCurrentFeeds: discovery.missingCurrentFeeds, history: discovery.history,
    new: discovery.new.map(digestRow), revised: discovery.revised.map(digestRow),
    reviewSha256: reviewPin, excerptSha256: receiptPin, claimSupport: 'not-assessed', retrieval: 'not-performed' };
}

function replayExcerpt(t) {
  const dir = mkdtempSync(join(process.env.AIO_TEST_TMPDIR || tmpdir(), 'discovery-enrichment-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'held.txt');
  const request = join(dir, 'request.json');
  const { schemaVersion, sourceId, locator, start, end } = expectedReceipt;
  writeFileSync(file, sourceBytes, { flag: 'wx' });
  writeFileSync(request, json({ schemaVersion, sourceId, locator, sha256: pins.source, start, end }), { flag: 'wx' });
  const run = () => spawnSync(process.execPath, [excerptScript, file, request], { shell: false, timeout: 10_000, maxBuffer: 8192 });
  const result = run();
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr.toString());
  assert.deepEqual(result.stdout, receiptJson(expectedReceipt));

  const changed = Buffer.from(sourceBytes.toString().replace('blue', 'gray'));
  assert.equal(changed.length, sourceBytes.length);
  writeFileSync(file, changed);
  const mismatch = run();
  assert.ifError(mismatch.error);
  assert.equal(mismatch.status, 1, mismatch.stderr.toString());
  assert.match(mismatch.stderr.toString(), /source revision does not match/i);
  assert.equal(mismatch.stdout.length, 0);
  return result.stdout;
}

test('pinned new-paper digest carries one exact reviewed line and an inaccessible entry without a summary', t => {
  assert.deepEqual([sha(baseline), sha(current), sha(sourceBytes), sha(receiptJson(expectedReceipt)), sha(json(review))], Object.values(pins));
  const receipt = replayExcerpt(t);
  const digest = compose({ receipt });
  const [approved, denied] = digest.new;
  assert.equal(digest.new.length, 2);
  assert.deepEqual(approved.enrichment, { line: review.line, evidence: expectedReceipt });
  assert.equal(approved.access, 'approved-held-excerpt');
  assert.equal(denied.access, 'denied');
  assert.equal(denied.accessDetail, denial.detail);
  for (const noText of [denied, ...digest.revised]) {
    for (const field of ['summary', 'excerpt', 'enrichment', 'line']) assert.ok(!Object.hasOwn(noText, field));
  }
  assert.deepEqual([digest.reviewSha256, digest.excerptSha256], [pins.review, pins.receipt]);
  assert.equal(digest.claimSupport, 'not-assessed');
  assert.equal(digest.retrieval, 'not-performed');
});

test('overlapping held snapshots keep first-seen and revised IDs, ranking reasons, exact revisions and nonterminal coverage', () => {
  const digest = compose();
  const ranked = hits => hits.map(hit => [hit.source, hit.nativeId, hit.version, hit.rank, hit.reason, hit.feed, hit.page]);
  assert.deepEqual(ranked(digest.new), [
    [source, 'tile-approved', 1, 1, 'title-match', 'tiles', 1],
    [source, 'tile-denied', 1, 2, 'category-match', 'tiles', 1],
  ]);
  assert.deepEqual(ranked(digest.revised), [[source, 'tile-revision', 2, 3, 'category-match', 'tiles', 1]]);
  assert.equal(digest.revised[0].access, 'not-recorded');
  assert.deepEqual(digest.snapshots.map(row => [row.sha256, row.capturedOn, row.window]), [
    [pins.baseline, '2026-05-09', { from: '2026-05-03', through: '2026-05-09' }],
    [pins.current, '2026-05-14', { from: '2026-05-08', through: '2026-05-13' }],
  ]);
  const pair = digest.history.find(row => row.source === source && row.nativeId === 'tile-revision');
  assert.deepEqual(pair.revisions.map(r => [r.version, r.date, r.observations]), [
    [1, '2026-05-07', [{ snapshot: 'baseline', feed: 'tiles', page: 1, reason: 'category-match' }]],
    [2, '2026-05-10', [{ snapshot: 'current', feed: 'tiles', page: 1, reason: 'category-match' }]],
  ]);
  assert.equal(digest.partialCoverage, true);
  assert.deepEqual(digest.missingCurrentFeeds, []);
  assert.deepEqual(digest.snapshots.map(row => row.feeds[0]), [
    { id: 'tiles', source, query: 'section:tiles', state: 'complete', failure: null, pages: [{ number: 1, hasMore: false, rowCount: 2 }] },
    { id: 'tiles', source, query: 'section:tiles', state: 'incomplete', failure: null, pages: [{ number: 1, hasMore: true, rowCount: 4 }] },
  ]);
});

const changeReview = patch => {
  const declaration = json({ ...review, ...patch });
  return { declaration, reviewPin: sha(declaration) };
};

test('digest fails closed on changed pins, invalid JSON, denied targets and mismatched excerpt provenance', () => {
  for (const [override, error] of [
    [{ before: Buffer.concat([baseline, Buffer.from(' ')]) }, /baseline: SHA-256 mismatch/],
    [{ after: Buffer.concat([current, Buffer.from(' ')]) }, /current: SHA-256 mismatch/],
    [{ declaration: json({ ...review, line: 'A replacement line.' }) }, /review: SHA-256 mismatch/],
    [{ receipt: receiptJson({ ...expectedReceipt, excerpt: 'A replacement excerpt.' }) }, /receipt: SHA-256 mismatch/],
    [changeReview({ currentSha256: pins.baseline }), /snapshot binding/],
    [changeReview({ source: 'another-catalog' }), /exact first-seen revision/],
    [changeReview({ version: 2 }), /exact first-seen revision/],
    [changeReview({ nativeId: 'tile-denied' }), /recorded non-success state/],
    [changeReview({ summary: 'Extra unreviewed summary.' }), /invalid reviewed declaration/],
    [changeReview({ disposition: 'metadata-only' }), /invalid reviewed declaration/],
  ]) assert.throws(() => compose(override), error);
  const duplicate = Buffer.from(json(review).toString().replace('{', '{"l\\u0069ne":"shadow",'));
  assert.throws(() => compose({ declaration: duplicate, reviewPin: sha(duplicate) }), /unexpected JSON serialization/);
  for (const [declaration, error] of [[Buffer.from([0xff]), /not valid for encoding utf-8/i], [Buffer.alloc(8193), /invalid byte length/]]) {
    assert.throws(() => compose({ declaration, reviewPin: sha(declaration) }), error);
  }
  for (const patch of [{ sourceId: 'toy-catalog/tile-approved/v2' }, { sourceSha256: pins.current },
    { end: expectedReceipt.end + 1 }, { support: 'entailed' }]) {
    const receipt = receiptJson({ ...expectedReceipt, ...patch });
    const receiptPin = sha(receipt);
    assert.throws(() => compose({ receipt, receiptPin }), /does not match the reviewed receipt/);
    assert.throws(() => compose({ receipt, receiptPin, ...changeReview({ excerptSha256: receiptPin }) }), /does not match the reviewed receipt/);
  }
});
