import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const skill = new URL('../../skills/research-code-review/', import.meta.url);
const asset = new URL('assets/change-summary-evidence-scope.md', skill);
const checker = fileURLToPath(new URL('scripts/check-review-receipt.mjs', skill));
const pins = {
  Diff: [179, 'a972870d79bd437eecfcaa3aa9b75439f947519e0d3797c0ebffac0f6e009c04'],
  Receipt: [744, '2bc28b8e86628a5f672289a30bfaffab706a27921611f3212049a51d141eb500'],
  'Original draft': [148, '62ce98211d4db43073ecf242fd56b86f220f92be4575e739c5736a0e324d671b'],
  'Consolidated summary': [104, 'd3cb3135a819700a47bd0991e19aeef83d1cc46a3b4a99ea201cd4844e6e104b'],
};

function fixture() {
  const markdown = readFileSync(asset, 'utf8').replaceAll('\r\n', '\n');
  const blocks = [...markdown.matchAll(/^## ([^\n]+)\n\n```(diff|json|text)\n([\s\S]*?)^```$/gm)];
  assert.deepEqual(blocks.map(([, name, format]) => [name, format]), [
    ['Diff', 'diff'], ['Receipt', 'json'], ['Original draft', 'text'], ['Consolidated summary', 'text'],
  ]);
  return blocks.map(([, name, , body]) => {
    const [bytes, sha256] = pins[name];
    assert.equal(Buffer.byteLength(body), bytes, name);
    assert.equal(createHash('sha256').update(body).digest('hex'), sha256, name);
    assert.ok(markdown.includes(`| ${name} | ${bytes} | \`${sha256}\` |`), name);
    return body;
  });
}

test('the original draft overclaims, while the consolidated summary stays inside the one-file diff', () => {
  const [diff, , original, consolidated] = fixture();
  assert.deepEqual(diff.split('\n').filter(line => /^(--- |\+\+\+ )/.test(line)), [
    '--- a/src/receipt.mjs', '+++ b/src/receipt.mjs',
  ]);
  assert.deepEqual(diff.split('\n').filter(line => /^[+-]  return /.test(line)), [
    '-  return JSON.parse(text.trim());',
    '+  return JSON.parse(text.trim() || "{}");',
  ]);
  const supported = 'Summary: Receipt parsing falls back to an empty object for blank input.';
  const unsupported = 'Summary: Updated the receipt documentation.';
  const pending = 'Manual receipt import: not run.';
  assert.equal(original, `${supported}\n${unsupported}\n${pending}\n`);
  assert.equal(consolidated, `${supported}\n${pending}\n`);
});

test('the receipt checker keeps the manual import unrun and blocks readiness', t => {
  const [diff, receipt] = fixture();
  const dir = mkdtempSync(join(tmpdir(), 'aio-summary-scope-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const diffPath = join(dir, 'change.diff');
  const receiptPath = join(dir, 'review.json');
  writeFileSync(diffPath, diff);
  writeFileSync(receiptPath, receipt);
  const result = spawnSync(process.execPath, [checker, diffPath, receiptPath], {
    cwd: dir, encoding: 'utf8', timeout: 5000, maxBuffer: 16 * 1024,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.equal(result.status, 1, result.stderr);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout);
  assert.equal(report.expectedSha256, pins.Diff[1]);
  assert.equal(report.observedSha256, pins.Diff[1]);
  assert.equal(report.receiptSha256, pins.Receipt[1]);
  assert.equal(report.status, 'not-ready');
  assert.deepEqual(report.reasons, ['required-check-unfinished']);
  assert.deepEqual(report.checks, [
    { id: 'static-diff-read', required: true, status: 'passed' },
    { id: 'manual-receipt-import', required: true, status: 'not-run' },
  ]);
});
