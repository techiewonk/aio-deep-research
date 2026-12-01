import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../../skills/research-dataset-collection/', import.meta.url);
const checker = fileURLToPath(new URL('scripts/check-held-economic-series-pages.mjs', skill));
const guide = readFileSync(new URL('assets/held-economic-series-pages.md', skill), 'utf8');
const pages = [...guide.matchAll(/^```json\r?\n([^\r\n]+)\r?\n```$/gm)].map(match => match[1]);
const pins = [
  '07f620bfb914dc5193a87d46d2d2a59f0e9772c085cfae587a3000b3c693be4d',
  '9ec0e58898d6dcb11cf120b2b30372aeec38c54c5b1fa6ab08c1eddde73f86ce',
];
const hash = text => createHash('sha256').update(text).digest('hex');

function run(lines, expectedPins = pins) {
  const child = spawnSync(process.execPath, [checker, ...expectedPins], {
    input: Buffer.from(`${lines.join('\n')}\n`), encoding: 'utf8', timeout: 10_000, maxBuffer: 256 * 1024,
  });
  assert.ifError(child.error);
  return child;
}

function receipt(lines, expectedStatus = 0, expectedPins = pins) {
  const child = run(lines, expectedPins);
  assert.equal(child.status, expectedStatus, child.stderr);
  assert.equal(child.stderr, '');
  return JSON.parse(child.stdout);
}

const pageReceipts = secondStatus => [
  { page: 1, sha256: pins[0], status: 'verified' }, { page: 2, sha256: pins[1], status: secondStatus },
];

function assertPinnedLocator(observation) {
  const row = JSON.parse(pages[observation.page - 1]).rows[Number(observation.locator.split('/')[2])];
  const { page, locator, ...fields } = observation;
  assert.match(locator, /^\/rows\/\d+\/value$/);
  assert.deepEqual(fields, row);
}

test('original: two independently pinned pages reconcile; aggregate and literal null country-year survive', () => {
  assert.equal(pages.length, 2);
  assert.deepEqual(pages.map(line => Buffer.byteLength(line)), [535, 530]);
  assert.deepEqual(pages.map(hash), pins);
  for (const pin of pins) assert.ok(guide.includes(pin));
  const result = receipt(pages);
  assert.deepEqual(result.pagination, { status: 'complete', expectedPages: 2, expectedRows: 6,
    capturedRows: 6, pages: pageReceipts('verified') });
  assert.equal(result.observations.length, 6);
  const aggregates = result.observations.filter(row => row.aggregate);
  assert.deepEqual(aggregates, [{ entity: 'X-REGION', aggregate: true, period: '2023', asOf: '2024-01-15',
    value: 80, page: 1, locator: '/rows/2/value' }]);
  const nulls = result.observations.filter(row => row.value === null);
  assert.deepEqual(nulls, [{ entity: 'X-ELM', aggregate: false, period: '2022', asOf: '2024-01-15',
    value: null, page: 1, locator: '/rows/1/value' }]);
  result.observations.forEach(assertPinnedLocator);
});

test('consolidated: flag the absent country period, keep both vintages, and reject differing frequency', () => {
  const result = receipt(pages);
  assert.deepEqual(result.vintages, [
    { asOf: '2024-01-15', missingPeriods: ['2023'] }, { asOf: '2024-06-15', missingPeriods: [] },
  ]);
  assert.deepEqual(result.observations.filter(row => !row.aggregate && row.period === '2021'), [
    { entity: 'X-ELM', aggregate: false, period: '2021', asOf: '2024-01-15', value: 10, page: 1, locator: '/rows/0/value' },
    { entity: 'X-ELM', aggregate: false, period: '2021', asOf: '2024-06-15', value: 12, page: 2, locator: '/rows/0/value' },
  ]);
  assert.deepEqual(result.observations.find(row => row.period === '2022' && row.asOf === '2024-06-15'),
    { entity: 'X-ELM', aggregate: false, period: '2022', asOf: '2024-06-15', value: 0, page: 2, locator: '/rows/1/value' });
  assert.deepEqual(result.fallback, { requestedFrequency: 'annual', offeredFrequency: 'quarterly',
    status: 'rejected-frequency-mismatch' });
});

test('consolidated: page one alone cannot establish an absent country period', () => {
  const result = receipt(pages.slice(0, 1), 1);
  assert.deepEqual(result.pagination, { status: 'incomplete', expectedPages: 2, expectedRows: 6,
    capturedRows: 3, pages: pageReceipts('missing') });
  assert.deepEqual(result.vintages, [
    { asOf: '2024-01-15', missingPeriods: null }, { asOf: '2024-06-15', missingPeriods: null },
  ]);
  assert.equal(result.observations.length, 3);
  result.observations.forEach(assertPinnedLocator);
});

test('two verified pages are still incomplete if the declared row count does not reconcile', () => {
  const altered = pages.map(line => line.replace('"totalRows":6', '"totalRows":7'));
  const result = receipt(altered, 1, altered.map(hash));
  assert.equal(result.pagination.status, 'incomplete');
  assert.equal(result.pagination.expectedRows, 7);
  assert.equal(result.pagination.capturedRows, 6);
  assert.ok(result.pagination.pages.every(page => page.status === 'verified'));
  assert.ok(result.vintages.every(vintage => vintage.missingPeriods === null));
});

test('neither page can pass under a stale or swapped pin, or under a verified wrong ordinal', () => {
  for (const index of pages.keys()) {
    const altered = pages.map((page, current) => current === index ? page.replace('SYNTH-INDEX', 'SYNTH-OTHER') : page);
    const child = run(altered);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, new RegExp(`Page ${index + 1} SHA-256 mismatch`));
  }
  const swapped = run(pages, [...pins].reverse());
  assert.equal(swapped.status, 1);
  assert.equal(swapped.stdout, '');
  assert.match(swapped.stderr, /Page 1 SHA-256 mismatch/);
  const reversed = run([...pages].reverse(), [...pins].reverse());
  assert.equal(reversed.status, 1);
  assert.equal(reversed.stdout, '');
  assert.match(reversed.stderr, /Invalid page 1 metadata/);
});

test('malformed, contradictory or oversized pages produce no receipt, even with matching test pins', () => {
  const duplicate = pages[0].replace('"value":null', '"value":7,"value":null');
  const omitted = pages[0].replace(',"value":null', '');
  const contradiction = pages[1].replace('"fallbackFrequency":"quarterly"', '"fallbackFrequency":"monthly"');
  for (const [lines, message] of [
    [[duplicate, pages[1]], /not compact JSON.stringify output/],
    [[omitted, pages[1]], /Invalid observation on page 1/],
    [[pages[0], contradiction], /disagree on extract metadata/],
    [[pages[0], 'x'.repeat(8193)], /Page 2 must be 1–8192 bytes/],
  ]) {
    const child = run(lines, lines.map(hash));
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, message);
  }
});
