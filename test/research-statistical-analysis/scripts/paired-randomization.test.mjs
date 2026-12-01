import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const file = relative => fileURLToPath(new URL(`../../../${relative}`, import.meta.url));
const pilot = file('examples/synthetic-experiment/pilot.mjs');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const node = (script, ...args) => {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
};
const scratch = t => {
  const dir = mkdtempSync(join(tmpdir(), 'aio-inference-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('inferential pilot verifies a hand-checked null histogram and both exports', t => {
  const output = join(scratch(t), 'output');
  const run = node(pilot, 'run-inferential', output);
  assert.equal(run.status, 0, run.stderr);
  const ledgerPath = join(output, 'inference.json');
  const bytes = readFileSync(ledgerPath);
  const ledger = JSON.parse(bytes);
  assert.equal(ledger.observedSum, 3);
  assert.equal(ledger.meanDifference, 1);
  assert.deepEqual([ledger.tailAssignments, ledger.assignmentCount, ledger.pValue], [4, 8, 0.5]);
  assert.deepEqual(ledger.histogram.map(({ sum, count, inTail }) => [sum, count, inTail]),
    [[-5, 1, true], [-3, 1, true], [-1, 2, false], [1, 2, false], [3, 1, true], [5, 1, true]]);
  const csv = readFileSync(join(output, 'inference-table.csv'), 'utf8');
  const svg = readFileSync(join(output, 'inference-plot.svg'), 'utf8');
  assert.ok(csv.includes(`-3,1,true,3,3,4,8,${sha(bytes)}`));
  assert.ok(svg.includes(`data-ledger-sha256="${sha(bytes)}"`));
  assert.match(svg, /class="tail" data-sum="-3" data-count="1"/);
  assert.equal(node(pilot, 'verify-inferential', output).status, 0);

  for (const name of ['inference-table.csv', 'inference-plot.svg', 'inference.json']) {
    const artifact = join(output, name);
    const original = readFileSync(artifact);
    writeFileSync(artifact, Buffer.concat([original, Buffer.from(' ')]));
    const verify = node(pilot, 'verify-inferential', output);
    assert.equal(verify.status, 1);
    assert.ok(verify.stderr.includes(`Reproduction differs: ${name}`));
    writeFileSync(artifact, original);
  }
  writeFileSync(ledgerPath, Buffer.concat([bytes, Buffer.from(' ')]));
  const renderers = ['research-statistical-tables/scripts/randomization-table.mjs', 'research-statistical-plots/scripts/randomization-plot.mjs'];
  for (const renderer of renderers) {
    const result = node(file(`skills/${renderer}`), ledgerPath, sha(bytes));
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /digest differs/);
  }
});

test('zero differences retain both assignments and the bounded method rejects a mismatched summary', t => {
  const path = join(scratch(t), 'summary.json');
  const script = file('skills/research-statistical-analysis/scripts/paired-randomization.mjs');
  const input = { schemaVersion: 1, kind: 'synthetic-paired-summary', differences: [0, 0],
    result: { totalDifference: 0, pairCount: 2, meanDifference: 0 } };
  const run = () => {
    const bytes = Buffer.from(JSON.stringify(input));
    writeFileSync(path, bytes);
    return node(script, path, sha(bytes));
  };
  const zero = run();
  assert.equal(zero.status, 0, zero.stderr);
  assert.deepEqual(JSON.parse(zero.stdout).histogram, [{ sum: 0, count: 4, inTail: true }]);
  input.result.totalDifference = 1;
  assert.match(run().stderr, /disagree/);
  input.differences = [16, 1];
  assert.match(run().stderr, /total absolute magnitude/);
});
