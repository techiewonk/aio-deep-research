import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/check-synthetic-image-series-lineage.mjs', import.meta.url));
const historicalScript = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/check-synthetic-image-series-lineage.mjs', import.meta.url));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function manifest() {
  const series = ['red', 'green', 'blue'].map((id, i) => ({
    id, license: i === 1 ? 'toy-license-b' : 'toy-license-a', citation: `swatch-card-${id}`,
  }));
  const images = series.map(({ id }) => ({ id: `image-${id}`, seriesId: id, fileId: `file-${id}`, axes: ['x', 'y'] }));
  const annotations = images.map(({ id, seriesId }) => ({ id: `roi-${seriesId}`, seriesId, imageId: id, axis: 'x' }));
  return { schemaVersion: 1, kind: 'synthetic-image-series-manifest', revision: 'swatches-v1',
    approvedImageIds: images.map(({ id }) => id), series, images, annotations };
}

function run(bytes, args = ['--synthetic', sha256(bytes)], entry = script) {
  const child = spawnSync(process.execPath, [entry, ...args], {
    input: bytes, encoding: 'utf8', timeout: 10_000, maxBuffer: 256 * 1024,
  });
  assert.ifError(child.error);
  return child;
}

test('historical documented CLI preserves stdout, stderr and exit status', () => {
  const bytes = Buffer.from(JSON.stringify(manifest()));
  for (const [args, expectedStatus] of [[undefined, 0], [['--synthetic', '0'.repeat(64)], 1]]) {
    const actual = run(bytes, args, historicalScript);
    const expected = run(bytes, args);
    assert.equal(actual.status, expectedStatus);
    assert.equal(actual.status, expected.status);
    assert.equal(actual.stdout, expected.stdout);
    assert.equal(actual.stderr, expected.stderr);
  }
});

function check(input) {
  const bytes = Buffer.from(JSON.stringify(input));
  const child = run(bytes);
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stderr, '');
  const receipt = JSON.parse(child.stdout);
  assert.equal(receipt.inputSha256, sha256(bytes));
  assert.equal(receipt.revision, input.revision);
  return receipt;
}

function assertTrace(receipt, input, i) {
  const series = receipt.series[i];
  const { id, citation, license } = input.series[i];
  assert.deepEqual(series, {
    id, citation, license, status: 'eligible-as-recorded', locator: `/series/${i}`,
    images: [{ ...input.images[i], locator: `/images/${i}`, scopeLocator: `/approvedImageIds/${i}` }],
    annotations: [{ ...input.annotations[i], locator: `/annotations/${i}`, imageLocator: `/images/${i}` }],
  });
}

const issue = (code, locator, seriesId, relatedLocators = []) => ({ code, locator, seriesId, relatedLocators });

test('original IDC: missing license and both duplicate file IDs hold only affected series', () => {
  const input = manifest();
  delete input.series[0].license;
  input.images[1].fileId = input.images[0].fileId;
  const receipt = check(input);
  assert.deepEqual(receipt.issues, [
    issue('missing-license', '/series/0', 'red'),
    issue('duplicate-file-id', '/images/0/fileId', 'red', ['/images/1/fileId']),
    issue('duplicate-file-id', '/images/1/fileId', 'green', ['/images/0/fileId']),
  ]);
  assert.deepEqual(receipt.handoffSeriesIds, ['blue']);
  assertTrace(receipt, input, 2);
});

test('original OMERO ROI: wrong-image and wrong-axis links do not replace valid links', () => {
  const input = manifest();
  input.annotations.push(
    { id: 'roi-off-image', seriesId: 'red', imageId: 'image-blue', axis: 'x' },
    { id: 'roi-off-axis', seriesId: 'red', imageId: 'image-red', axis: 'z' },
  );
  const receipt = check(input);
  assert.deepEqual(receipt.issues, [
    issue('wrong-image', '/annotations/3/imageId', 'red', ['/images/2']),
    issue('wrong-axis', '/annotations/4/axis', 'red', ['/images/0/axes']),
  ]);
  assert.equal(receipt.series[0].status, 'held');
  assert.deepEqual(receipt.series[0].annotations, [{ ...input.annotations[0], locator: '/annotations/0', imageLocator: '/images/0' }]);
  assert.deepEqual(receipt.handoffSeriesIds, ['green', 'blue']);
  assertTrace(receipt, input, 1);
  assertTrace(receipt, input, 2);
});

test('original series rights: all three citations and licenses survive; unresolved rights block release eligibility', () => {
  const input = manifest();
  input.series[2].license = 'rights-pending';
  const receipt = check(input);
  assert.deepEqual(receipt.issues, [issue('unknown-license', '/series/2/license', 'blue')]);
  assert.deepEqual(receipt.series.map(({ id, citation, license }) => ({ id, citation, license })), input.series);
  assert.equal(receipt.series[2].status, 'held');
  assert.deepEqual(receipt.handoffSeriesIds, ['red', 'green']);
  assertTrace(receipt, input, 0);
  assertTrace(receipt, input, 1);
});

test('original staged inventory: report orphan and out-of-scope image without substituting an eligible link', () => {
  const input = manifest();
  input.images.push({ id: 'extra-image-green', seriesId: 'green', fileId: 'extra-file-green', axes: ['x'] });
  input.annotations.push({ id: 'roi-orphan', seriesId: 'green', imageId: 'absent-image', axis: 'x' });
  const receipt = check(input);
  assert.deepEqual(receipt.issues, [
    issue('out-of-scope-image', '/images/3/id', 'green'),
    issue('orphan-annotation', '/annotations/3/imageId', 'green'),
  ]);
  assert.equal(receipt.series[1].status, 'held');
  assert.deepEqual(receipt.series[1].images[1], { ...input.images[3], locator: '/images/3', scopeLocator: null });
  assert.deepEqual(receipt.handoffSeriesIds, ['red', 'blue']);
  assertTrace(receipt, input, 0);
  assertTrace(receipt, input, 2);
});

test('consolidated: three series isolate unknown license and orphan; one independently traceable handoff', () => {
  const input = manifest();
  input.series[0].license = 'unrecognized-rights';
  input.annotations[1].imageId = 'not-in-inventory';
  const receipt = check(input);
  assert.deepEqual(receipt.issues, [
    issue('unknown-license', '/series/0/license', 'red'),
    issue('orphan-annotation', '/annotations/1/imageId', 'green'),
  ]);
  assert.deepEqual(receipt.series.map(({ status }) => status), ['held', 'held', 'eligible-as-recorded']);
  assert.deepEqual(receipt.series[1].annotations, []);
  assert.deepEqual(receipt.handoffSeriesIds, ['blue']);
  assertTrace(receipt, input, 2);
});

test('opt-in, stale pins, ambiguous JSON and oversize inputs fail without a handoff receipt', () => {
  const bytes = Buffer.from(JSON.stringify(manifest()));
  const ambiguous = Buffer.from(bytes.toString().replace('"license":', '"lic\\u0065nse":"toy-license-b","license":'));
  for (const [input, args, error] of [
    [bytes, [sha256(bytes)], /expected --synthetic/],
    [bytes, ['--synthetic', sha256(Buffer.concat([bytes, Buffer.from('\n')]))], /pin mismatch/],
    [ambiguous, undefined, /duplicate JSON key/],
    [Buffer.alloc(64 * 1024 + 1, 0x20), undefined, /exceeds 64 KiB/],
  ]) {
    const child = run(input, args);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
    assert.match(child.stderr, error);
  }
});
