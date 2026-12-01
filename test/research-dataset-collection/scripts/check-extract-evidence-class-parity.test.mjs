import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/check-extract-evidence-class-parity.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const pins = {
  'channel-share': 'b7686c5f252da94108ec377e30104364cb199bcc056784829222bac062517587',
  'item-period': '25440f163e2290c7145668b86a9a47e01d1c0a00a8e26157675c248cdc2836ed',
  'failed-next-page': '1f4ce4ac74f46188b6c9aa728bdf2a96f3ac90273564c8d9d97f0b2dedc70b5b',
};
const period = { observedFrom: '2025-01-01', observedThrough: '2025-01-31' };
const field = (id, value, locator, extra) => ({ id, kind: 'observed', value, locator, ...period, ...extra });
const row = (id, field, extra) => ({ id, fields: [field], ...extra });
const estimate = method => ({ kind: 'estimated', method });
const page = (hasMore, ...records) => ({ page: 1, hasMore, captureSha256: sha(JSON.stringify(records)), records });
const complete = (id, retrievedOn, record) => ({ id, revision: 'r1', status: 'complete', retrievedOn, total: 1, pages: [page(false, record)] });
const partial = (id, reason, records, extra) => ({ id, revision: 'r1', retrievedOn: '2025-02-08', status: 'partial',
  total: 3, reason, pages: [page(true, ...records)], ...extra });
const serialize = extracts => Buffer.from(`﻿${JSON.stringify({ kind: 'dataset-extract-worklist', schemaVersion: 1, extracts }, null, 2)
  .replaceAll('\n', '\r\n')}\r\n`);

const channels = () => [partial('keyword-capture', 'Continuation was not captured', [
  row('organic-line', field('traffic', 31, '/items/0/traffic', { channel: 'organic', keywordId: 'keyword-1' })),
  row('paid-line', field('traffic', 14, '/items/1/traffic', { ...estimate('panel'), channel: 'paid', keywordId: 'keyword-1' })),
])];
const item = () => [
  complete('counter', '2025-02-04', row('item-7', field('events', 8, '/counts/0/events'))),
  complete('sample-a', '2025-02-06', row('item-7', field('events', 9, '/results/0/a', estimate('model A')))),
  complete('sample-b', '2025-02-07', row('item-7', field('events', 12, '/results/0/b', estimate('model B')))),
];
const failed = () => [partial('registry', 'Continuation failed', [
  row('registry-1', field('count', 0, '/items/0/count'), { rowLocator: '/items/0' }),
  row('registry-2', field('other-count', 17, '/items/1/other-count'), { rowLocator: '/items/1' }),
], { nextAttempt: { nextPage: 2, status: 'failed', attemptedOn: '2025-02-09', locator: '/requests/1' } })];

function run(scenario, bytes, pin = pins[scenario]) {
  const result = spawnSync(process.execPath, [checker, pin, scenario], { input: bytes, encoding: 'utf8', timeout: 35_000 });
  assert.ifError(result.error);
  return result;
}

function receipt(scenario, extracts) {
  const bytes = serialize(extracts);
  assert.equal(sha(bytes), pins[scenario], 'The exact synthetic worklist bytes changed');
  const result = run(scenario, bytes);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const { schemaVersion, scenario: checkedScenario, inputSha256, ...report } = JSON.parse(result.stdout);
  assert.deepEqual({ schemaVersion, checkedScenario, inputSha256 }, { schemaVersion: 1, checkedScenario: scenario, inputSha256: pins[scenario] });
  return report;
}

const incomplete = { status: 'incomplete', capturedRows: 2, confirmedEmpty: false,
  issues: ['declared-partial', 'terminal-page-unverified', 'recorded-total-mismatch'] };
const source = (extractId, retrievedOn, captureSha256) => ({ extractId, revision: 'r1', retrievedOn, page: 1, captureSha256 });

// Original cases. The separate group-coverage suite owns the consolidated revision/overlap case.
test('partial keyword capture retains organic and modeled paid scope but withholds the combined share', () => {
  const extracts = channels();
  const provenance = source('keyword-capture', '2025-02-08', extracts[0].pages[0].captureSha256);
  assert.deepEqual(receipt('channel-share', extracts), {
    coverage: incomplete,
    entries: [
      { ...provenance, ...period, recordId: 'organic-line', fieldId: 'traffic', keywordId: 'keyword-1', channel: 'organic',
        evidenceClass: 'observed', state: 'observed', value: 31, locator: '/items/0/traffic' },
      { ...provenance, ...period, recordId: 'paid-line', fieldId: 'traffic', keywordId: 'keyword-1', channel: 'paid',
        evidenceClass: 'estimated', state: 'estimated', value: 14, locator: '/items/1/traffic', method: 'panel' },
    ],
    combinedShare: { status: 'withheld', reasons: ['incomplete-coverage', 'mixed-evidence-classes'] },
  });
});

test('one item and month retains 8 observed and 9 and 12 estimated as source-bound entries without a combined fact', () => {
  const extracts = item();
  const base = (i, extractId, retrievedOn) => ({ ...source(extractId, retrievedOn, extracts[i].pages[0].captureSha256),
    recordId: 'item-7', fieldId: 'events', ...period });
  assert.deepEqual(receipt('item-period', extracts), {
    entries: [
      { ...base(0, 'counter', '2025-02-04'), evidenceClass: 'observed', state: 'observed', value: 8, locator: '/counts/0/events' },
      { ...base(1, 'sample-a', '2025-02-06'), evidenceClass: 'estimated', state: 'estimated', value: 9, locator: '/results/0/a', method: 'model A' },
      { ...base(2, 'sample-b', '2025-02-07'), evidenceClass: 'estimated', state: 'estimated', value: 12, locator: '/results/0/b', method: 'model B' },
    ],
    combinedFact: { status: 'withheld', reasons: ['mixed-evidence-classes'] },
  });
});

test('a failed continuation preserves captured zero and locates the row with an omitted field separately', () => {
  const extracts = failed();
  const provenance = source('registry', '2025-02-08', extracts[0].pages[0].captureSha256);
  assert.deepEqual(receipt('failed-next-page', extracts), {
    coverage: incomplete,
    entries: [
      { ...provenance, ...period, recordId: 'registry-1', fieldId: 'count', rowLocator: '/items/0', locator: '/items/0/count',
        evidenceClass: 'observed', state: 'observed-zero', value: 0 },
      { ...provenance, recordId: 'registry-2', fieldId: 'count', rowLocator: '/items/1', locator: null, state: 'field-not-found' },
    ],
    nextAttempt: { extractId: 'registry', nextPage: 2, status: 'failed', attemptedOn: '2025-02-09', locator: '/requests/1' },
  });
});

function rejects(scenario, input, message, pin = sha(input)) {
  const result = run(scenario, input, pin);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, message);
}

test('rejects mismatched pins, oversized worklists, malformed UTF-8, duplicate keys and noncanonical numeric tokens', () => {
  const bytes = serialize(failed());
  rejects('failed-next-page', Buffer.concat([bytes, Buffer.from(' ')]), /digest mismatch/, pins['failed-next-page']);
  rejects('failed-next-page', Buffer.alloc(64 * 1024 + 1, 0x20), /exceeds 64 KiB/);
  rejects('failed-next-page', Buffer.concat([bytes, Buffer.from([0xff])]), /Coverage replay rejected/);
  const change = (from, to) => Buffer.from(bytes.toString('utf8').replace(from, to));
  rejects('failed-next-page', change('"nextPage": 2', '"nextPage": 3, "n\\u0065xtPage": 2'), /Coverage replay rejected/);
  rejects('failed-next-page', change('"nextPage": 2', '"nextPage": 2.0'), /exact nonnegative safe integer token/);
  rejects('failed-next-page', change('"value": 0', '"value": -0'), /exact nonnegative safe integer token/);
  rejects('failed-next-page', change('"nextPage": 2', '"nextPage": 2, "extra": true'), /Unexpected evidence worklist keys/);
});

test('scope, method and failure bindings cannot be replaced by superficially similar evidence', () => {
  const extracts = channels();
  extracts[0].pages[0].records[1].fields[0].keywordId = 'keyword-2';
  rejects('channel-share', serialize(extracts), /same keyword/);
  extracts[0].pages[0].records[1].fields[0].keywordId = 'keyword-1';
  extracts[0].pages[0].records[1].fields[0].observedThrough = '2025-01-30';
  rejects('channel-share', serialize(extracts), /same keyword, field and period/);
  const models = item();
  models[2].pages[0].records[0].fields[0].method = 'model A';
  rejects('item-period', serialize(models), /distinctly labeled estimates/);
  const registry = failed();
  registry[0].nextAttempt.nextPage = 3;
  rejects('failed-next-page', serialize(registry), /Invalid failed next-page receipt/);
  registry[0].nextAttempt.nextPage = 2;
  registry[0].nextAttempt.attemptedOn = '2025-02-07';
  rejects('failed-next-page', serialize(registry), /Invalid failed next-page receipt/);
  delete registry[0].nextAttempt;
  rejects('failed-next-page', serialize(registry), /Unexpected evidence worklist keys/);
  const imputed = failed();
  imputed[0].pages[0].records[1].fields[0].id = 'count';
  imputed[0].pages[0].records[1].fields[0].value = 0;
  rejects('failed-next-page', serialize(imputed), /different row lacking that field/);
});
