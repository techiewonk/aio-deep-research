import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const path = fileURLToPath(new URL('../../skills/research-submission-packaging/scripts/check-submission-receipts.mjs', import.meta.url));
const candidateSha256 = 'a'.repeat(64);
const checklistSha256 = 'b'.repeat(64);
const evidenceSha256 = 'c'.repeat(64);
const revision = { candidateSha256, checklistSha256 };
const fixture = { kind: 'submission-review-worklist', schemaVersion: 1, ...revision, required: ['claims', 'citations'] };
const receipt = id => ({ id, ...revision, evidenceSha256, result: 'passed' });
const execute = (overrides = {}, args = []) => {
  const { error, status, stdout, stderr } = spawnSync(process.execPath, [path, ...args], { encoding: 'utf8', input: JSON.stringify({
    ...fixture, receipts: [receipt('claims'), receipt('citations')], ...overrides,
  }) });
  if (error) throw error;
  return { status, report: stdout ? JSON.parse(stdout) : null, stderr };
};

test('recorded passes bind the exact candidate and checklist without authorizing submission', () => {
  const good = execute();
  assert.equal(good.status, 0);
  assert.equal(good.report.status, 'required-receipts-current');
  assert.match(good.report.inputSha256, /^[0-9a-f]{64}$/);
  assert.match(good.report.limits, /Does not submit/);
  for (const field of ['candidateSha256', 'checklistSha256']) {
    const stale = execute({ [field]: 'd'.repeat(64) });
    assert.equal(stale.status, 1);
    assert.ok(stale.report.checks.every(row => row.status === 'stale'));
  }
});

test('missing, failed, incomplete and unsupported passes keep the candidate not ready', () => {
  for (const [row, expected] of [[null, 'missing'], [{ result: 'failed' }, 'failed'],
    [{ result: 'incomplete' }, 'incomplete'], [{ evidenceSha256: null }, 'evidence-not-recorded']]) {
    const checked = execute({ receipts: [receipt('claims'), ...(row ? [{ ...receipt('citations'), ...row }] : [])] });
    assert.equal(checked.status, 1);
    assert.equal(checked.report.status, 'not-ready');
    assert.equal(checked.report.checks[1].status, expected);
  }
  const duplicate = execute({ receipts: [receipt('claims'), receipt('claims')] });
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /duplicate receipt/);
});

test('does not silently discard a conflicting receipt result or empty path argument', () => {
  const worklist = JSON.stringify({ ...fixture, receipts: [receipt('claims'), receipt('citations')] });
  const ambiguous = worklist.replace('"result":"passed"', String.raw`"result":"failed","result":"passed"`);
  const conflict = spawnSync(process.execPath, [path], { encoding: 'utf8', input: ambiguous });
  assert.equal(conflict.status, 1);
  assert.match(conflict.stderr, /Duplicate JSON object key/);
  for (const args of [[''], ['', '']]) {
    const invalid = execute({}, args);
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, /CANDIDATE-MANIFEST CHECKLIST/);
  }
});

test('verifies every manifested render and blocks missing review, credit, or current checklist', t => {
  const dir = mkdtempSync(join(tmpdir(), 'aio-figure-release-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  const manifestPath = join(dir, 'candidate.json');
  const checklistPath = join(dir, 'checklist.md');
  const figurePath = join(dir, 'figure.svg');
  const render = '<svg xmlns="http://www.w3.org/2000/svg"/>';
  const checklist = 'Synthetic checklist, v1';
  const figures = [{ id: 'panel', name: 'figure.svg', origin: 'adapted', sha256: digest(render), creditLine: 'Synthetic credited source' }];
  writeFileSync(figurePath, render);
  writeFileSync(checklistPath, checklist);
  const run = (drop = false) => {
    const manifest = JSON.stringify({ schemaVersion: 1, kind: 'submission-figure-manifest', figures });
    writeFileSync(manifestPath, manifest);
    const current = { candidateSha256: digest(manifest), checklistSha256: digest(checklist) };
    const receipts = fixture.required.map(id => ({ ...receipt(id), ...current }));
    const figureReviews = drop ? [] : [{ id: 'panel', figureSha256: figures[0].sha256, ...current, result: 'passed',
      rightsEvidenceSha256: evidenceSha256, renderQaEvidenceSha256: evidenceSha256 }];
    return execute({ ...current, receipts, figureReviews }, [manifestPath, checklistPath]);
  };
  assert.equal(run().report.figureCoverage.status, 'declared-figure-coverage-current');
  assert.deepEqual(run(true).report.figureCoverage.checks[0].issues, ['review-missing']);
  writeFileSync(figurePath, `${render} `);
  assert.deepEqual(run().report.figureCoverage.checks[0].issues, ['render-digest-mismatch']);
  writeFileSync(figurePath, render);
  delete figures[0].creditLine;
  assert.deepEqual(run().report.figureCoverage.checks[0].issues, ['credit-not-recorded']);
  writeFileSync(checklistPath, 'Synthetic checklist, v2');
  const stale = run();
  assert.equal(stale.status, 1);
  assert.deepEqual(stale.report.figureCoverage.issues, ['checklist-digest-mismatch']);
});
