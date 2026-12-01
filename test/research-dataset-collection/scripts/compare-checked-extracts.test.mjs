import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/compare-checked-extracts.mjs', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const page = (n, hasMore, ...records) => ({ page: n, hasMore, captureSha256: hash(`toy page ${n}`), records });
const field = (id, value, options = {}) => ({ id, kind: 'observed', value, locator: `/toy/${id}`,
  observedFrom: '2025-01-01', observedThrough: '2025-01-31', ...options });
const record = (id, ...fields) => ({ id, fields });
const worklist = (...extracts) => ({ kind: 'dataset-extract-worklist', schemaVersion: 1, extracts });
const denied = id => ({ id, status: 'denied', revision: 'snapshot', retrievedOn: '2025-04-01', reason: 'Access denied', total: null, pages: [] });
const extract = (side, options = {}) => ({ id: side, status: 'complete', revision: `snapshot-${side}`,
  retrievedOn: side === 'left' ? '2025-03-05' : '2025-04-09', total: 2, pages: [
    page(1, true, record('parent', field('visits', 100))),
    page(2, false, record('component', field('visits', side === 'left' ? 0 : 55, { locator: `/toy/${side}/component/visits` }),
      { id: 'masked', kind: 'withheld', value: null, reason: 'Not released' },
      { id: 'unknown', kind: 'unknown', value: null, reason: 'Not collected' })),
  ], ...options });
const serialize = (value, side) => Buffer.isBuffer(value) ? value : Buffer.from(side === 'left'
  ? `﻿${JSON.stringify(value, null, 2).replaceAll('\n', '\r\n')}\r\n` : `${JSON.stringify(value)}\n`);

function setup(t, left = worklist(extract('left')), right = worklist(extract('right'))) {
  const dir = mkdtempSync(join(tmpdir(), 'checked-extract-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = [join(dir, 'left.json'), join(dir, 'right.json')];
  const original = [serialize(left, 'left'), serialize(right, 'right')];
  for (const [i, path] of paths.entries()) writeFileSync(path, original[i]);
  const request = { kind: 'checked-extract-comparison-request', schemaVersion: 1 };
  for (const [i, side] of ['left', 'right'].entries()) request[side] = {
    inputSha256: hash(original[i]), extractId: side, recordId: 'component', fieldId: 'visits', unit: 'events', grain: 'component/month',
  };
  return { original, paths, request, run(input = JSON.stringify(request), files = paths) {
    const child = spawnSync(process.execPath, [script, ...files], { input, encoding: 'utf8' });
    assert.ifError(child.error);
    return { ...child, report: child.stdout ? JSON.parse(child.stdout) : null, requestSha256: hash(input) };
  } };
}

function withheld(result, issues) {
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  assert.equal(result.report.status, 'comparison-withheld');
  assert.deepEqual(result.report.issues, issues);
  assert.equal(result.report.comparison, null);
  assert.equal(result.report.requestSha256, result.requestSha256);
  assert.doesNotMatch(result.stdout, /"(?:value|observedZero|capturedRows)"/);
  return result.report;
}

test('replays two exact saved inputs and binds the selected page, field and time axes to the comparison', t => {
  const f = setup(t, worklist(denied('denied-sibling'), extract('left')));
  const result = f.run();
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const { report } = result;
  assert.equal(report.status, 'compatible-as-recorded');
  assert.equal(report.requestSha256, result.requestSha256);
  assert.equal(report.unitAndGrainBasis, 'declared-in-comparison-request');
  assert.deepEqual(report.issues, []);
  for (const [i, side] of ['left', 'right'].entries()) {
    const view = report[side];
    const { inputSha256, extractId, recordId, fieldId, unit, grain } = f.request[side];
    assert.deepEqual(view, { inputSha256, extractId, recordId, fieldId,
      coverageStatus: 'coverage-recorded', coverageIssues: [], confirmedEmpty: false, fieldKind: 'observed', page: 2,
      context: { id: extractId, revision: `snapshot-${side}`, retrievedOn: i ? '2025-04-09' : '2025-03-05',
        coverageStatus: 'coverage-recorded', coverageInputSha256: inputSha256, observedFrom: '2025-01-01',
        observedThrough: '2025-01-31', unit, grain, field: { id: 'visits', kind: 'observed', locator: `/toy/${side}/component/visits` } },
    });
    assert.deepEqual(report.comparison[side], view.context);
    assert.deepEqual(readFileSync(f.paths[i]), f.original[i]);
  }
  const pair = { kind: 'recorded-extract-summary-pair', schemaVersion: 1, left: report.left.context, right: report.right.context };
  assert.equal(report.comparison.inputSha256, hash(JSON.stringify(pair)));
  assert.doesNotMatch(result.stdout, /"(?:value|observedZero|capturedRows)"/);
});

test('two checked estimate contexts preserve locator and method; a denied query stays distinct from empty', t => {
  const [left, right] = ['left', 'right'].map(side => {
    const row = extract(side);
    Object.assign(row.pages[1].records[0].fields[0], { kind: 'estimated', method: `toy panel ${side}` });
    return row;
  });
  const f = setup(t, worklist(left, denied('restricted')), worklist(right));
  const result = f.run();
  assert.equal(result.status, 0, result.stderr || result.stdout);
  for (const side of ['left', 'right']) assert.deepEqual(result.report.comparison[side].field,
    { id: 'visits', kind: 'estimated', locator: `/toy/${side}/component/visits`, method: `toy panel ${side}` });
  f.request.left.extractId = 'restricted';
  const view = withheld(f.run(), ['left-coverage-not-recorded']).left;
  assert.equal(view.coverageStatus, 'denied');
  assert.equal(view.confirmedEmpty, false);
  assert.equal(view.context, null);
});

test('stale raw pins (even whitespace-only changes), swapped bytes and missing files fail closed', t => {
  const f = setup(t);
  const swapped = withheld(f.run(undefined, f.paths.toReversed()), ['left-input-digest-mismatch', 'right-input-digest-mismatch']);
  assert.equal(swapped.left, null);
  assert.equal(swapped.right, null);
  writeFileSync(f.paths[1], Buffer.concat([f.original[1], Buffer.from('\n')]));
  const stale = withheld(f.run(), ['right-input-digest-mismatch']);
  assert.equal(stale.right, null);
  rmSync(f.paths[1]);
  withheld(f.run(), ['right-worklist-unreadable']);
});

test('denied selection cannot borrow a complete sibling; a missing terminal page blocks a captured field', t => {
  const truncated = extract('right');
  truncated.pages.pop();
  const f = setup(t, worklist(extract('sibling'), denied('left')), worklist(truncated));
  f.request.right.recordId = 'parent'; // present on the first page, but not sufficient for coverage
  const output = withheld(f.run(), ['left-coverage-not-recorded', 'right-coverage-not-recorded']);
  assert.equal(output.left.coverageStatus, 'denied');
  assert.deepEqual(output.left.coverageIssues, ['extract-not-completed']);
  assert.equal(output.right.coverageStatus, 'incomplete');
  assert.deepEqual(output.right.coverageIssues, ['terminal-page-unverified', 'recorded-total-mismatch']);
  for (const side of ['left', 'right']) {
    assert.equal(output[side].context, null);
    assert.equal(output[side].confirmedEmpty, false);
  }
});

test('wrong selectors, withheld or unknown fields and genuinely empty extracts do not supply observations', t => {
  const f = setup(t, worklist(extract('left'), extract('empty', { total: 0, pages: [page(1, false)] })));
  for (const [key, value, issue] of [
    ['extractId', 'missing', 'extract-not-found'], ['recordId', 'missing', 'record-not-found'], ['fieldId', 'missing', 'field-not-found'],
    ['fieldId', 'masked', 'field-unavailable'], ['fieldId', 'unknown', 'field-unavailable'],
  ]) {
    const request = structuredClone(f.request);
    request.left[key] = value;
    const output = withheld(f.run(JSON.stringify(request)), [`left-${issue}`]);
    assert.equal(output.left?.context ?? null, null);
    if (value === 'masked' || value === 'unknown') assert.equal(output.left.fieldKind, value === 'masked' ? 'withheld' : 'unknown');
  }
  f.request.left.extractId = 'empty';
  const empty = withheld(f.run(), ['left-record-not-found']);
  assert.equal(empty.left.confirmedEmpty, true);
  assert.equal(empty.left.context, null);
});

test('changed windows and observed versus estimated evidence are preserved, not combined', t => {
  const right = extract('right');
  Object.assign(right.pages[1].records[0].fields[0], { kind: 'estimated', method: 'toy panel', observedFrom: '2025-01-02' });
  const f = setup(t, undefined, worklist(right));
  const output = withheld(f.run(), ['observation-window-mismatch', 'evidence-class-mismatch']);
  assert.equal(output.left.context.observedFrom, '2025-01-01');
  assert.equal(output.right.context.observedFrom, '2025-01-02');
  assert.equal(output.left.context.field.kind, 'observed');
  assert.deepEqual(output.right.context.field, { id: 'visits', kind: 'estimated', locator: '/toy/right/component/visits', method: 'toy panel' });
});

test('declared parent/component grain, units and field identity gate the handoff separately', t => {
  const right = extract('right');
  right.pages[1].records[0].fields.push(field('departures', 15));
  const f = setup(t, undefined, worklist(right));
  for (const [change, issue] of [
    [{ recordId: 'parent', grain: 'parent/month' }, 'grain-mismatch'],
    [{ unit: 'people' }, 'unit-mismatch'], [{ fieldId: 'departures' }, 'field-mismatch'],
  ]) {
    const request = structuredClone(f.request);
    Object.assign(request.right, change);
    withheld(f.run(JSON.stringify(request)), [issue]);
  }
});

test('rejects duplicate decision keys and rejects overrides disguised as a request', t => {
  const f = setup(t);
  const raw = JSON.stringify(f.request);
  for (const duplicate of [
    raw.replace('"schemaVersion":1', '"schemaVersion":1,"schemaVersion":1'),
    raw.replace('"fieldId":"visits"', '"fieldId":"masked","field\\u0049d":"visits"'),
  ]) {
    const result = f.run(duplicate);
    assert.equal(result.status, 1);
    assert.equal(result.report, null);
    assert.match(result.stderr, /Duplicate JSON decision key/);
  }
  f.request.left.coverageStatus = 'coverage-recorded';
  const result = f.run();
  assert.equal(result.status, 1);
  assert.equal(result.report, null);
  assert.match(result.stderr, /Invalid left selection/);
});

test('a matching pin is not enough: exact bytes must pass the recorded-extract checker', t => {
  const raw = JSON.stringify(worklist(extract('left')));
  for (const invalid of [raw.replace('"value":0', '"value":1e-400'),
    raw.replace('"status":"complete"', '"status":"denied","statu\\u0073":"complete"')]) {
    const f = setup(t, Buffer.from(invalid));
    const output = withheld(f.run(), ['left-coverage-replay-failed']);
    assert.equal(output.left, null);
  }
});
