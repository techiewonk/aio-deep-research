import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, mkdtempSync, openSync, readSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-manuscript-drafting/', import.meta.url);
const script = fileURLToPath(new URL('scripts/verify-copyedit.mjs', skill));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

function readBounded(file, limit) {
  const fd = openSync(file, 'r');
  try {
    const stat = fstatSync(fd);
    assert.ok(stat.isFile() && stat.size <= limit, 'Expected a bounded regular fixture file');
    const bytes = Buffer.alloc(stat.size + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (!count) break;
      size += count;
    }
    assert.equal(size, stat.size, 'Fixture size changed during read');
    return bytes.subarray(0, size);
  } finally {
    closeSync(fd);
  }
}

const asset = new URL('assets/copyedit-localized-diagnostics.md', skill);
const doc = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readBounded(asset, 16 * 1024));
const fences = [...doc.matchAll(/^```json\r?\n([\s\S]*?)\r?\n^```\r?$/gm)];
assert.equal(fences.length, 1);
const fixtureText = fences[0][1].replaceAll('\r\n', '\n');
const fixtures = JSON.parse(fixtureText);
// The checked-in fence uses canonical formatting; a duplicate key or noncanonical number cannot round-trip.
assert.equal(fixtureText, JSON.stringify(fixtures, null, 2));
assert.deepEqual(Object.keys(fixtures), ['consolidation', 'wayfinding', 'bilingual', 'typesetting']);

function anchor(source, { start, end, before }) {
  const bytes = Buffer.from(source);
  assert.ok(Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && start < end && end <= bytes.length);
  assert.deepEqual(bytes.subarray(start, end), Buffer.from(before));
  return { start, end, before };
}

function review(t, { source, sourceSha256 }) {
  const sourceBytes = Buffer.from(source);
  assert.equal(sha(sourceBytes), sourceSha256);
  const dir = mkdtempSync(join(tmpdir(), 'aio-localized-copyedit-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const [sourcePath, candidatePath, worklistPath] = ['source', 'candidate', 'worklist'].map(name => join(dir, name));
  writeFileSync(sourcePath, sourceBytes);
  return (candidate, edits, protectedSpan) => {
    const candidateBytes = Buffer.from(candidate);
    const candidateSha256 = sha(candidateBytes);
    const worklist = Buffer.from(JSON.stringify({ schemaVersion: 1, kind: 'scoped-copyedit-worklist',
      sourceSha256, candidateSha256, edits, ...(protectedSpan && { protectedSpan }) }));
    writeFileSync(candidatePath, candidateBytes);
    writeFileSync(worklistPath, worklist);
    const result = spawnSync(process.execPath, [script, sourcePath, candidatePath, worklistPath], {
      encoding: 'utf8', timeout: 10000, maxBuffer: 64 * 1024, windowsHide: true,
    });
    if (result.error) throw result.error;
    assert.equal(result.stderr, '');
    const report = JSON.parse(result.stdout);
    assert.equal(report.schemaVersion, 1);
    assert.equal(report.sourceSha256, sourceSha256);
    assert.equal(report.candidateSha256, candidateSha256);
    assert.equal(report.worklistSha256, sha(worklist));
    for (const [path, bytes] of [[sourcePath, sourceBytes], [candidatePath, candidateBytes], [worklistPath, worklist]]) {
      assert.deepEqual(readBounded(path, 16 * 1024), bytes);
    }
    return { exit: result.status, status: report.status, counts: report.counts, findings: report.findings };
  };
}

const result = (approved, declined, pending, findings = []) => ({
  exit: findings.length ? 1 : 0,
  status: findings.length ? 'not-ready' : 'declared-copyedits-match',
  counts: { approved, declined, pending },
  findings,
});
const overlap = (editId, { start, end }) => ({ editId, code: 'protected-span-overlap', start, end });
const pending = ({ id, start, end, before, after = before }) => ({ id, start, end, before, after, decision: 'pending' });
const decisionsPending = { code: 'author-decisions-pending' };

test('consolidates generic claims using a located draft basis and declines dropping the qualification', t => {
  const fixture = fixtures.consolidation;
  const { source, basis, edits: [merge, removal] } = fixture;
  assert.deepEqual(anchor(source, basis), { start: 76, end: 160,
    before: 'The pilot log showed a shorter setup time only for trained operators [@local:pilot].' });
  assert.match(merge.before, /^The revised schedule made a difference\. The change was noticeable\./);
  assert.equal(removal.reason, 'The draft supports the result only for trained operators; deletion broadens the population.');
  const qualification = anchor(source, removal);
  assert.deepEqual(qualification, { start: 117, end: 144, before: ' only for trained operators' });
  const candidate = 'Résumé\nThe pilot log recorded a shorter setup time only for trained operators [@local:pilot].\n';
  const check = review(t, fixture);
  assert.deepEqual(check(candidate, [merge, removal], qualification), result(1, 1, 0));
  assert.deepEqual(check(candidate.replace(qualification.before, ''), [merge, { ...removal, decision: 'approved' }], qualification),
    result(2, 0, 0, [overlap('drop-qualification', qualification)]));
});

test('adds Chinese section wayfinding while preserving glossary, equation reference and label, and source key', t => {
  const fixture = fixtures.wayfinding;
  const { source, edit, protected: spans } = fixture;
  assert.deepEqual(spans.map(span => anchor(source, span)), [
    { start: 49, end: 85, before: '稳态误差（steady-state error）' },
    { start: 131, end: 148, before: '\\eqref{eq:steady}' },
    { start: 149, end: 163, before: '[@local:bench]' },
    { start: 194, end: 211, before: '\\label{eq:steady}' },
  ]);
  assert.deepEqual(source.split('\n').filter(line => line.startsWith('### ')), ['### 误差汇总', '### 计算方法']);
  assert.equal(edit.after, '本节先汇总误差，再说明计算方法。');
  const candidate = source.replace('下面说说这件事。', '本节先汇总误差，再说明计算方法。');
  const check = review(t, fixture);
  for (const protectedSpan of spans) {
    assert.deepEqual(check(candidate, [edit], protectedSpan), result(1, 0, 0));
    const damaged = { id: 'damage-anchor', ...protectedSpan, after: '', decision: 'approved' };
    const findings = [overlap(damaged.id, protectedSpan)];
    if (protectedSpan.before === '[@local:bench]') {
      findings.unshift({ editId: damaged.id, code: 'protected-tokens-changed' });
      findings.push({ code: 'protected-document-tokens-changed' });
    }
    assert.deepEqual(check(candidate.replace(damaged.before, ''), [edit, damaged], protectedSpan), result(2, 0, 0, findings));
  }
});

test('annotates a bilingual typo and misleading substitution without applying either fix or changing the quantity', t => {
  const fixture = fixtures.bilingual;
  const { source, diagnostics } = fixture;
  assert.deepEqual(diagnostics, [
    { id: 'spelling', start: 18, end: 25, before: 'recored', after: 'recorded' },
    { id: 'misleading-substitution', start: 81, end: 87, before: '残渣', after: '残差' },
  ]);
  assert.match(source, /残差是观测值减去预测值/);
  const quantity = anchor(source, fixture.protected);
  assert.deepEqual(quantity, { start: 91, end: 95, before: '4 mV' });
  const rows = diagnostics.map(pending);
  const check = review(t, fixture);
  assert.deepEqual(check(source, rows, quantity), result(0, 0, 2, [decisionsPending]));
  for (const { after, before } of diagnostics) {
    assert.deepEqual(check(source.replace(before, after), rows, quantity), result(0, 0, 2, [
      { code: 'candidate-outside-approved-edits' }, decisionsPending,
    ]));
  }
});

test('reports spelling, acronym drift and supplied overflow at separate locations without claiming a render', t => {
  const fixture = fixtures.typesetting;
  const { source, diagnostics: [spelling, acronym, overflow] } = fixture;
  assert.equal(fixture.render, 'not-run');
  assert.deepEqual(fixture.diagnostics, [
    { id: 'spelling', start: 59, end: 68, before: 'diffrence', after: 'difference' },
    { id: 'acronym-consistency', start: 111, end: 114, before: 'BIT', after: 'BTI' },
    { id: 'overfull-box', start: 117, end: 154, before: '\\texttt{SAMPLE-RUN-WITH-A-LONG-LABEL}',
      suppliedWarning: 'Overfull \\hbox (12.0pt too wide) in paragraph at lines 4--4', status: 'unverified' },
  ]);
  assert.match(source, /Bench timing index \(BTI\)/);
  assert.equal(source.split('\n')[3], overflow.before);
  const rows = [spelling, acronym, overflow].map(pending);
  const check = review(t, fixture);
  assert.deepEqual(check(source, rows), result(0, 0, 3, [decisionsPending]));
  const stale = { ...rows[2], start: overflow.start - 1, end: overflow.end - 1 };
  assert.deepEqual(check(source, [rows[0], rows[1], stale]), result(0, 0, 3, [
    { editId: 'overfull-box', code: 'source-span-mismatch' }, decisionsPending,
  ]));
});
