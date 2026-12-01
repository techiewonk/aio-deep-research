import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = new URL('../../skills/research-revision-verification/scripts/', import.meta.url);
const scopedChecker = 'check-scoped-review-evidence.mjs';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const batch = (id, paths, { lens = 'diff', required = true } = {}) => ({ id, lens, paths, required });
const skipped = (id, reason) => ({ id, verdict: 'skipped', reads: [], reason });
const record = (batches, receipts) => ({ kind: 'scoped-review-evidence', schemaVersion: 1, batches, receipts });
const statuses = output => output.results.map(row => [row.id, row.status]);

function fixture(t, sources) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'partial-review-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = name => join(root, name);
  // Expectations come from the controlled fixture bytes; only the checker reads disk inputs.
  const contents = new Map();
  function put(name, text) {
    const bytes = Buffer.from(text);
    contents.set(name, bytes);
    writeFileSync(path(name), bytes);
  }
  for (const [name, text] of Object.entries(sources)) put(name, text);
  const pin = path => {
    assert.ok(contents.has(path), `No fixture bytes for ${path}`);
    return { path, sha256: sha(contents.get(path)) };
  };
  const lines = name => new TextDecoder('utf-8', { fatal: true }).decode(contents.get(name)).split('\n');
  const anchor = (name, line) => {
    const excerpt = lines(name)[line - 1];
    assert.ok(excerpt);
    return { ...pin(name), line, excerpt };
  };
  const receipt = ({ id, paths }, verdict, details = {}) => ({ id, verdict, reads: paths.map(pin), ...details });
  function run(checker, args, raw, exit, diagnostic) {
    put('record.json', raw);
    const result = spawnSync(process.execPath, [fileURLToPath(new URL(checker, scripts)), ...args, path('record.json')], {
      encoding: 'buffer', timeout: 10_000, maxBuffer: 256 * 1024,
    });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    const decode = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    assert.equal(result.status, exit, decode(result.stderr) || decode(result.stdout));
    if (exit === 2) {
      assert.equal(result.stdout.length, 0);
      assert.match(decode(result.stderr), diagnostic);
      return;
    }
    assert.equal(result.stderr.length, 0);
    const output = JSON.parse(decode(result.stdout));
    assert.equal(output.recordSha256, sha(raw));
    return output;
  }
  const json = value => Buffer.from(`${JSON.stringify(value)}\n`);
  function scoped(batches, receipts, blockers) {
    const output = run(scopedChecker, [root], json(record(batches, receipts)), blockers.length ? 1 : 0);
    assert.equal(output.status, blockers.length ? 'blocked' : 'clean');
    assert.deepEqual(output.blockingBatchIds, blockers);
    assert.deepEqual(output.results.map(({ id, lens, paths, required }) => ({ id, lens, paths, required })), batches);
    const byId = new Map(receipts.map(row => [row.id, row]));
    assert.deepEqual(output.results.map(row => row.receipt), batches.map(({ id }) => byId.get(id) ?? null));
    return output;
  }
  const rejectsScoped = (value, diagnostic) => run(scopedChecker, [root], Buffer.isBuffer(value) ? value : json(value), 2, diagnostic);
  const context = (prior, current, value) => run('check-review-context-and-delivery.mjs', [path(prior), path(current)], json(value), 0);
  const replaceWithDirectory = name => {
    rmSync(path(name));
    contents.delete(name);
    mkdirSync(path(name));
  };
  return { put, pin, lines, anchor, receipt, scoped, rejectsScoped, context, replaceWithDirectory };
}

// Illustrative accounting for this fixture, not an inference of independence or a production merge rule.
function groupCurrentFindings(output, fixture) {
  const groups = new Map();
  for (const row of output.results.filter(row => row.status === 'findings')) {
    const { anchor, severity } = row.receipt.observation;
    assert.deepEqual(anchor, fixture.anchor(anchor.path, anchor.line));
    assert.ok(row.reads.some(read => read.path === anchor.path && read.status === 'current-read' && read.currentSha256 === anchor.sha256));
    const key = JSON.stringify([anchor.path, anchor.sha256, anchor.line]);
    const group = groups.get(key) ?? { anchor, reports: [] };
    group.reports.push({ batchId: row.id, severity });
    groups.set(key, group);
  }
  return [...groups.values()];
}

test('original: producer pass and a reviewer label leave the required finding unanswered', t => {
  const f = fixture(t, { 'prior.txt': 'Rows: 3\n', 'current.txt': 'Rows: 4\n', 'producer.txt': 'Formatting check: pass\n' });
  const producer = batch('producer-format', ['producer.txt']);
  const independent = batch('independent-row-count', ['current.txt']);
  const output = f.scoped([producer, independent], [f.receipt(producer, 'pass')], [independent.id]);
  assert.deepEqual(statuses(output), [[producer.id, 'current'], [independent.id, 'missing-path-batch']]);
  const priorSha256 = f.pin('prior.txt').sha256;
  const currentSha256 = f.pin('current.txt').sha256;
  const binding = { runId: 'synthetic-row-count', candidateSha256: currentSha256 };
  const request = { ...binding, id: independent.id, reviewerLabel: 'imported-reviewer-label', claimIds: ['required-row-count-finding'], response: null };
  const producerCheck = { ...binding, state: 'passed', evidenceSha256: f.pin('producer.txt').sha256 };
  const result = f.context('prior.txt', 'current.txt', {
    kind: 'review-context-and-delivery', schemaVersion: 1, runId: binding.runId,
    priorSha256, currentSha256, requests: [request], producerCheck, handback: null,
  });
  assert.equal(result.currentSha256, currentSha256);
  assert.equal(result.priorSha256, priorSha256);
  assert.deepEqual(result.producerCheck, producerCheck);
  assert.deepEqual(result.requests, [{ request, status: 'queued', claims: [{ claimId: 'required-row-count-finding', status: 'unanswered' }] }]);
  assert.deepEqual(result.restartPoints, [{ ...binding, requestId: request.id, reviewerLabel: request.reviewerLabel,
    claimId: 'required-row-count-finding', reason: 'unanswered' }]);
});

test('original: optional absence does not excuse unreadable required input; duplicate current findings count once', t => {
  const f = fixture(t, { 'table.txt': 'Units: not specified\n', 'methods.txt': 'Synthetic methods\n' });
  const first = batch('table-review', ['table.txt']);
  const second = batch('units-review', ['table.txt'], { lens: 'documentation' });
  const required = batch('required-methods', ['methods.txt']);
  const optional = batch('cover-note', ['absent-note.txt'], { required: false });
  const anchor = f.anchor('table.txt', 1);
  const findings = [first, second].map(spec => f.receipt(spec, 'findings', { observation: { anchor, severity: 'low' } }));
  const absent = skipped(optional.id, 'The optional cover note was not supplied.');
  const requiredReceipt = f.receipt(required, 'pass');
  // A directory at a previously pinned ordinary file path is deterministically unreadable as source input.
  f.replaceWithDirectory('methods.txt');
  const specs = [first, second, required, optional];
  f.rejectsScoped(record(specs, [...findings, requiredReceipt, absent]), /Input must be an ordinary file/);
  // The rejected combined record is not clean. Replay its readable reports separately for diagnostic accounting.
  const blockers = [first.id, second.id, required.id];
  const readable = [...findings, absent];
  const diagnostic = f.scoped(specs, readable, blockers);
  assert.deepEqual(statuses(diagnostic), [[first.id, 'findings'], [second.id, 'findings'], [required.id, 'missing-path-batch'],
    [optional.id, 'optional-skipped']]);
  assert.deepEqual(groupCurrentFindings(diagnostic, f), [{ anchor, reports: [first, second].map(({ id }) => ({ batchId: id, severity: 'low' })) }]);
  f.put('table.txt', 'Units: cases\n');
  const changed = f.scoped(specs, readable, blockers);
  assert.deepEqual(statuses(changed).slice(0, 2), [[first.id, 'stale-read'], [second.id, 'stale-read']]);
  assert.deepEqual(groupCurrentFindings(changed, f), []);
});

test('original: three declared symbols retain clean, finding and missing outcomes', t => {
  const f = fixture(t, { 'mean.txt': 'mean | unit: cases\n', 'total.txt': 'total | unit: missing\n', 'count.txt': 'count | unit: cases\n' });
  const specs = ['mean', 'total', 'count'].map(symbol => batch(symbol, [`${symbol}.txt`]));
  const [mean, total] = specs;
  assert.equal(f.lines('mean.txt')[0], 'mean | unit: cases');
  const anchor = f.anchor('total.txt', 1);
  assert.equal(anchor.excerpt, 'total | unit: missing');
  const output = f.scoped(specs, [f.receipt(mean, 'pass'), f.receipt(total, 'findings', { observation: { anchor, severity: 'low' } })], ['total', 'count']);
  assert.deepEqual(statuses(output), [['mean', 'current'], ['total', 'findings'], ['count', 'missing-path-batch']]);
  assert.deepEqual(output.results[2].uncitedPaths, ['count.txt']);
  assert.equal(output.results[0].reads[0].currentSha256, f.pin('mean.txt').sha256);
});

test('original: static benign C boundary check leaves the build target uninspected', t => {
  const f = fixture(t, { 'labels.c': 'enum { first_label = 1, last_label = 12 };\n', 'labels-spec.txt': 'First label: 1\n',
    Makefile: 'label-table: labels.c\n' });
  const boundary = batch('first-label-boundary', ['labels.c', 'labels-spec.txt']);
  const target = batch('label-table-build-target', ['Makefile'], { lens: 'architecture' });
  const actual = /^enum \{ first_label = ([1-9][0-9]*), last_label = [1-9][0-9]* \};$/u.exec(f.lines('labels.c')[0]);
  const expected = /^First label: ([1-9][0-9]*)$/u.exec(f.lines('labels-spec.txt')[0]);
  assert.ok(actual && expected);
  assert.equal(actual[1], expected[1]);
  const output = f.scoped([boundary, target], [f.receipt(boundary, 'pass')], [target.id]);
  assert.deepEqual(statuses(output), [[boundary.id, 'current'], [target.id, 'missing-path-batch']]);
  assert.deepEqual(output.results[1].reads, []);
});

test('original: same-anchor severity disagreement survives an absent third lens', t => {
  const f = fixture(t, { 'summary.txt': 'Units: not specified\n' });
  const analysis = batch('analysis', ['summary.txt']);
  const documentation = batch('documentation', ['summary.txt'], { lens: 'documentation' });
  const architecture = batch('architecture', ['summary.txt'], { lens: 'architecture' });
  const anchor = f.anchor('summary.txt', 1);
  const reports = [f.receipt(analysis, 'findings', { observation: { anchor, severity: 'high' } }),
    f.receipt(documentation, 'findings', { observation: { anchor, severity: 'low' } })];
  const output = f.scoped([analysis, documentation, architecture], reports, [analysis.id, documentation.id, architecture.id]);
  assert.deepEqual(statuses(output), [[analysis.id, 'findings'], [documentation.id, 'findings'], [architecture.id, 'missing-path-batch']]);
  assert.deepEqual(groupCurrentFindings(output, f), [{ anchor, reports: [{ batchId: analysis.id, severity: 'high' },
    { batchId: documentation.id, severity: 'low' }] }]);
  assert.equal(output.results[2].receipt, null);
});

test('original: two clean groups do not complete three declared groups', t => {
  const f = fixture(t, { 'intro.txt': 'Sample introduction\n', 'table.txt': 'Sample table\n', 'methods.txt': 'Sample methods\n' });
  const groups = [batch('text-group', ['intro.txt']), batch('table-group', ['table.txt']), batch('methods-group', ['methods.txt'])];
  const checked = groups.slice(0, 2).map(spec => f.receipt(spec, 'pass'));
  const output = f.scoped(groups, checked, ['methods-group']);
  assert.deepEqual(statuses(output), [['text-group', 'current'], ['table-group', 'current'], ['methods-group', 'missing-path-batch']]);
  assert.ok(!output.results.some(row => row.status === 'findings'));
  const complete = f.scoped(groups, [...checked, f.receipt(groups[2], 'pass')], []);
  assert.deepEqual(statuses(complete), groups.map(({ id }) => [id, 'current']));
});

test('original: a demonstrated mismatch is distinct from a provisional concern and an unreviewed helper', t => {
  const f = fixture(t, { 'summary.txt': 'Reported total: 7\nGroup counts: 1, 3\nReporting period: not supplied\n', 'helper.txt': 'Helper glossary\n' });
  const inspected = batch('reconcile-totals', ['summary.txt']);
  const unreviewed = batch('helper-read', ['helper.txt']);
  const [totalLine, countLine] = f.lines('summary.txt');
  const total = /^Reported total: ([0-9]+)$/u.exec(totalLine);
  const counts = /^Group counts: ([0-9]+), ([0-9]+)$/u.exec(countLine);
  assert.ok(total && counts);
  const reported = Number(total[1]);
  const recomputed = Number(counts[1]) + Number(counts[2]);
  assert.equal(reported, 7);
  assert.equal(recomputed, 4);
  assert.notEqual(reported, recomputed);
  const demonstrated = { id: 'total-mismatch', classification: 'demonstrated', reported, recomputed,
    anchors: [f.anchor('summary.txt', 1), f.anchor('summary.txt', 2)] };
  const period = f.anchor('summary.txt', 3);
  assert.equal(period.excerpt, 'Reporting period: not supplied');
  const provisional = { id: 'possible-period-mismatch', classification: 'provisional', confidence: 'low',
    reason: 'The group tallies do not give a reporting period, so a period mismatch cannot be checked.', anchors: [period] };
  const output = f.scoped([inspected, unreviewed], [f.receipt(inspected, 'findings', { demonstrated, provisional })], [inspected.id, unreviewed.id]);
  assert.deepEqual(statuses(output), [[inspected.id, 'findings'], [unreviewed.id, 'missing-path-batch']]);
  for (const evidence of [demonstrated, provisional]) {
    assert.deepEqual(output.results[0].receipt[evidence.classification], evidence);
    for (const { path, sha256 } of evidence.anchors) {
      assert.ok(output.results[0].reads.some(read => read.path === path && read.currentSha256 === sha256 && read.status === 'current-read'));
    }
  }
  assert.deepEqual(output.results[1].reads, []);
});

test('consolidated: missing path batch, changed head and explicit optional skip stay distinct', t => {
  const f = fixture(t, { 'summary.txt': 'Rows: 4\n', 'method.txt': 'Group by sample\n' });
  const missing = batch('summary-review', ['summary.txt']);
  const changed = batch('method-review', ['method.txt']);
  const optional = batch('cover-note', ['absent-note.txt'], { lens: 'documentation', required: false });
  const specs = [missing, changed, optional];
  const previous = f.receipt(changed, 'pass');
  const absent = skipped(optional.id, 'Optional cover note was not supplied.');
  const receipts = [previous, absent];
  const before = f.scoped(specs, receipts, [missing.id]);
  assert.deepEqual(statuses(before), [[missing.id, 'missing-path-batch'], [changed.id, 'current'], [optional.id, 'optional-skipped']]);
  f.put('method.txt', 'Group by period\n');
  const after = f.scoped(specs, receipts, [missing.id, changed.id]);
  assert.equal(after.recordSha256, before.recordSha256);
  assert.deepEqual(statuses(after), [[missing.id, 'missing-path-batch'], [changed.id, 'stale-read'], [optional.id, 'optional-skipped']]);
  assert.deepEqual(after.results[0].uncitedPaths, ['summary.txt']);
  assert.deepEqual(after.results[1].reads, [{ path: 'method.txt', citedSha256: previous.reads[0].sha256,
    currentSha256: f.pin('method.txt').sha256, status: 'stale-read' }]);
  assert.deepEqual(after.results[2], before.results[2]);
  const complete = f.scoped(specs, [f.receipt(missing, 'pass'), f.receipt(changed, 'pass'), absent], []);
  assert.deepEqual(statuses(complete), [[missing.id, 'current'], [changed.id, 'current'], [optional.id, 'optional-skipped']]);
});

test('scoped replay rejects malformed, ambiguous and oversized records without disposition', t => {
  const f = fixture(t, {});
  f.rejectsScoped(Buffer.from('{'), /Invalid scoped review JSON/);
  f.rejectsScoped(Buffer.from('{"id":1,"\\u0069d":2}'), /Duplicate JSON object key/);
  f.rejectsScoped(Buffer.from([0x22, 0xff, 0x22]), /Could not read selected local input/);
  f.rejectsScoped(Buffer.alloc(1024 * 1024 + 1, 0x20), /Input must be an ordinary file of at most 1 MiB/);
});
