import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { downstream } from '../../skills/research-code-verification/scripts/check-offline-verification-receipts.mjs';

// Fixed, offline producer: read the fictional input and write only the revised output.
const generator = `
  const { readFileSync, writeFileSync } = require('node:fs');
  const rows = JSON.parse(readFileSync('counts.json', 'utf8'));
  const subtotal = rows.reduce((sum, count) => sum + count, 0);
  writeFileSync('revised-analysis.json', JSON.stringify({ subtotal }), { flag: 'wx' });
`;

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'artifact-readback-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function runGenerator(dir, counts) {
  writeFileSync(join(dir, 'counts.json'), JSON.stringify(counts), { flag: 'wx' });
  const run = spawnSync(process.execPath, ['--input-type=commonjs', '-e', generator], {
    cwd: dir, shell: false, env: {}, timeout: 5_000, maxBuffer: 16 * 1024, encoding: 'utf8',
  });
  assert.ifError(run.error);
  assert.equal(run.signal, null);
  assert.equal(run.status, 0, run.stderr);
  return run.status;
}

function readSubtotal(path) {
  return { locator: `${path}#subtotal`, value: JSON.parse(readFileSync(path, 'utf8')).subtotal };
}

function readDraftSubtotal(path) {
  const lines = readFileSync(path, 'utf8').split(/\r?\n/);
  const line = lines.findIndex(text => /^Inventory subtotal: \d+$/.test(text));
  assert.notEqual(line, -1, 'the draft must contain a subtotal line');
  return { locator: `${path}:${line + 1}`, value: Number(lines[line].split(': ')[1]) };
}

test('successful generation does not verify a consumer reading an old artifact', t => {
  const dir = scratch(t);
  const oldOutput = join(dir, 'published-summary.json');
  const newOutput = join(dir, 'revised-analysis.json');
  writeFileSync(oldOutput, '{"subtotal":17}', { flag: 'wx' });
  const goal = 24;

  const exit = runGenerator(dir, [7, 8, 9]);
  const producer = { ...readSubtotal(newOutput), exit };
  // The consumer is still pointed at the published snapshot, not the new output.
  const consumer = readSubtotal(oldOutput);
  assert.deepEqual(downstream(producer, consumer, goal), {
    reportedExit: 0,
    producer: { locator: `${newOutput}#subtotal`, value: 24, exit: 0 },
    consumer: { locator: `${oldOutput}#subtotal`, value: 17 },
    goal: 24,
    status: 'discrepant',
  });
});

test('revised analysis leaves the unchanged draft subtotal discrepant from the goal', t => {
  const dir = scratch(t);
  const draft = join(dir, 'draft.md');
  const newOutput = join(dir, 'revised-analysis.json');
  writeFileSync(draft, '# Toy inventory\n\nInventory subtotal: 26\n', { flag: 'wx' });
  const before = readDraftSubtotal(draft);
  const goal = 32;

  const exit = runGenerator(dir, [4, 15, 13]);
  const producer = { ...readSubtotal(newOutput), exit };
  const consumer = readDraftSubtotal(draft);
  assert.deepEqual(consumer, before);
  assert.deepEqual(downstream(producer, consumer, goal), {
    reportedExit: 0,
    producer: { locator: `${newOutput}#subtotal`, value: 32, exit: 0 },
    consumer: { locator: `${draft}:3`, value: 26 },
    goal: 32,
    status: 'discrepant',
  });
});
