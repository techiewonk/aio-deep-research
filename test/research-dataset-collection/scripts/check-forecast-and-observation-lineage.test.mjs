import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/check-forecast-and-observation-lineage.mjs', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const jan = { id: 'jan', from: '2024-01-01', through: '2024-01-31' };
const feb = { id: 'feb', from: '2024-02-01', through: '2024-02-29' };
const horizon = { id: 'horizon', from: '2024-04-01', through: '2024-04-30' };
const asOf = { id: 'snapshot', from: '2024-01-22', through: '2024-01-22' };
const field = (id, periodId, evidenceClass, value, detail = {}) => ({ id, periodId, evidenceClass, value, ...detail });
const measured = (id, periodId, value) => field(id, periodId, 'measured', value);
const unknown = (id, periodId, reason, expectedClass = null) => field(id, periodId, 'unknown', null, { reason, expectedClass });
const row = (id, fields, parentId = null) => ({ id, parentId, fields });
const page = (page, hasMore, ...records) => ({ page, hasMore, records, recordsSha256: hash(JSON.stringify(records)) });
const capture = (revision, attemptedOn, requested, pages, total, nextAttempt) => ({ revision, attemptedOn,
  status: nextAttempt ? 'partial' : 'complete', requested, total, pages, ...(nextAttempt ? { nextAttempt } : {}) });
const miss = (revision, attemptedOn, status, requested, reason) => ({ revision, attemptedOn, status, requested, reason });
const next = (status, attemptedOn) => ({ nextPage: 2, attemptedOn, status });
const log = (periods, ...attempts) => ({ kind: 'observation-lineage-worklist', version: 1, periods, attempts });
const bytes = input => JSON.stringify(input);
const span = ({ from, through }) => ({ from, through });
const gap = period => ({ periodId: period.id, period: span(period), evidenceClass: 'unknown', value: null, reason: 'no-captured-field-for-period' });
const version = (revision, retrievedOn, value) => ({ revision, retrievedOn, evidenceClass: 'measured', value });

// Exact, independent pins over the authored synthetic worklists. The checker never reads tests or discovers tools.
const pins = {
  classifications: '83fbdd3034495d525710d3a4aad933d096ab9161ea803f60dcb9e1388e4a563c',
  datedZero: 'd6a9af62d1d770179f334026fcdba5195c2abd84278a49ee68d3113fd64bf1c6',
  complete: 'a4e80d556ee430b1608076123d0ea48349bdb67b6ff7a36f9e5df073c30c327d',
  timeout: '0fac80a34900cfbceb6cb6fe3990f09448c89ad9bd78f8156061b86ea261f220',
  revisions: 'ebfef544ade81f25b8466f33b2969135de67227a43213d25865476a4c2ab3ee5',
  cachedPrice: '50982bd88561c6fab6a2cff9be1576a0716eb47248eaa20247322c496b26c8d4',
  consolidated: 'eeba132479a3dd4a5fb2e5fe77045f12f283c7a4cfa406beadc9d8d5787160b9',
};

function execute(input, pin) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (['NODE_OPTIONS', 'NODE_PATH', 'NODE_V8_COVERAGE', 'NODE_COMPILE_CACHE'].includes(key.toUpperCase())) delete env[key];
  }
  const result = spawnSync(process.execPath, [checker, pin], { input, encoding: 'utf8', timeout: 10_000,
    maxBuffer: 2 * 1024 * 1024, windowsHide: true, env });
  assert.ifError(result.error);
  return result;
}

function replay(name, fixture) {
  const input = bytes(fixture);
  assert.equal(hash(input), pins[name], `Exact fixture pin: ${name}`);
  const result = execute(input, pins[name]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const output = JSON.parse(result.stdout);
  assert.equal(output.inputSha256, pins[name]);
  assert.equal(output.version, 1);
  return output;
}

test('original: four field classes survive a partial export without inferring a zero', () => {
  const fields = [field('planned', 'horizon', 'forecast', 16, { basis: 'extrapolation' }), measured('logged', 'jan', 9),
    field('reference', 'jan', 'assumed', 3, { basis: 'declared default' }), unknown('calibration', 'jan', 'not recorded')];
  const input = log([jan, feb, horizon], capture('sample', '2024-03-02', ['jan', 'feb', 'horizon'],
    [page(1, true, row('sensor-g', fields))], 2, next('failed', '2024-03-02')));
  const { attempts: [report], histories } = replay('classifications', input);
  assert.deepEqual(report.entries.map(entry => [entry.fieldId, entry.evidenceClass, entry.value, entry.basis ?? entry.reason]), [
    ['planned', 'forecast', 16, 'extrapolation'], ['logged', 'measured', 9, undefined],
    ['reference', 'assumed', 3, 'declared default'], ['calibration', 'unknown', null, 'not recorded'],
  ]);
  assert.deepEqual(report.entries[0].period, span(horizon));
  assert.equal(report.entries[0].retrievedOn, '2024-03-02');
  assert.deepEqual(report.coverage, { status: 'partial', capturedPages: [1], capturedRows: 1, confirmedEmpty: false,
    nextAttempt: next('failed', '2024-03-02') });
  assert.deepEqual(report.unrepresentedPeriods, [gap(feb)]);
  assert.equal(histories.length, 4);
});

test('original: historical explicit zero keeps observation and retrieval dates; failed request has no zero', () => {
  const p = page(1, false, row('valve-k', [measured('cycles', asOf.id, 0)]));
  const input = log([asOf], capture('archived', '2024-02-06', [asOf.id], [p], 1),
    miss('retry', '2024-02-09', 'failed', [asOf.id], 'read failed'));
  const { attempts: [archived, retry], histories } = replay('datedZero', input);
  assert.deepEqual(archived.entries, [{ fieldId: 'cycles', periodId: 'snapshot', period: span(asOf), evidenceClass: 'measured',
    value: 0, explicitZero: true, recordId: 'valve-k', parentId: null, revision: 'archived', retrievedOn: '2024-02-06',
    reference: { page: 1, recordsSha256: p.recordsSha256, pointer: '/records/0/fields/0' } }]);
  assert.equal(retry.attemptedOn, '2024-02-09');
  assert.equal(retry.coverage.capturedRows, null);
  assert.equal(retry.coverage.confirmedEmpty, false);
  assert.deepEqual(retry.entries, []);
  assert.deepEqual(retry.unrepresentedPeriods, [gap(asOf)]);
  assert.deepEqual(histories[0].versions, [version('archived', '2024-02-06', 0)]);
});

test('original: three pages are complete with one forecast and one unknown cell reported separately', () => {
  const pages = [page(1, true, row('bed-a', [measured('sprouts', jan.id, 6)])),
    page(2, true, row('bed-b', [field('sprouts', horizon.id, 'forecast', 8, { basis: 'projection' })])),
    page(3, false, row('bed-c', [unknown('sprouts', jan.id, 'cell not recorded')]))];
  const { attempts: [report] } = replay('complete', log([jan, horizon], capture('edition-1', '2024-03-07', ['jan', 'horizon'], pages, 3)));
  assert.deepEqual(report.coverage, { status: 'complete', capturedPages: [1, 2, 3], capturedRows: 3, confirmedEmpty: false, nextAttempt: null });
  assert.deepEqual(report.entries.map(entry => [entry.reference.page, entry.evidenceClass, entry.value]),
    [[1, 'measured', 6], [2, 'forecast', 8], [3, 'unknown', null]]);
  assert.deepEqual(report.entries.map(entry => entry.reference.recordsSha256), pages.map(p => p.recordsSha256));
  assert.deepEqual(report.unrepresentedPeriods, []);
});

test('original: March capture retains January and literal zero; timed-out page leaves February unknown', () => {
  const p = page(1, true, row('tank-q', [measured('start', jan.id, 11), measured('stop', jan.id, 0)]));
  const failure = next('timeout', '2024-03-19');
  const input = log([jan, feb], capture('batch-1', '2024-03-18', ['jan', 'feb'], [p], 2, failure));
  const { attempts: [report], histories } = replay('timeout', input);
  assert.deepEqual(report.entries.map(e => [e.fieldId, e.period, e.retrievedOn, e.value, e.explicitZero]), [
    ['start', span(jan), '2024-03-18', 11, false], ['stop', span(jan), '2024-03-18', 0, true],
  ]);
  assert.deepEqual(report.coverage, { status: 'partial', capturedPages: [1], capturedRows: 1, confirmedEmpty: false, nextAttempt: failure });
  assert.deepEqual(report.unrepresentedPeriods, [gap(feb)]);
  assert.deepEqual(histories.map(entry => entry.periodId), ['jan', 'jan']);
});

test('original: revised January and old version persist after later access failure', () => {
  const p = value => page(1, false, row('counter-r', [measured('pulses', jan.id, value)]));
  const input = log([jan], capture('first', '2024-02-05', ['jan'], [p(15)], 1), capture('correction', '2024-03-04', ['jan'], [p(17)], 1),
    miss('access-check', '2024-03-11', 'denied', ['jan'], 'access not granted'));
  const { attempts: [first, revised, denied], histories } = replay('revisions', input);
  assert.deepEqual([first, revised].map(report => report.entries[0].period), [span(jan), span(jan)]);
  assert.deepEqual(histories, [{ recordId: 'counter-r', fieldId: 'pulses', periodId: 'jan',
    versions: [version('first', '2024-02-05', 15), version('correction', '2024-03-04', 17)], latestCapturedRevision: 'correction' }]);
  assert.deepEqual(denied.coverage, { status: 'denied', capturedPages: [], capturedRows: null, confirmedEmpty: false, nextAttempt: null });
  assert.deepEqual(denied.unrepresentedPeriods, [gap(jan)]);
  assert.deepEqual(denied.entries, []);
});

test('original: cached price as-of date, measured zero and unavailable estimate are independent', () => {
  const p = page(1, false, row('cache-n', [measured('price', asOf.id, 0),
    unknown('price-estimate', asOf.id, 'estimate absent', 'estimate')]));
  const { attempts: [report] } = replay('cachedPrice', log([asOf], capture('cached', '2024-02-12', [asOf.id], [p], 1)));
  assert.deepEqual(report.entries.map(e => [e.fieldId, e.period, e.retrievedOn, e.evidenceClass, e.value,
    e.explicitZero ?? null, e.expectedClass ?? null, e.reason ?? null]), [
    ['price', span(asOf), '2024-02-12', 'measured', 0, true, null, null],
    ['price-estimate', span(asOf), '2024-02-12', 'unknown', null, null, 'estimate', 'estimate absent'],
  ]);
});

test('shared consolidated: denied page, revised observation, and parent/component overlap stay distinct', () => {
  const parent = value => row('assembly', [measured('cycles', jan.id, value)]);
  const part = (id, value) => row(id, [measured('cycles', jan.id, value)], 'assembly');
  const before = page(1, false, parent(12), part('segment-a', 8), part('segment-b', 4));
  const revised = page(1, true, parent(15), part('segment-a', 8), part('segment-b', 7));
  const denied = next('denied', '2024-03-10');
  const input = log([jan, feb], capture('before', '2024-02-10', ['jan'], [before], 3),
    capture('revised', '2024-03-09', ['jan', 'feb'], [revised], 4, denied));
  const { attempts: [first, current], histories } = replay('consolidated', input);
  assert.deepEqual(current.coverage, { status: 'partial', capturedPages: [1], capturedRows: 3, confirmedEmpty: false, nextAttempt: denied });
  assert.deepEqual(current.unrepresentedPeriods, [gap(feb)]);
  assert.deepEqual([first, current].map(report => report.entries.map(e => [e.recordId, e.parentId, e.period, e.retrievedOn, e.value])), [
    [['assembly', null, span(jan), '2024-02-10', 12], ['segment-a', 'assembly', span(jan), '2024-02-10', 8],
      ['segment-b', 'assembly', span(jan), '2024-02-10', 4]],
    [['assembly', null, span(jan), '2024-03-09', 15], ['segment-a', 'assembly', span(jan), '2024-03-09', 8],
      ['segment-b', 'assembly', span(jan), '2024-03-09', 7]],
  ]);
  const overlap = { parentId: 'assembly', fieldId: 'cycles', periodId: 'jan', componentIds: ['segment-a', 'segment-b'],
    combined: { status: 'withheld-overlap', value: null } };
  assert.deepEqual(first.overlappingRows, [overlap]);
  assert.deepEqual(current.overlappingRows, [overlap]);
  assert.equal(histories.length, 3);
  assert.deepEqual(histories[0], { recordId: 'assembly', fieldId: 'cycles', periodId: 'jan',
    versions: [version('before', '2024-02-10', 12), version('revised', '2024-03-09', 15)], latestCapturedRevision: 'revised' });
});

test('rejects pin drift, page digest drift, duplicate keys, implicit zeros, and overstated coverage', () => {
  const sample = () => log([jan], capture('r1', '2024-02-05', ['jan'], [page(1, false, row('r', [measured('v', jan.id, 0)]))], 1));
  function rejected(input, pattern, pin = hash(input)) {
    const result = execute(input, pin);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, pattern);
  }
  const plain = bytes(sample());
  rejected(`${plain}\n`, /Worklist digest mismatch/, hash(plain));
  rejected(plain.replace('"value":0', '"value":2'), /records digest/);
  rejected(plain.replace('"version":1', '"version":1,"vers\\u0069on":1'), /Duplicate JSON object key/);
  rejected(plain.replace('"value":0', '"value":1e-400'), /underflowed to zero/);
  rejected(plain.replace('"total":1', '"total":1.0000000000000001'), /exact nonnegative integer token/);
  const wrongKind = sample();
  wrongKind.attempts[0].pages[0] = page(1, false, row('r', [unknown('v', 'jan', 'unavailable')]));
  wrongKind.attempts[0].pages[0].records[0].fields[0].value = 0;
  wrongKind.attempts[0].pages[0].recordsSha256 = hash(bytes(wrongKind.attempts[0].pages[0].records));
  rejected(bytes(wrongKind), /Unknown fields need null/);
  rejected(plain.replace('"total":1', '"total":2'), /Declared total does not match/);
  rejected(plain.replace('"hasMore":false', '"hasMore":true'), /Invalid page chain/);
  rejected(' '.repeat(64 * 1024 + 1), /exceeds 64 KiB/);
});
