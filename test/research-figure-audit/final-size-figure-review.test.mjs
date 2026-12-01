import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-figure-audit/', import.meta.url);
const fixture = new URL('assets/final-size-review/', skill);
const script = fileURLToPath(new URL('scripts/check-final-size-review.mjs', skill));
const requestFile = new URL('request.json', fixture);
const requestBytes = readFileSync(requestFile);
const request = JSON.parse(requestBytes);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const figureDigest = revision => digest(readFileSync(new URL(`${revision}/export.txt`, fixture)));
const newReceipt = (revision = 'first') => ({
  schemaVersion: 1,
  requestSha256: digest(requestBytes),
  figureSha256: figureDigest(revision),
  reviewerId: 'synthetic-reviewer',
  views: request.views.map(view => ({ ...structuredClone(view), status: 'pass',
    observation: 'Synthetic note: labels and legend fit; braces { } and a "quoted": value.', findings: [] }))
});
const run = (receipt, revision = 'first', allowClosedPipe = false) => {
  const input = typeof receipt === 'string' ? receipt : JSON.stringify(receipt);
  const workspace = fileURLToPath(new URL(`${revision}/`, fixture));
  const result = spawnSync(process.execPath, [script, workspace, fileURLToPath(requestFile), '-'], { input, encoding: 'utf8' });
  // The bounded reader can close stdin before the parent finishes an oversized write.
  if (!(allowClosedPipe && result.error?.code === 'EPIPE')) assert.ifError(result.error);
  return result;
};
const resultFor = (receipt, code, revision) => {
  const result = run(receipt, revision);
  assert.equal(result.status, code, result.stderr);
  const output = JSON.parse(result.stdout);
  assert.equal(output.status, code === 0 ? 'exact-pass' : 'blocked');
  return output;
};
const reasons = output => output.blockers.map(item => item.reason);

const clippedLegend = {
  id: 'clipped-legend', status: 'open', locator: 'Proof page 3, panel B, top right',
  criterion: 'Entire legend lies inside the right column edge.',
  observation: 'Last legend entry extends 2 mm beyond the edge.',
  retest: 'At 85 mm final width, confirm that all legend text is visible.', resolution: null
};
const smallLabel = {
  id: 'small-label', status: 'open', locator: 'Proof page 3, panel A, bottom axis',
  criterion: 'Axis labels are at least 7 pt in this synthetic venue.', observation: 'Axis label measured 5 pt.',
  retest: 'Measure the axis label again on the revised proof at 85 mm final width.', resolution: null
};

test('exact pass binds raw request, receipt and actual export bytes, without claiming visual verification', () => {
  const receipt = newReceipt();
  const raw = `  ${JSON.stringify(receipt, null, 2)}\n`;
  const output = resultFor(raw, 0);
  assert.equal(output.requestSha256, digest(requestBytes));
  assert.equal(output.figureSha256, figureDigest('first'));
  assert.equal(output.receiptSha256, digest(raw));
  assert.deepEqual(output.blockers, []);
  assert.match(output.scope, /no rendering, accessibility verification/);
});

test('different local bytes under the same export name invalidate the prior receipt', () => {
  const output = resultFor(newReceipt(), 1, 'revised');
  assert.equal(output.figureSha256, figureDigest('revised'));
  assert.notEqual(output.figureSha256, figureDigest('first'));
  assert.deepEqual(reasons(output), ['figure-digest-mismatch']);
});

test('request digest and each reading context field must match exactly', () => {
  const receipt = newReceipt();
  receipt.requestSha256 = '0'.repeat(64);
  assert.deepEqual(reasons(resultFor(receipt, 1)), ['request-digest-mismatch']);
  for (const [field, value] of Object.entries({ width: 86, height: 51, unit: 'cm', placement: 'Proof page 4' })) {
    const receipt = newReceipt();
    receipt.views[0].context[field] = value;
    assert.deepEqual(resultFor(receipt, 1).blockers, [{ reason: 'context-mismatch', view: 'print' }], field);
  }
});

test('declared pass does not override open findings; a fresh same-size retest can record resolution', () => {
  const initial = newReceipt();
  initial.views[0].findings.push(clippedLegend, smallLabel);
  assert.deepEqual(resultFor(initial, 1).blockers, [
    { reason: 'open-finding', view: 'print', finding: 'clipped-legend' },
    { reason: 'open-finding', view: 'print', finding: 'small-label' }
  ]);
  const retest = newReceipt('revised');
  retest.views[0].findings = [
    { ...clippedLegend, status: 'resolved', resolution: 'Legend is fully within the column on revised proof at 85 mm.' },
    { ...smallLabel, status: 'resolved', resolution: 'Measured 7 pt on the revised proof at 85 mm.' }
  ];
  resultFor(retest, 0, 'revised');
});

test('missing, not-tested, failed, and unexpected views cannot pass', () => {
  const receipt = newReceipt();
  const [screen] = receipt.views.splice(1, 1);
  assert.deepEqual(reasons(resultFor(receipt, 1)), ['missing-view']);
  receipt.views.push({ ...screen, status: 'not-tested', observation: null });
  assert.deepEqual(reasons(resultFor(receipt, 1)), ['not-tested']);
  receipt.views[1] = { ...screen, status: 'fail', observation: 'Synthetic failure.' };
  assert.deepEqual(reasons(resultFor(receipt, 1)), ['failed-view']);
  receipt.views[1] = screen;
  receipt.views.push({ ...screen, id: 'other' });
  assert.deepEqual(reasons(resultFor(receipt, 1)), ['unexpected-view']);
});

test('reject duplicate and escaped-equivalent JSON decision keys before reporting a receipt', () => {
  const receipt = newReceipt();
  receipt.views[0].findings.push({ ...clippedLegend, status: 'resolved', resolution: 'Synthetic retest note.' });
  const raw = JSON.stringify(receipt);
  for (const bad of [
    raw.replace('"status":"pass"', '"status":"not-tested","status":"pass"'),
    raw.replace('"status":"resolved"', '"st\\u0061tus":"open","status":"resolved"'),
    raw.replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1')
  ]) {
    const result = run(bad);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Duplicate JSON key in receipt/);
  }
});

test('does not round a changed size into a match and caps piped receipts', () => {
  const receipt = newReceipt();
  const width = receipt.views[0].context.width;
  const rounded = JSON.stringify(receipt).replace(`"width":${width}`, `"width":${width}.000000000000000001`);
  const changed = run(rounded);
  assert.equal(changed.status, 2);
  assert.equal(changed.stdout, '');
  assert.match(changed.stderr, /canonical JSON numbers/);
  const oversized = run(' '.repeat(1024 * 1024 + 1), 'first', true);
  assert.equal(oversized.status, 2);
  assert.equal(oversized.stdout, '');
  assert.match(oversized.stderr, /size limit/);
});

test('reject missing units, invalid size, duplicate view IDs and empty resolution evidence', () => {
  for (const corrupt of [
    receipt => delete receipt.views[0].context.unit,
    receipt => { receipt.views[0].context.width = 0; },
    receipt => receipt.views.push(receipt.views[0]),
    receipt => receipt.views[0].findings.push({ ...smallLabel, status: 'resolved', resolution: '' })
  ]) {
    const receipt = newReceipt();
    corrupt(receipt);
    const result = run(receipt);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
  }
});
