import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../../skills/research-manuscript-drafting/scripts/verify-copyedit.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const prefix = 'Résumé: ';
const limitation = 'L’effet reste incertain.';
const middle = ' Estimate: 2%.\n';
const source = `${prefix}${limitation}${middle}${limitation}\n`;
const span = (prefix, before) => ({ start: Buffer.byteLength(prefix), end: Buffer.byteLength(prefix + before), before });
const protectedSpan = span(prefix, limitation);
const edit = (anchor, after, id = 'edit') => ({ ...anchor, id, after, decision: 'approved' });

function checker(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aio-copyedit-protection-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const paths = ['source.md', 'candidate.md', 'work.json'].map(name => join(dir, name));
  return (candidate, edits, options = {}, transform = json => json) => {
    const input = { schemaVersion: 1, kind: 'scoped-copyedit-worklist', sourceSha256: sha(source), candidateSha256: sha(candidate), edits, ...options };
    [source, candidate, transform(JSON.stringify(input))].forEach((value, i) => writeFileSync(paths[i], value));
    const result = spawnSync(process.execPath, [script, ...paths], { encoding: 'utf8' });
    if (result.error) throw result.error;
    return { status: result.status, report: result.stdout ? JSON.parse(result.stdout) : null, stderr: result.stderr };
  };
}

function assertPass(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.report.status, 'declared-copyedits-match');
  assert.deepEqual(result.report.findings, []);
}

function assertFinding(result, finding) {
  assert.equal(result.status, 1);
  assert.equal(result.report.status, 'not-ready');
  assert.deepEqual(result.report.findings, [finding]);
}

const { start, end } = protectedSpan;
const overlap = { editId: 'edit', code: 'protected-span-overlap', start, end };
const options = { protectedSpan };

test('omission is opt-in; a declaration whose literal is absent fails', t => {
  const check = checker(t);
  const after = 'L’effet est certain.';
  assertPass(check(`${prefix}${after}${middle}${limitation}\n`, [edit(protectedSpan, after)]));
  assertFinding(check(source, [], { protectedSpan: { ...protectedSpan, before: 'L’effet reste douteux.' } }),
    { code: 'protected-span-source-mismatch', start, end });
  const invalid = check(source, [], { protectedSpan: null });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Invalid protected span/);
});

test('an approved edit cannot weaken or delete the selected occurrence despite an unchanged number and surviving duplicate', t => {
  const check = checker(t);
  for (const wording of ['L’effet est certain.', '']) {
    const after = `Summary: ${wording}`;
    assertFinding(check(`${after}${middle}${limitation}\n`, [edit(span('', prefix + limitation), after)], options), overlap);
  }
  const duplicate = span(prefix + limitation + middle, limitation);
  const after = 'Measure with caution.';
  assertPass(check(`${prefix}${limitation}${middle}${after}\n`, [edit(duplicate, after)], options));
});

test('approved adjacent edits can shift the protected occurrence without changing any of its bytes', t => {
  const check = checker(t);
  const beforeText = 'Study summary: ';
  const afterText = ' Estimated value: 2%.\n';
  const edits = [edit(span('', prefix), beforeText, 'prefix'), edit(span(prefix + limitation, middle), afterText, 'suffix')];
  assertPass(check(`${beforeText}${limitation}${afterText}${limitation}\n`, edits, options));
  assertPass(check(source, [edit(protectedSpan, limitation)], options));
  assertFinding(check(`${prefix}${middle}${limitation}\n`, [], options), { code: 'candidate-outside-approved-edits' });
});

test('source offsets are byte positions rather than character positions', t => {
  const check = checker(t);
  const wrongStart = prefix.length;
  const wrongEnd = wrongStart + Buffer.byteLength(limitation);
  assertFinding(check(source, [], { protectedSpan: { start: wrongStart, end: wrongEnd, before: limitation } }),
    { code: 'protected-span-source-mismatch', start: wrongStart, end: wrongEnd });
});

test('worklist parsing rejects duplicate declarations, nested offsets and decisions', t => {
  const check = checker(t);
  for (const transform of [
    json => json.replace('"protectedSpan":', '"protected\\u0053pan":null,"protectedSpan":'),
    json => json.replace(`"protectedSpan":{"start":${start}`, `"protectedSpan":{"start":0,"start":${start}`),
    json => json.replace('"decision":"approved"', '"decision":"declined","decision":"approved"'),
  ]) {
    const result = check(source, [edit(protectedSpan, limitation)], options, transform);
    assert.equal(result.status, 1);
    assert.equal(result.report, null);
    assert.match(result.stderr, /Duplicate JSON object key/);
  }
});
