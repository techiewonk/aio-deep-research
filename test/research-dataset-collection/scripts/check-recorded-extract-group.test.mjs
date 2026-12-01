import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const checker = fileURLToPath(new URL('../../../skills/research-dataset-collection/scripts/check-recorded-extract-group.mjs', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const january = { observedFrom: '2025-01-01', observedThrough: '2025-01-31' };
const february = { observedFrom: '2025-02-01', observedThrough: '2025-02-28' };
const row = (id, locator, value, options) => ({ id, fields: [{ id: 'counts', kind: 'observed', locator, value, ...january, ...options }] });
const page = (page, hasMore, ...records) => ({ page, hasMore, captureSha256: sha(JSON.stringify(records)), records });
const pick = (extractId, recordId) => ({ extractId, recordId });
const contains = { type: 'parent-includes-component', parentId: 'station', componentId: 'north' };

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'extract-group-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'saved-pages.json');
  const worklist = { kind: 'dataset-extract-worklist', schemaVersion: 1, extracts: [
    { id: 'march-file', revision: 'initial', retrievedOn: '2025-03-08', status: 'complete', total: 4, pages: [
      page(1, true, row('station', '/initial/station', 81), row('south', '/initial/south', 15)),
      page(2, false, row('north', '/initial/north', 0),
        row('remote', '/initial/remote', 27, { kind: 'estimated', method: 'synthetic panel' })),
    ] },
    { id: 'april-file', revision: 'corrected', retrievedOn: '2025-04-09', status: 'complete', total: 1,
      pages: [page(1, false, row('north', '/corrected/north', 5))] },
    { id: 'restricted', revision: 'attempt', retrievedOn: '2025-04-10', status: 'denied', total: null,
      reason: 'Fixture simulates access denial', pages: [] },
    { id: 'february-file', revision: 'partial-capture', retrievedOn: '2025-03-08', status: 'partial', total: 2,
      reason: 'Second page not saved', pages: [page(1, true, row('remote', '/feb/remote', 19,
        { ...february, kind: 'estimated', method: 'synthetic panel' }))] },
    { id: 'empty-file', revision: 'empty', retrievedOn: '2025-04-10', status: 'complete', total: 0, pages: [page(1, false)] },
  ] };
  const request = { kind: 'recorded-extract-group-request', schemaVersion: 1, fieldId: 'counts', ...january,
    entities: [{ recordId: 'station', role: 'parent' }, { recordId: 'north', role: 'component' },
      { recordId: 'south', role: 'standalone' }, { recordId: 'remote', role: 'standalone' }],
    relations: [contains], select: [pick('march-file', 'south'), pick('march-file', 'north')] };
  function save() {
    const bytes = Buffer.from(`﻿${JSON.stringify(worklist, null, 2).replaceAll('\n', '\r\n')}\r\n`);
    writeFileSync(path, bytes);
    request.inputSha256 = sha(bytes);
    return bytes;
  }
  const original = save();
  function run(input = JSON.stringify(request), file = path) {
    const result = spawnSync(process.execPath, [checker, file], { input, encoding: 'utf8', timeout: 35_000 });
    assert.ifError(result.error);
    const report = result.stdout ? JSON.parse(result.stdout) : null;
    if (report) {
      assert.equal(result.stderr, '');
      assert.equal(report.requestSha256, sha(input));
      assert.doesNotMatch(result.stdout, /"(?:value|sum|total|share)"\s*:/);
    }
    return { ...result, report };
  }
  return { path, original, request, worklist, run, save };
}

function outcome(result, status, issues) {
  assert.equal(result.status, issues.length ? 1 : 0, result.stderr || result.stdout);
  assert.equal(result.report.status, status);
  assert.deepEqual(result.report.issues, issues);
  return result.report;
}
const withheld = (result, issues) => outcome(result, 'aggregate-inputs-withheld', issues);
const eligible = result => outcome(result, 'eligible-as-recorded', []);

test('replays exact saved pages in one combined denied, revised, parent/component, estimate and zero case', t => {
  const f = fixture(t);
  f.request.select = [pick('march-file', 'station'), pick('march-file', 'north'), pick('april-file', 'north'),
    pick('march-file', 'remote'), pick('restricted', 'south'), pick('february-file', 'south')];
  const report = withheld(f.run(), ['selection-not-supported', 'multiple-versions-of-record', 'parent-and-component-selected', 'mixed-evidence-classes']);
  assert.equal(report.inputSha256, sha(f.original));
  assert.deepEqual(report.conflicts, [contains]);
  const [parent, first, revision, estimate, denied, missing] = report.selections;
  assert.equal(parent.field.page, 1);
  assert.deepEqual([first, revision].map(v => [v.revision, v.retrievedOn, v.field.observedFrom, v.field.observedThrough, v.field.state, v.field.locator]), [
    ['initial', '2025-03-08', '2025-01-01', '2025-01-31', 'observed-zero', '/initial/north'],
    ['corrected', '2025-04-09', '2025-01-01', '2025-01-31', 'observed', '/corrected/north'],
  ]);
  assert.deepEqual(estimate.field, { kind: 'estimated', state: 'estimated', page: 2,
    captureSha256: f.worklist.extracts[0].pages[1].captureSha256, locator: '/initial/remote', ...january, method: 'synthetic panel' });
  assert.deepEqual(denied.coverage, { status: 'denied', capturedRows: null, confirmedEmpty: false, issues: ['extract-not-completed'] });
  assert.equal(denied.field, null);
  assert.equal(missing.coverage.status, 'incomplete');
  assert.ok(missing.coverage.issues.includes('terminal-page-unverified'));
  assert.ok(missing.coverage.issues.includes('recorded-total-mismatch'));
  assert.deepEqual(missing.issues, ['coverage-not-recorded', 'record-not-found']);
  assert.equal(missing.field, null);
  assert.deepEqual(readFileSync(f.path), f.original);
});

test('eligible known selections use only their own complete replayed coverage; overlap alone withholds', t => {
  const f = fixture(t);
  assert.deepEqual(eligible(f.run()).selections.map(v => [v.field.page, v.field.state]), [[1, 'observed'], [2, 'observed-zero']]);
  f.request.select[0] = pick('march-file', 'station');
  assert.deepEqual(withheld(f.run(), ['parent-and-component-selected']).conflicts, [contains]);
  f.request.select.pop();
  eligible(f.run());
  f.request.select = [pick('march-file', 'remote')];
  assert.equal(eligible(f.run()).selections[0].field.locator, '/initial/remote');
});

test('partial estimate, absent extract, complete empty and literal zero are independent states', t => {
  const f = fixture(t);
  Object.assign(f.request, february, { select: [pick('february-file', 'remote'), pick('empty-file', 'south'), pick('not-collected', 'north')] });
  const [partial, empty, absent] = withheld(f.run(), ['selection-not-supported']).selections;
  assert.deepEqual(partial.issues, ['coverage-not-recorded']);
  assert.equal(partial.field.kind, 'estimated');
  assert.equal(partial.field.locator, '/feb/remote');
  assert.equal(partial.field.observedThrough, '2025-02-28');
  assert.equal(empty.coverage.confirmedEmpty, true);
  assert.equal(empty.coverage.capturedRows, 0);
  assert.deepEqual(empty.issues, ['record-not-found']);
  assert.equal(empty.field, null);
  assert.deepEqual(absent.issues, ['extract-not-found']);
  assert.equal(absent.coverage, null);
  assert.equal(absent.field, null);
  f.request.select = [pick('march-file', 'north')];
  const [outOfWindow] = withheld(f.run(), ['selection-not-supported']).selections;
  assert.deepEqual(outOfWindow.issues, ['observation-window-mismatch']);
  assert.equal(outOfWindow.field.state, 'observed-zero');
  assert.equal(outOfWindow.field.observedThrough, '2025-01-31');
});

test('null and omitted cells stay distinct from saved zero and modeled counts on a partial capture', t => {
  const f = fixture(t);
  const extract = f.worklist.extracts[0];
  extract.status = 'partial';
  extract.reason = 'Another page is missing';
  extract.total++;
  extract.pages[1].hasMore = true;
  extract.pages[0].records[0].fields = [{ id: 'counts', kind: 'unknown', value: null, reason: 'Not reported' }];
  extract.pages[0].records[1].fields[0].id = 'other-counts';
  f.save();
  f.request.select = ['station', 'south', 'north', 'remote'].map(id => pick('march-file', id));
  const [unknown, omitted, zero, estimate] = withheld(f.run(), ['selection-not-supported', 'parent-and-component-selected', 'mixed-evidence-classes']).selections;
  assert.deepEqual(unknown.issues, ['coverage-not-recorded', 'field-unavailable']);
  assert.equal(unknown.field.kind, 'unknown');
  assert.equal(unknown.field.reason, 'Not reported');
  assert.deepEqual(omitted.issues, ['coverage-not-recorded', 'field-not-found']);
  assert.equal(omitted.field, null);
  assert.equal(zero.field.state, 'observed-zero');
  assert.equal(estimate.field.state, 'estimated');
  assert.ok([unknown, omitted, zero, estimate].every(v => v.coverage.status === 'incomplete'));
});

test('duplicate archived IDs and missing terminal page block completeness even with matching row count', t => {
  const f = fixture(t);
  const pages = f.worklist.extracts[0].pages;
  pages[0].records[1] = row('north', '/initial/ambiguous', 36);
  pages[1].hasMore = true;
  f.save();
  f.request.select = [pick('march-file', 'north'), pick('march-file', 'remote')];
  const [ambiguous, estimate] = withheld(f.run(), ['selection-not-supported']).selections;
  assert.deepEqual(ambiguous.coverage.issues, ['duplicate-record-id', 'terminal-page-unverified']);
  assert.deepEqual(ambiguous.issues, ['coverage-not-recorded', 'ambiguous-record']);
  assert.equal(ambiguous.field, null);
  assert.equal(estimate.field.locator, '/initial/remote');
});

test('invalid decisions reject reversed or duplicate edges, duplicate picks, and escaped duplicate object keys', t => {
  const f = fixture(t);
  const raw = JSON.stringify(f.request);
  const invalid = (input, message) => {
    const result = f.run(input);
    assert.equal(result.status, 1);
    assert.equal(result.report, null);
    assert.match(result.stderr, message);
  };
  invalid(raw.replace('"role":"parent"', '"role":"standalone","r\\u006fle":"parent"'), /Duplicate JSON decision key/);
  invalid(raw.replace('"parentId":"station","componentId":"north"', '"parentId":"north","componentId":"station"'), /parent relation/);
  invalid(JSON.stringify({ ...f.request, relations: [contains, contains] }), /parent relation/);
  invalid(JSON.stringify({ ...f.request, select: [f.request.select[0], f.request.select[0]] }), /Duplicate extract group selection/);
  invalid(' '.repeat(64 * 1024 + 1), /request exceeds 64 KiB/);
});

test('stale pin, helper rejection, and oversized worklist cannot yield checked inputs', t => {
  const f = fixture(t);
  writeFileSync(f.path, Buffer.concat([f.original, Buffer.from(' ')]));
  assert.equal(withheld(f.run(), ['input-digest-mismatch']).selections, undefined);
  const invalid = Buffer.from(JSON.stringify(f.worklist).replace('"extracts":', '"extr\\u0061cts":[],"extracts":'));
  writeFileSync(f.path, invalid);
  f.request.inputSha256 = sha(invalid);
  assert.equal(withheld(f.run(), ['coverage-replay-failed']).selections, undefined);
  writeFileSync(f.path, Buffer.alloc(1024 * 1024 + 1));
  const result = f.run();
  assert.equal(result.status, 1);
  assert.equal(result.report, null);
  assert.match(result.stderr, /Worklist exceeds 1 MiB/);
});
